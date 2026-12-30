// @vitest-environment node
import type { DatabaseSync, SQLOutputValue } from "node:sqlite";
import { sortConversationMessages } from "@openbot/contracts/conversation-order";
import { itemTypeCountsAsUnread } from "@openbot/contracts/conversation-read";
import type { ConversationMessage } from "@openbot/contracts/ipc";
import { afterEach, describe, expect, it } from "vitest";
import { ORDER_KEY_COLUMNS, ORDERED_THREAD_MESSAGES } from "./database/conversation-queries";
import { refreshThreadOrder } from "./database/thread-message-order";
import {
  buildDatabaseAtVersion,
  healthProblems,
  latestAppliedVersion,
  openHarnessDatabase,
  schemaVersionsThatChange,
} from "./migration-harness";
import { LATEST_SCHEMA_VERSION, migrateOpenBotDatabase } from "./openbot-database-schema";

const databases: DatabaseSync[] = [];
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

const THREAD = "openbot-thread-agent-chief";
const ORDER_KEYS_VERSION = 40;
const MIGRATION_VERSION = 94;
const TABLES = [
  "projection_threads",
  "projection_thread_messages",
  "projection_thread_reads",
  "projection_thread_read_baselines",
];

type Seed = Pick<ConversationMessage, "id" | "author" | "itemType" | "steered"> & { minute: number; turn?: string };

const MESSAGES: readonly Seed[] = [
  { id: "ask", minute: 0, turn: "long", author: "user" },
  { id: "note-1", minute: 5, turn: "long", author: "assistant", itemType: "commentary" },
  { id: "answer-1", minute: 6, turn: "long", author: "assistant" },
  { id: "card-1", minute: 19, author: "system", itemType: "routine-run-event:succeeded:r:1" },
  { id: "report-1", minute: 20, author: "assistant" },
  { id: "note-2", minute: 30, turn: "long", author: "assistant", itemType: "commentary" },
  { id: "answer-2", minute: 40, turn: "long", author: "assistant" },
  { id: "report-2", minute: 50, author: "assistant" },
  { id: "answer-3", minute: 145, turn: "long", author: "assistant" },
  { id: "notice", minute: 146, turn: "long", author: "system", itemType: "no-answer-notice" },
  { id: "late-note", minute: 147, turn: "long", author: "assistant", itemType: "commentary" },
  { id: "marked", minute: 200, turn: "quiet", author: "user" },
  { id: "marker", minute: 201, author: "system", itemType: "model-switch:model-removed" },
  { id: "files", minute: 202, author: "assistant", itemType: "agent_attachment" },
  { id: "queued", minute: 203, author: "user" },
  { id: "marked-answer", minute: 204, turn: "quiet", author: "assistant" },
  { id: "joined", minute: 300, turn: "join", author: "user" },
  { id: "report-3", minute: 310, author: "assistant", itemType: "image_generation" },
  { id: "join-2", minute: 320, turn: "join", author: "user", steered: true },
  { id: "join-2-answer", minute: 330, turn: "join", author: "assistant" },
  { id: "report-4", minute: 340, author: "assistant" },
  { id: "join-2-late", minute: 350, turn: "join", author: "assistant" },
  { id: "batch", minute: 360, turn: "batch", author: "user" },
  { id: "report-5", minute: 361, author: "assistant" },
  { id: "batch-answer", minute: 362, turn: "batch", author: "assistant" },
  { id: "batch-later", minute: 363, turn: "batch", author: "user" },
  { id: "batch-later-answer", minute: 364, turn: "batch", author: "assistant" },
  { id: "last-report", minute: 400, author: "assistant" },
];

const MOVED_ORDER = [
  "ask",
  "note-1",
  "note-2",
  "answer-1",
  "card-1",
  "report-1",
  "answer-2",
  "report-2",
  "late-note",
  "answer-3",
  "notice",
  "marked",
  "marked-answer",
  "marker",
  "files",
  "queued",
  "joined",
  "report-3",
  "join-2",
  "join-2-answer",
  "report-4",
  "join-2-late",
  "batch",
  "report-5",
  "batch-answer",
  "batch-later",
  "batch-later-answer",
  "last-report",
];

