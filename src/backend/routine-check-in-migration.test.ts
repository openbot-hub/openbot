// @vitest-environment node

import type { DatabaseSync } from "node:sqlite";
import { AGENT_CHECK_IN_INSTRUCTION } from "@openbot/team-client/follow-ups";
import { afterEach, describe, expect, it } from "vitest";
import {
  buildDatabaseAtVersion,
  healthProblems,
  latestAppliedVersion,
  openHarnessDatabase,
  query,
  readTableRows,
  releasedDatabaseCases,
  seedEveryTable,
  type TableRows,
} from "./migration-harness";
import { V88_CHECK_IN_INSTRUCTION } from "./migrations/0088-agent-routine-check-in";
import { LATEST_SCHEMA_VERSION, migrateOpenBotDatabase, NewerDatabaseError } from "./openbot-database-schema";

const VERSION = 88;
const EDITED = `${V88_CHECK_IN_INSTRUCTION}\nOnly check the Acme project.`;
const SOURCES = new Set([VERSION - 1]);
for (const released of releasedDatabaseCases()) {
  const version = released.migrations.at(-1);
  if (version && version >= 8 && version < VERSION) SOURCES.add(version);
}

const databases: DatabaseSync[] = [];
afterEach(() => {
  for (const db of databases.splice(0)) db.close();
});

function open(version?: number): DatabaseSync {
  const db = openHarnessDatabase();
  databases.push(db);
  if (version !== undefined) {
    buildDatabaseAtVersion(db, version);
    seedEveryTable(db);
    const add = db.prepare(
      `INSERT INTO projection_agent_routines (routine_id, agent_id, name, instruction, active, timezone, created_at,
         updated_at, last_event_sequence) VALUES (?, 'chief', 'Check-in 界', ?, ?, 'UTC', 'now', 'now', 1)`,
    );
    add.run("default", V88_CHECK_IN_INSTRUCTION, 1);
    add.run("paused", `\n ${V88_CHECK_IN_INSTRUCTION}\t`, 0);
    add.run("edited", EDITED, 1);
    migrateOpenBotDatabase(db, { throughVersion: VERSION - 1 });
  }
  return db;
}

function withCheckIns(before: TableRows): TableRows {
  const expected: TableRows = new Map(before);
  const routines = before.get("projection_agent_routines");
  if (!routines) throw new Error("The fixture has no agent routine table.");
  expected.set("projection_agent_routines", {
    columns: [...routines.columns, "check_in"],
    rows: routines.rows.map((row) => ({
      ...row,
      check_in: String(row.instruction).trim() === V88_CHECK_IN_INSTRUCTION ? 1 : null,
    })),
  });
  return expected;
}

function routineColumns(db: DatabaseSync, table = "projection_agent_routines"): string[] {
  return query(db, `PRAGMA table_info(${table})`).map((row) => String(row.name));
}

function expectHealthy(db: DatabaseSync): void {
  expect(latestAppliedVersion(db)).toBe(VERSION);
  expect(query(db, "PRAGMA foreign_keys")).toEqual([{ foreign_keys: 1 }]);
  expect(healthProblems(db)).toEqual([]);
}

describe("agent routine check-in migration", () => {
  it("looks for the instruction that the app writes", () => {
    expect(V88_CHECK_IN_INSTRUCTION).toBe(AGENT_CHECK_IN_INSTRUCTION);
  });

  it.each([...SOURCES])("keeps all data from schema %i and marks only routines with the default text", (version) => {
    const db = open(version);
    const before = readTableRows(db);
    migrateOpenBotDatabase(db, { throughVersion: VERSION });
    expect(readTableRows(db)).toEqual(withCheckIns(before));
    expect(
      query(
        db,
        `SELECT routine_id, check_in FROM projection_agent_routines
         WHERE routine_id IN ('default', 'paused', 'edited') ORDER BY routine_id`,
      ),
    ).toEqual([
      { routine_id: "default", check_in: 1 },
      { routine_id: "edited", check_in: null },
      { routine_id: "paused", check_in: 1 },
    ]);
    expect(routineColumns(db, "projection_channel_routines")).not.toContain("check_in");
    expectHealthy(db);
  });

  it("rolls back the column and the marks if the marker fails and permits a retry", () => {
    const db = open(VERSION - 1);
    const before = readTableRows(db);
    const columnsBefore = routineColumns(db);
    db.exec(`CREATE TEMP TRIGGER fail_marker BEFORE INSERT ON schema_migrations WHEN new.version=${VERSION}
      BEGIN SELECT RAISE(ABORT, 'fixture failure'); END;`);
    expect(() => migrateOpenBotDatabase(db)).toThrow(`migration to version ${VERSION} failed`);
    expect(latestAppliedVersion(db)).toBe(VERSION - 1);
    expect(routineColumns(db)).toEqual(columnsBefore);
    expect(readTableRows(db)).toEqual(before);
    expect(query(db, "PRAGMA foreign_keys")).toEqual([{ foreign_keys: 1 }]);
    db.exec("DROP TRIGGER fail_marker");
    migrateOpenBotDatabase(db, { throughVersion: VERSION });
    expect(readTableRows(db)).toEqual(withCheckIns(before));
    expectHealthy(db);
  });

  it("keeps the mark of an edited check-in when it runs again", () => {
    const db = open(VERSION - 1);
    migrateOpenBotDatabase(db, { throughVersion: VERSION });
    db.prepare("UPDATE projection_agent_routines SET instruction = ? WHERE routine_id = 'default'").run(EDITED);
    const before = readTableRows(db);
    db.prepare("DELETE FROM schema_migrations WHERE version = ?").run(VERSION);
    migrateOpenBotDatabase(db, { throughVersion: VERSION });
    expect(readTableRows(db)).toEqual(before);
    expect(() => db.exec("UPDATE projection_agent_routines SET check_in = 2")).toThrow("CHECK");
    expectHealthy(db);
  });

  it("refuses a downgrade and an incomplete history before it changes the database", () => {
    const db = open(VERSION - 1);
    const before = readTableRows(db);
    const columnsBefore = routineColumns(db);
    db.prepare("INSERT INTO schema_migrations VALUES (?, 'now')").run(LATEST_SCHEMA_VERSION + 1);
    expect(() => migrateOpenBotDatabase(db)).toThrow(NewerDatabaseError);
    db.prepare("DELETE FROM schema_migrations WHERE version = ?").run(LATEST_SCHEMA_VERSION + 1);
    db.exec("DELETE FROM schema_migrations WHERE version = 20");
    expect(() => migrateOpenBotDatabase(db)).toThrow("missing version 20");
    expect(readTableRows(db)).toEqual(before);
    expect(routineColumns(db)).toEqual(columnsBefore);
  });
});
