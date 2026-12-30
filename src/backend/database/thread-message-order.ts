import type { DatabaseSync } from "node:sqlite";
import { READ_EXCLUDED_ITEM_TYPE_PREFIXES, READ_EXCLUDED_ITEM_TYPES } from "@openbot/contracts/conversation-read";
import { type ConversationMessage, NO_ANSWER_NOTICE_ITEM_TYPE } from "@openbot/contracts/ipc";
import {
  databaseRow,
  databaseRows,
  optionalStringColumn,
  requiredNumberColumn,
  requiredStringColumn,
} from "./database-rows";
import { moveReadCursorsBeforePostponed, moveReadCursorsBeforeRemoval } from "./deleted-thread-messages";
import { cachedStatement } from "./statement-cache";
import { storedMessageId } from "./stored-message-ids";

export const ROLE_RANK_SQL = `CASE
      WHEN author = 'user' THEN 0
      WHEN author = 'assistant' THEN CASE WHEN item_type IN ('commentary', 'plan') THEN 1 ELSE 3 END
      WHEN json_extract(message_json, '$.exchange.direction') = 'incoming' THEN 0
      WHEN author = 'system' AND item_type = '${NO_ANSWER_NOTICE_ITEM_TYPE}' THEN 4
      ELSE 2
    END`;

export const UNREAD_ITEM_TYPE_SQL = `(item_type IS NULL OR (${[
  `item_type NOT IN (${READ_EXCLUDED_ITEM_TYPES.map((itemType) => `'${itemType}'`).join(", ")})`,
  ...READ_EXCLUDED_ITEM_TYPE_PREFIXES.map((prefix) => `item_type NOT LIKE '${prefix}%'`),
].join(" AND ")}))`;

export const STEERED_SQL = "json_extract(message_json, '$.steered') IS 1";

function messageRoleRank(message: ConversationMessage) {
  if (message.author === "user") return 0;
  if (message.author === "assistant") {
    return message.itemType === "commentary" || message.itemType === "plan" ? 1 : 3;
  }
  if (message.exchange?.direction === "incoming") return 0;
  if (message.author === "system" && message.itemType === NO_ANSWER_NOTICE_ITEM_TYPE) return 4;
  return 2;
}

export function messageOrderInputs(message: ConversationMessage, ordinal: number, keyed: boolean): MessageOrderInputs {
  return {
    turn: message.turnId ? message.turnId : null,
    inputs: `${message.createdAt}\0${ordinal}\0${messageRoleRank(message)}\0${message.steered === true ? 1 : 0}`,
    createdAt: message.createdAt,
    keyed,
  };
}

type OrderScope = "thread" | "turn_id" | "message_id";

const REPORT_SQL = `NULLIF(turn_id, '') IS NULL AND author = 'assistant' AND ${UNREAD_ITEM_TYPE_SQL}`;

const turnTimeSql = (edge: "MIN" | "MAX", turn: string) =>
  `(SELECT ${edge}(created_at) FROM projection_thread_messages INDEXED BY thread_messages_turn
    WHERE thread_id = $thread AND turn_id = ${turn})`;

const TURN_AND_REPORTS_SQL = `message_id IN (
    SELECT message_id FROM projection_thread_messages WHERE thread_id = $thread AND turn_id = $key
    UNION ALL
    SELECT message_id FROM projection_thread_messages INDEXED BY thread_messages_shown_order
    WHERE thread_id = $thread AND group_id LIKE 'message:%' AND ${REPORT_SQL}
      AND group_start >= ${turnTimeSql("MIN", "$key")} AND group_start <= ${turnTimeSql("MAX", "$key")}
  )`;

const ORDER_SELECTIONS: Record<OrderScope, string> = {
  thread: "",
  turn_id: ` AND ${TURN_AND_REPORTS_SQL}`,
  message_id: " AND message_id = $key",
};