const RELEASED_KEYS = `WITH parts AS (
  SELECT message_id, created_at, ordinal, NULLIF(turn_id, '') AS turn,
    CASE WHEN author = 'user' THEN 0
      WHEN author = 'assistant' THEN CASE WHEN item_type IN ('commentary', 'plan') THEN 1 ELSE 3 END
      WHEN item_type = 'no-answer-notice' THEN 4 ELSE 2 END AS role_rank,
    SUM(author = 'user' AND json_extract(message_json, '$.steered') IS 1)
      OVER (PARTITION BY NULLIF(turn_id, '') ORDER BY created_at, ordinal) AS part
  FROM projection_thread_messages
), keyed AS (
  SELECT message_id,
    CASE WHEN turn IS NULL THEN created_at ELSE MIN(created_at) OVER block END AS group_start,
    CASE WHEN turn IS NULL THEN ordinal ELSE FIRST_VALUE(ordinal) OVER block END AS group_first,
    CASE WHEN turn IS NULL THEN 'message:' || message_id WHEN part = 0 THEN 'turn:' || turn
      ELSE 'turn:' || turn || '#' || part END AS group_id,
    CASE WHEN turn IS NULL THEN 0 WHEN part > 0 OR SUM(role_rank = 0) OVER block >= 2 THEN 4 ELSE role_rank END AS turn_rank
  FROM parts WINDOW block AS (PARTITION BY turn, part ORDER BY created_at, ordinal)
)
UPDATE projection_thread_messages AS message
SET group_start = keyed.group_start, group_first = keyed.group_first,
  group_id = keyed.group_id, turn_rank = keyed.turn_rank
FROM keyed WHERE message.message_id = keyed.message_id`;

function stored({ minute, turn, ...seed }: Seed): ConversationMessage {
  return {
    ...seed,
    ...(turn ? { turnId: turn } : {}),
    status: "completed",
    text: seed.id,
    createdAt: new Date(Date.UTC(2026, 11, 26, 8, minute)).toISOString(),
  };
}

const seedsAt = (version: number) =>
  MESSAGES.filter(({ itemType }) => version >= ORDER_KEYS_VERSION || itemType !== "no-answer-notice");

const MARKERS = [...MESSAGES.map(({ id }) => id), null, "missing"];

function databaseAt(version: number): DatabaseSync {
  const db = openHarnessDatabase();
  databases.push(db);
  buildDatabaseAtVersion(db, version);
  db.prepare(
    `INSERT INTO projection_threads (thread_id, agent_id, title, active_turn_id, created_at, updated_at, last_event_sequence)
     VALUES (?, 'agent-chief', 'Chat', NULL, '2026-12-26T08:00:00.000Z', '2026-12-26T08:00:00.000Z', 1)`,
  ).run(THREAD);
  const insert = db.prepare(
    `INSERT INTO projection_thread_messages
       (thread_id, message_id, turn_id, author, status, item_type, created_at, ordinal, message_json, last_event_sequence)
     VALUES (?, ?, ?, ?, 'completed', ?, ?, ?, ?, 2)`,
  );
  seedsAt(version)
    .map(stored)
    .forEach((message, ordinal) => {
      const { id, turnId, author, itemType, createdAt } = message;
      insert.run(THREAD, id, turnId ?? null, author, itemType ?? null, createdAt, ordinal, JSON.stringify(message));
    });
  if (latestAppliedVersion(db) >= ORDER_KEYS_VERSION) db.exec(RELEASED_KEYS);
  return db;
}

