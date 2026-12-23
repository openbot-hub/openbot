import type { RetentionPolicy } from "@openbot/contracts/ipc";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { deleteReceiptsOf } from "../database/database-core";
import {
  databaseRow,
  databaseRows,
  objectValue,
  optionalStringColumn,
  requiredNumberColumn,
  requiredStringColumn,
} from "../database/database-rows";
import { withTransaction } from "../database/sqlite-transaction";
import type { OpenBotDatabase } from "../openbot-database";
import { ROUTINE_TABLES } from "../routine-tables";

const DAY = 24 * 60 * 60_000;
const ENDED_ROUTINE_RUNS = "'succeeded', 'failed', 'interrupted', 'cancelled'";
const SETTLED_STEPS = "'done', 'failed', 'stopped', 'skipped'";
const LAST_USED = "max(m.updated_at, COALESCE(m.last_used_at, m.updated_at))";
const FILE_PAGE = 200;

export interface RetentionCutoffs {
  archive: string;
  delete: string;
  restore: string;
}

export interface RetentionThread {
  agentId: string;
  threadId: string;
}

export interface MessageCursor {
  createdAt: string;
  id: string;
}

export interface ExpiredWorkflowHistory {
  runIds: ReadonlySet<string>;
  stepIds: ReadonlySet<string>;
}

export function isExpired(expired: ExpiredWorkflowHistory, runId: unknown, stepId: unknown): boolean {
  return (isString(runId) && expired.runIds.has(runId)) || (isString(stepId) && expired.stepIds.has(stepId));
}

export function retentionCutoffs(policy: RetentionPolicy, now: number): RetentionCutoffs {
  const before = (days: number) => new Date(now - days * DAY).toISOString();
  return {
    archive: before(policy.archiveDays),
    delete: before(policy.deleteDays),
    restore: before(Math.max(0, policy.deleteDays - policy.archiveDays)),
  };
}

export class RetentionQueries {
  readonly #database: OpenBotDatabase;

  constructor(database: OpenBotDatabase) {
    this.#database = database;
  }

  #rows(sql: string, ...parameters: Array<string | number | null>) {
    return databaseRows(this.#database.connection.prepare(sql).all(...parameters));
  }

  #count(sql: string, ...parameters: Array<string | number | null>): number {
    const row = databaseRow(this.#database.connection.prepare(sql).get(...parameters));
    return row ? requiredNumberColumn(row, "count") : 0;
  }