function refreshOrderSql(scope: OrderScope): string {
  return `WITH ranked AS (
  SELECT message_id, created_at, ordinal, NULLIF(turn_id, '') AS turn, ${ROLE_RANK_SQL} AS role_rank,
    ${STEERED_SQL} AS steered, item_type = 'question_prompt' AS question,
    json_extract(message_json, '$.exchange.direction') IS 'outgoing' AS outgoing, ${REPORT_SQL} AS report
  FROM projection_thread_messages WHERE thread_id = $thread${ORDER_SELECTIONS[scope]}
), steers AS (
  SELECT *, role_rank = 0 AND steered AS joins_turn, role_rank = 0 AND created_at > asked_at AS after_question
  FROM (
    SELECT *, MIN(CASE WHEN question THEN created_at END) OVER (PARTITION BY turn) AS asked_at FROM ranked
  )
), parts AS (
  SELECT *, SUM(joins_turn) OVER (PARTITION BY turn ORDER BY created_at, ordinal) AS part FROM steers
), placed AS (
  SELECT *, SUM(report) OVER (ORDER BY created_at, ordinal) AS seen,
    CASE WHEN turn IS NULL THEN 0
      WHEN part > 0 OR SUM(role_rank = 0) OVER part_by_time >= 2 OR SUM(after_question) OVER part_by_time >= 1 THEN 4
      WHEN role_rank = 2 AND outgoing AND created_at >= asked_at THEN 3
      ELSE role_rank END AS turn_rank
  FROM parts
  WINDOW part_by_time AS (PARTITION BY turn, part ORDER BY created_at, ordinal)
), moved AS (
  SELECT *, CASE WHEN turn IS NULL THEN 0
      ELSE MAX(0, COALESCE(MAX(IIF(role_rank >= 3, seen, NULL)) OVER part_by_time, 0) - FIRST_VALUE(seen) OVER part_by_time)
      END AS reports
  FROM placed
  WINDOW part_by_time AS (PARTITION BY turn, part ORDER BY created_at, ordinal)
), keyed AS (
  SELECT message_id, turn_rank,
    CASE WHEN turn IS NULL THEN created_at ELSE MIN(created_at) OVER block_by_time END AS group_start,
    CASE WHEN turn IS NULL THEN ordinal ELSE FIRST_VALUE(ordinal) OVER block_by_time END AS group_first,
    CASE WHEN turn IS NULL THEN 'message:' || message_id
      ELSE 'turn:' || turn || IIF(part > 0, '#' || part, '') || IIF(reports > 0, '~' || reports, '') END AS group_id
  FROM moved
  WINDOW block_by_time AS (PARTITION BY turn, part, reports ORDER BY created_at, ordinal)
)
UPDATE projection_thread_messages AS message
SET group_start = keyed.group_start, group_first = keyed.group_first,
  group_id = keyed.group_id, turn_rank = keyed.turn_rank
FROM keyed
WHERE (message.thread_id, message.message_id) = ($thread, keyed.message_id)
  AND (message.group_start, message.group_first, message.group_id, message.turn_rank)
    IS NOT (keyed.group_start, keyed.group_first, keyed.group_id, keyed.turn_rank)`;
}

const TURNS_AROUND_SQL = `SELECT turn_id FROM (
  SELECT DISTINCT turn_id FROM projection_thread_messages INDEXED BY thread_messages_shown_order
  WHERE thread_id = $thread AND created_at >= $first AND author <> 'user' AND turn_id <> ''
    AND (group_start <= $last OR group_id LIKE '%~%')
) AS late WHERE ${turnTimeSql("MIN", "late.turn_id")} <= $last`;

export function refreshThreadOrder(db: DatabaseSync, threadId: string): void {
  cachedStatement(db, refreshOrderSql("thread")).run({ thread: threadId });
}

export interface MessageOrderInputs {
  turn: string | null;
  inputs: string;
  createdAt: string;
  keyed: boolean;
}

export function readOrderInputs(
  db: DatabaseSync,
  threadId: string,
  messageIds: readonly string[],
): Map<string, MessageOrderInputs> {
  const read = cachedStatement(
    db,
    `SELECT NULLIF(turn_id, '') AS turn,
       created_at || char(0) || ordinal || char(0) || (${ROLE_RANK_SQL}) || char(0) || (${STEERED_SQL}) AS inputs,
       created_at, group_id IS NOT NULL AS keyed
     FROM projection_thread_messages WHERE thread_id = ? AND message_id = ?`,
  );
  const result = new Map<string, MessageOrderInputs>();
  for (const messageId of new Set(messageIds)) {
    const row = databaseRow(read.get(threadId, messageId));
    if (!row) continue;
    result.set(messageId, {
      turn: optionalStringColumn(row, "turn"),
      inputs: requiredStringColumn(row, "inputs"),
      createdAt: requiredStringColumn(row, "created_at"),
      keyed: requiredNumberColumn(row, "keyed") === 1,
    });
  }
  return result;
}