function seedMarkers(db: DatabaseSync): void {
  const read = db.prepare("INSERT INTO projection_thread_reads VALUES (?, ?, ?, '2026-12-26T21:00:00.000Z')");
  for (const marker of MARKERS) read.run(THREAD, `member-${marker}`, marker);
}

function shown(db: DatabaseSync): Record<string, SQLOutputValue>[] {
  return db
    .prepare(
      `${ORDERED_THREAD_MESSAGES} SELECT ${ORDER_KEY_COLUMNS}, author, item_type FROM ordered ORDER BY ${ORDER_KEY_COLUMNS}`,
    )
    .all(THREAD);
}

const order = (db: DatabaseSync) => shown(db).map((row) => row.message_id);
const messages = (db: DatabaseSync) =>
  db.prepare("SELECT message_id, message_json, created_at FROM projection_thread_messages ORDER BY rowid").all();

function unreadOf(db: DatabaseSync): Map<string, string[]> {
  const rows = shown(db);
  return new Map(
    db
      .prepare("SELECT member_id, through_message_id FROM projection_thread_reads")
      .all()
      .map(({ member_id, through_message_id }) => [
        String(member_id),
        rows
          .slice(rows.findIndex((row) => row.message_id === through_message_id) + 1)
          .filter((row) => row.author !== "user" && itemTypeCountsAsUnread(row.item_type?.toString()))
          .map((row) => String(row.message_id)),
      ]),
  );
}

describe("late answer order migration", () => {
  it.each(schemaVersionsThatChange({ tables: TABLES, from: 8, through: MIGRATION_VERSION - 1 }))(
    "shows a late answer below the report before it from schema %i and keeps every message",
    (version) => {
      const db = databaseAt(version);
      const before = messages(db);

      migrateOpenBotDatabase(db);

      const seeded = new Set(seedsAt(version).map(({ id }) => id));
      expect(order(db)).toEqual(MOVED_ORDER.filter((id) => seeded.has(id)));
      expect(messages(db)).toEqual(before);
      const migrated = shown(db);
      refreshThreadOrder(db, THREAD);
      expect(shown(db)).toEqual(migrated);
      expect(latestAppliedVersion(db)).toBe(LATEST_SCHEMA_VERSION);
      expect(healthProblems(db)).toEqual([]);
    },
  );

  it("gives the order that the clients compute", () => {
    expect(sortConversationMessages(MESSAGES.map(stored)).map(({ id }) => id)).toEqual(MOVED_ORDER);
  });

  it("keeps each unread message unread and each fully read chat read, for a marker on any message", () => {
    const db = databaseAt(MIGRATION_VERSION - 1);
    seedMarkers(db);
    const before = unreadOf(db);

    migrateOpenBotDatabase(db);

    const after = unreadOf(db);
    expect(after.size).toBe(MARKERS.length);
    for (const [member, unread] of before) {
      expect(after.get(member), member).toEqual(expect.arrayContaining(unread));
      if (unread.length === 0) expect(after.get(member), member).toEqual([]);
    }
    expect(before.get("member-last-report")).toEqual([]);
    expect(db.prepare("SELECT name FROM sqlite_temp_master").all()).toEqual([]);
  });

  it("rolls back the order and the markers after a late failure, then retries", () => {
    const db = databaseAt(MIGRATION_VERSION - 1);
    seedMarkers(db);
    const released = shown(db);
    const unread = unreadOf(db);
    db.exec(`CREATE TEMP TRIGGER fail_order BEFORE INSERT ON schema_migrations WHEN new.version = ${MIGRATION_VERSION}
      BEGIN SELECT RAISE(ABORT, 'late failure'); END;`);
    expect(() => migrateOpenBotDatabase(db)).toThrow(`migration to version ${MIGRATION_VERSION} failed`);
    expect(shown(db)).toEqual(released);
    expect(unreadOf(db)).toEqual(unread);
    db.exec("DROP TRIGGER fail_order");
    migrateOpenBotDatabase(db);
    expect(order(db)).toEqual(MOVED_ORDER);
  });
});
