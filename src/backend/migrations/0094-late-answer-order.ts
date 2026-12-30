import type { OpenBotMigration } from "./migration";

function unreadItemSql(row: string): string {
  return `COALESCE(${row}.item_type, '') NOT IN ('commentary', 'plan', 'subagents',
      'memory-changes', 'plan-continuation', 'no-answer-notice', 'turn-failure-notice', 'instructions-change',
      'routine_quiet_answer', 'routine_reported_answer', 'routine', 'agent_attachment', 'agent-exchange',
      'context-reset', 'usage-reading')
    AND substr(COALESCE(${row}.item_type, ''), 1, instr(COALESCE(${row}.item_type, ''), ':')) NOT IN (
      'visual-reply:', 'skill-event:', 'routine-event:', 'routine-run-event:', 'hosted-site-event:',
      'marketplace-suggestion:', 'setting-link:', 'google-apps-stop:', 'dashboard-page:', 'custom-widget:',
      'model-switch:', 'sign-in-failure:')`;
}

const V94_LATE_ANSWERS_SQL = `CREATE TEMP TABLE late_answers AS
  WITH timed AS (
    SELECT message.thread_id, message.message_id, message.group_id, message.created_at, message.ordinal,
      (message.author = 'assistant' AND COALESCE(message.item_type, '') NOT IN ('commentary', 'plan'))
        OR (message.author = 'system' AND message.item_type = 'no-answer-notice') AS answer,
      SUM(message.group_id LIKE 'message:%' AND message.author = 'assistant' AND ${unreadItemSql("message")})
        OVER (PARTITION BY message.thread_id ORDER BY message.created_at, message.ordinal) AS seen
    FROM projection_thread_messages AS message
  ), counted AS (
    SELECT *, MAX(IIF(answer, seen, NULL)) OVER block_by_time - FIRST_VALUE(seen) OVER block_by_time AS reports
    FROM timed WHERE group_id LIKE 'turn:%'
    WINDOW block_by_time AS (PARTITION BY thread_id, group_id ORDER BY created_at, ordinal)
  )
  SELECT * FROM counted WHERE reports > 0`;

const V94_LATE_ANSWER_ORDER_SQL = `WITH keyed AS (
  SELECT thread_id, message_id, group_id || '~' || reports AS group_id,
    MIN(created_at) OVER block_by_time AS group_start,
    FIRST_VALUE(ordinal) OVER block_by_time AS group_first
  FROM late_answers
  WINDOW block_by_time AS (PARTITION BY thread_id, group_id, reports ORDER BY created_at, ordinal)
)
UPDATE projection_thread_messages AS message
SET group_start = keyed.group_start, group_first = keyed.group_first, group_id = keyed.group_id
FROM keyed
WHERE (message.thread_id, message.message_id) = (keyed.thread_id, keyed.message_id)`;

const READ_MARKER_TABLES = ["projection_thread_reads", "projection_thread_read_baselines"] as const;

const orderKeys = (row: string) =>
  `(${["group_start", "group_first", "group_id", "turn_rank", "created_at", "ordinal", "message_id"].map((key) => `${row}.${key}`).join(", ")})`;

const unreadBeforeSql = (table: string) => `CREATE TEMP TABLE unread_before_${table} AS
  SELECT marker.rowid AS marker_id, marker.thread_id, message.message_id
  FROM ${table} AS marker
  JOIN projection_thread_messages AS through
    ON (through.thread_id, through.message_id) = (marker.thread_id, marker.through_message_id)
  LEFT JOIN projection_thread_messages AS message
    ON message.thread_id = marker.thread_id AND ${orderKeys("message")} > ${orderKeys("through")}
    AND message.author <> 'user' AND ${unreadItemSql("message")}
  WHERE marker.thread_id IN (SELECT thread_id FROM late_answers)`;

const keepUnreadSql = (table: string) => `WITH placed AS (
  SELECT unread.*, ROW_NUMBER() OVER (PARTITION BY unread.marker_id ORDER BY ${orderKeys("message").slice(1, -1)}) AS place
  FROM unread_before_${table} AS unread
  LEFT JOIN projection_thread_messages AS message USING (thread_id, message_id)
)
UPDATE ${table} AS marker
SET through_message_id = (
  SELECT message.message_id FROM projection_thread_messages AS message
  WHERE message.thread_id = marker.thread_id
    AND (placed.message_id IS NULL OR ${orderKeys("message")} < ${orderKeys("first_unread")})
  ORDER BY ${orderKeys("message").slice(1, -1).replaceAll(",", " DESC,")} DESC LIMIT 1
)
FROM placed LEFT JOIN projection_thread_messages AS first_unread USING (thread_id, message_id)
WHERE marker.rowid = placed.marker_id AND placed.place = 1`;

export const migration: OpenBotMigration = {
  version: 94,
  name: "late-answer-order",
  up: (db) => {
    db.exec(V94_LATE_ANSWERS_SQL);
    for (const table of READ_MARKER_TABLES) db.exec(unreadBeforeSql(table));
    db.exec(`${V94_LATE_ANSWER_ORDER_SQL}; DROP TABLE late_answers`);
    for (const table of READ_MARKER_TABLES) db.exec(`${keepUnreadSql(table)}; DROP TABLE unread_before_${table}`);
  },
};