function isAssistantAnswer({ inputs }: MessageOrderInputs): boolean {
  return inputs.split("\0")[2] === "3";
}

export function refreshChangedOrder(
  db: DatabaseSync,
  threadId: string,
  before: ReadonlyMap<string, MessageOrderInputs>,
  messageIds: readonly string[],
  precomputedAfter?: ReadonlyMap<string, MessageOrderInputs>,
): void {
  const after = precomputedAfter ?? readOrderInputs(db, threadId, messageIds);
  const postponed = [...after].flatMap(([messageId, { createdAt }]) => {
    const previous = before.get(messageId);
    return previous?.keyed && createdAt > previous.createdAt ? [messageId] : [];
  });
  if (postponed.length > 0) moveReadCursorsBeforePostponed(db, threadId, postponed);
  const turns = new Set<string>();
  const singles = new Set<string>();
  const reportTimes: string[] = [];
  for (const messageId of new Set(messageIds)) {
    const previous = before.get(messageId);
    const current = after.get(messageId);
    if (previous && current?.keyed && previous.inputs === current.inputs && previous.turn === current.turn) continue;
    for (const version of [previous, current])
      if (version && !version.turn && isAssistantAnswer(version)) reportTimes.push(version.createdAt);
    if (previous?.keyed && current && isAssistantAnswer(previous) !== isAssistantAnswer(current))
      moveReadCursorsBeforeRemoval(db, threadId, messageId);
    if (previous?.turn) turns.add(previous.turn);
    if (current?.turn) turns.add(current.turn);
    else if (current) singles.add(messageId);
  }
  const refresh = (scope: Exclude<OrderScope, "thread">, keys: ReadonlySet<string>) => {
    if (!keys.size) return;
    const statement = cachedStatement(db, refreshOrderSql(scope));
    for (const key of keys) statement.run({ thread: threadId, key });
  };
  refresh("message_id", singles);
  const [first, last] = [reportTimes.sort()[0], reportTimes.at(-1)];
  if (first !== undefined && last !== undefined)
    for (const row of databaseRows(cachedStatement(db, TURNS_AROUND_SQL).all({ thread: threadId, first, last })))
      turns.add(requiredStringColumn(row, "turn_id"));
  refresh("turn_id", turns);
}

const NEWEST_STORED_TIME_SQL = `SELECT MAX(created_at) AS created_at FROM projection_thread_messages
  WHERE thread_id = $thread AND group_start >= (
    SELECT group_start FROM projection_thread_messages
    WHERE thread_id = $thread AND group_start IS NOT NULL ORDER BY group_start DESC LIMIT 1
  )`;

export function keepNewMessagesAfterStored(
  db: DatabaseSync,
  threadId: string,
  messages: ConversationMessage[],
): boolean {
  const newest = databaseRow(cachedStatement(db, NEWEST_STORED_TIME_SQL).get({ thread: threadId }));
  let floor = Date.parse((newest && optionalStringColumn(newest, "created_at")) ?? "");
  if (!(floor > Date.now())) return false;
  const storedTime = cachedStatement(
    db,
    "SELECT created_at FROM projection_thread_messages WHERE thread_id = ? AND message_id = ?",
  );
  let changed = false;
  const unstored: Array<{ index: number; message: ConversationMessage; createdAt: number }> = [];
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    if (!message) continue;
    const stored = databaseRow(storedTime.get(threadId, storedMessageId(db, threadId, message.id)));
    if (stored) {
      const storedAt = requiredStringColumn(stored, "created_at");
      if (Date.parse(storedAt) > Date.parse(message.createdAt)) {
        messages[index] = { ...message, createdAt: storedAt };
        changed = true;
      }
      continue;
    }
    const createdAt = Date.parse(message.createdAt);
    if (Number.isFinite(createdAt)) unstored.push({ index, message, createdAt });
  }
  unstored.sort((left, right) => left.createdAt - right.createdAt);
  for (const { index, message, createdAt } of unstored) {
    if (createdAt > floor) {
      floor = createdAt;
      continue;
    }
    floor += 1;
    messages[index] = { ...message, createdAt: new Date(floor).toISOString() };
    changed = true;
  }
  return changed;
}