  expiredThreads(cutoffs: RetentionCutoffs): Array<RetentionThread & { taskId: string }> {
    return this.#rows(
      `SELECT t.agent_id, t.thread_id, COALESCE(t.legacy_task_id, t.thread_id) AS task_id
       FROM projection_agent_threads t
       WHERE t.routine_id IS NULL AND t.workflow_id IS NULL AND t.archived_at <= ?
         AND t.thread_id NOT IN (SELECT thread_id FROM projection_messaging_threads)
         AND NOT EXISTS (SELECT 1 FROM projection_pinned_thread_messages p WHERE p.thread_id = t.thread_id)
         AND COALESCE(
           (SELECT max(m.created_at) FROM projection_thread_messages m WHERE m.thread_id = t.thread_id), t.created_at
         ) <= ?
       ORDER BY t.archived_at, t.thread_id`,
      cutoffs.restore,
      cutoffs.delete,
    ).map((row) => ({
      agentId: requiredStringColumn(row, "agent_id"),
      threadId: requiredStringColumn(row, "thread_id"),
      taskId: requiredStringColumn(row, "task_id"),
    }));
  }

  unusedMemories(cutoffs: RetentionCutoffs): Array<{ agentId: string; memoryId: string }> {
    return this.#memories(
      `m.archived_at IS NULL AND s.inclusion = 'searchable' AND ${LAST_USED} <= ?`,
      cutoffs.archive,
    );
  }

  expiredMemories(cutoffs: RetentionCutoffs): Array<{ agentId: string; memoryId: string }> {
    return this.#memories(`m.archived_at <= ? AND ${LAST_USED} <= ?`, cutoffs.restore, cutoffs.delete);
  }

  #memories(condition: string, ...parameters: string[]): Array<{ agentId: string; memoryId: string }> {
    return this.#rows(
      `SELECT m.agent_id, m.memory_id FROM projection_agent_memories m
       JOIN agent_memory_selections s USING(memory_id)
       WHERE m.origin = 'automatic' AND s.user_controlled = 0 AND ${condition}
       ORDER BY m.agent_id, m.memory_id`,
      ...parameters,
    ).map((row) => ({
      agentId: requiredStringColumn(row, "agent_id"),
      memoryId: requiredStringColumn(row, "memory_id"),
    }));
  }

  channelThreads(): RetentionThread[] {
    return this.#threads("SELECT agent_id, thread_id FROM projection_channel_contexts ORDER BY thread_id");
  }

  runThreads(): RetentionThread[] {
    return this.#threads(
      `SELECT agent_id, thread_id FROM projection_agent_threads
       WHERE routine_id IS NOT NULL OR workflow_id IS NOT NULL ORDER BY thread_id`,
    );
  }

  #threads(sql: string): RetentionThread[] {
    return this.#rows(sql).map((row) => ({
      agentId: requiredStringColumn(row, "agent_id"),
      threadId: requiredStringColumn(row, "thread_id"),
    }));
  }

  expiredMessages(threadId: string, before: string, after: MessageCursor | null, limit: number): MessageCursor[] {
    return this.#rows(
      `SELECT m.message_id, m.created_at FROM projection_thread_messages m
       WHERE m.thread_id = ? AND m.created_at < ? AND m.status <> 'streaming'
         AND (? IS NULL OR (m.created_at, m.message_id) > (?, ?))
         AND NOT EXISTS (
           SELECT 1 FROM projection_pinned_thread_messages p
           WHERE p.thread_id = m.thread_id AND p.message_id = m.message_id
         )
       ORDER BY m.created_at, m.message_id LIMIT ?`,
      threadId,
      before,
      after?.id ?? null,
      after?.createdAt ?? null,
      after?.id ?? null,
      limit,
    ).map((row) => ({
      id: requiredStringColumn(row, "message_id"),
      createdAt: requiredStringColumn(row, "created_at"),
    }));
  }

  countExpiredMessages(threadId: string, before: string): number {
    return this.#count(
      `SELECT count(*) AS count FROM projection_thread_messages m
       WHERE m.thread_id = ? AND m.created_at < ? AND m.status <> 'streaming'
         AND NOT EXISTS (
           SELECT 1 FROM projection_pinned_thread_messages p
           WHERE p.thread_id = m.thread_id AND p.message_id = m.message_id
         )`,
      threadId,
      before,
    );
  }

  channelIds(): string[] {
    return this.#rows("SELECT channel_id FROM projection_channels ORDER BY channel_id").map((row) =>
      requiredStringColumn(row, "channel_id"),
    );
  }

  countExpiredChannelMessages(channelId: string, before: string): number {
    return this.#count(
      `SELECT count(*) AS count FROM projection_channel_messages
       WHERE channel_id = ? AND json_extract(message_json, '$.deleted') IS NOT 1
         AND json_extract(message_json, '$.message.status') IS NOT 'streaming'
         AND json_extract(message_json, '$.message.createdAt') < ?`,
      channelId,
      before,
    );
  }

  expiredRoutineRuns(owner: keyof typeof ROUTINE_TABLES, before: string): Array<{ runId: string; routineId: string }> {
    const { runTable } = ROUTINE_TABLES[owner];
    const sending =
      owner === "agent"
        ? `AND NOT EXISTS (
             SELECT 1 FROM routine_result_deliveries d WHERE d.run_id = run.run_id AND d.status IN ('pending', 'sending')
           )
           AND NOT EXISTS (SELECT 1 FROM routine_flow_steps s WHERE s.run_id = run.run_id AND s.status = 'running')`
        : "";
    return this.#rows(
      `SELECT run.run_id, run.routine_id FROM ${runTable} run
       WHERE run.status IN (${ENDED_ROUTINE_RUNS}) AND run.updated_at < ? ${sending}
         AND EXISTS (
           SELECT 1 FROM ${runTable} newer
           WHERE newer.routine_id = run.routine_id AND newer.missed_count IS NULL
             AND (newer.created_at, newer.run_id) > (run.created_at, run.run_id)
         )
       ORDER BY run.routine_id, run.run_id`,
      before,
    ).map((row) => ({
      runId: requiredStringColumn(row, "run_id"),
      routineId: requiredStringColumn(row, "routine_id"),
    }));
  }

  deleteRoutineRuns(owner: keyof typeof ROUTINE_TABLES, routineId: string, runIds: readonly string[]): void {
    const { runTable, runAggregate } = ROUTINE_TABLES[owner];
    const db = this.#database.connection;
    const ids = JSON.stringify(runIds);
    withTransaction(db, () => {
      const events = databaseRows(
        db
          .prepare(
            `SELECT sequence, command_id FROM orchestration_events
             WHERE aggregate_type = ? AND aggregate_id = ?
               AND json_extract(payload_json, '$.runId') IN (SELECT value FROM json_each(?))`,
          )
          .all(runAggregate, routineId, ids),
      );
      const removeEvent = db.prepare("DELETE FROM orchestration_events WHERE sequence = ?");
      for (const event of events) removeEvent.run(requiredNumberColumn(event, "sequence"));
      deleteReceiptsOf(
        db,
        events.map((event) => requiredStringColumn(event, "command_id")),
      );
      db.prepare(`DELETE FROM ${runTable} WHERE run_id IN (SELECT value FROM json_each(?))`).run(ids);
    });
  }

  expiredWorkflowRuns(before: string): string[] {
    return this.#rows(
      `WITH ${LATEST_STEPS}
       SELECT run.run_id FROM workflow_runs run
       WHERE run.status IN ('done', 'failed', 'stopped') AND run.ended_at < ?
         AND NOT EXISTS (
           SELECT 1 FROM workflow_steps step LEFT JOIN workflow_output_deliveries d ON d.step_id = step.step_id
           WHERE step.run_id = run.run_id
             AND (step.step_id IN (SELECT step_id FROM latest WHERE step_id IS NOT NULL) OR step.status IN ('running', 'approval')
               OR d.status IN ('pending', 'sending'))
         )
       ORDER BY run.ended_at, run.run_id`,
      before,
    ).map((row) => requiredStringColumn(row, "run_id"));
  }

  expiredStepTests(before: string): string[] {
    return this.#rows(
      `WITH ${LATEST_STEPS}
       SELECT step.step_id FROM workflow_steps step
       LEFT JOIN workflow_output_deliveries d ON d.step_id = step.step_id
       WHERE step.run_id IS NULL AND step.status IN (${SETTLED_STEPS}) AND step.ended_at < ?
         AND step.step_id NOT IN (SELECT step_id FROM latest WHERE step_id IS NOT NULL)
         AND (d.status IS NULL OR d.status NOT IN ('pending', 'sending'))
       ORDER BY step.ended_at, step.step_id`,
      before,
    ).map((row) => requiredStringColumn(row, "step_id"));
  }

  deleteWorkflowHistory(runIds: readonly string[], stepIds: readonly string[]): void {
    const db = this.#database.connection;
    withTransaction(db, () => {
      db.prepare(
        "DELETE FROM workflow_runs WHERE status IN ('done', 'failed', 'stopped') AND run_id IN (SELECT value FROM json_each(?))",
      ).run(JSON.stringify(runIds));
      db.prepare("DELETE FROM workflow_steps WHERE run_id IS NULL AND step_id IN (SELECT value FROM json_each(?))").run(
        JSON.stringify(stepIds),
      );
    });
  }

  workflowFiles(): Array<{ fileId: string; runId: string | null; stepId: string }> {
    return this.#rows(
      "SELECT output, run_id, step_id FROM workflow_steps WHERE kind = 'image' AND status = 'done' AND output IS NOT NULL",
    ).map((row) => ({
      fileId: requiredStringColumn(row, "output"),
      runId: optionalStringColumn(row, "run_id"),
      stepId: requiredStringColumn(row, "step_id"),
    }));
  }

  pinnedMessages(): Set<string> {
    return new Set(
      this.#rows("SELECT thread_id, message_id FROM projection_pinned_thread_messages").map(
        (row) => `${requiredStringColumn(row, "thread_id")}:${requiredStringColumn(row, "message_id")}`,
      ),
    );
  }

  voiceRecordings(threadId: string, before: string): string[] {
    return this.#rows(
      `SELECT json_extract(message_json, '$.voiceRecording.id') AS file_id FROM projection_thread_messages
       WHERE thread_id = ? AND created_at < ? AND instr(message_json, '"voiceRecording"') > 0`,
      threadId,
      before,
    ).flatMap((row) => (isString(row.file_id) ? [row.file_id] : []));
  }

  channelFilePage(afterRow: number): {
    files: Array<{ fileId: string; channelId: string; messageId: string; createdAt: string; open: boolean }>;
    next: number | null;
  } {
    const rows = this.#rows(
      `SELECT rowid AS row_key, channel_id, message_id, message_json FROM projection_channel_messages
       WHERE rowid > ? AND (instr(message_json, '"attachments"') > 0 OR instr(message_json, '"voiceRecording"') > 0)
       ORDER BY rowid LIMIT ?`,
      afterRow,
      FILE_PAGE,
    );
    const files = rows.flatMap((row) => {
      const entry = objectValue(JSON.parse(requiredStringColumn(row, "message_json")));
      const message = entry && entry.deleted !== true ? entry.message : null;
      if (!isDynamicRecord(message) || !isString(message.createdAt)) return [];
      const { createdAt } = message;
      const attachments = Array.isArray(message.attachments) ? message.attachments : [];
      return [...attachments, message.voiceRecording].flatMap((file) =>
        isDynamicRecord(file) && isString(file.id)
          ? [
              {
                fileId: file.id,
                channelId: requiredStringColumn(row, "channel_id"),
                messageId: requiredStringColumn(row, "message_id"),
                createdAt,
                open: message.status === "streaming",
              },
            ]
          : [],
      );
    });
    const last = rows.at(-1);
    return { files, next: rows.length < FILE_PAGE || !last ? null : requiredNumberColumn(last, "row_key") };
  }

  mentionedInWorkflows(fileIds: ReadonlySet<string>, expired: ExpiredWorkflowHistory): Set<string> {
    const mentioned = new Set<string>();
    if (fileIds.size === 0) return mentioned;
    const db = this.#database.connection;
    for (const sql of [
      "SELECT NULL AS run_id, NULL AS step_id, fields_json AS text FROM workflow_nodes",
      "SELECT NULL AS run_id, NULL AS step_id, graph_json AS text FROM workflow_versions",
      "SELECT run_id, NULL AS step_id, graph_json || COALESCE(payload, '') AS text FROM workflow_runs",
      `SELECT run_id, step_id,
         input || COALESCE(output, '') || COALESCE(settings_json, '') || COALESCE(sources_json, '') AS text
       FROM workflow_steps`,
    ])
      for (const value of db.prepare(sql).iterate()) {
        const row = databaseRow(value);
        if (!row || !isString(row.text) || isExpired(expired, row.run_id, row.step_id)) continue;
        for (const fileId of fileIds) if (row.text.includes(fileId)) mentioned.add(fileId);
      }
    return mentioned;
  }

  threadsWithDeletionsSince(since: string): string[] {
    return this.#rows(
      "SELECT DISTINCT thread_id FROM projection_deleted_thread_messages WHERE deleted_at >= ? ORDER BY thread_id",
      since,
    ).map((row) => requiredStringColumn(row, "thread_id"));
  }
}

const LATEST_STEPS = `latest AS (
  SELECT (
    SELECT step.step_id FROM workflow_steps AS step
    WHERE step.workflow_id = node.workflow_id AND step.node_id = node.node_id
      AND step.status IN ('done', 'failed', 'stopped')
      AND (step.run_id IS NULL OR step.request_id <> step.run_id || ':' || step.node_id || ':reused')
    ORDER BY step.created_at DESC, step.attempt DESC, step.step_id DESC LIMIT 1
  ) AS step_id
  FROM (SELECT DISTINCT workflow_id, node_id FROM workflow_steps) AS node
  UNION
  SELECT (
    SELECT step.step_id FROM workflow_steps AS step
    WHERE step.workflow_id = node.workflow_id AND step.node_id = node.node_id AND step.status = 'done'
      AND (step.run_id IS NULL OR step.request_id <> step.run_id || ':' || step.node_id || ':reused')
    ORDER BY step.created_at DESC, step.attempt DESC, step.step_id DESC LIMIT 1
  )
  FROM (SELECT DISTINCT workflow_id, node_id FROM workflow_steps) AS node
)`;
