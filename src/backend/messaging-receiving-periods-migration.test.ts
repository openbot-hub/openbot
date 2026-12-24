// @vitest-environment node

import type { DatabaseSync } from "node:sqlite";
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
import { LATEST_SCHEMA_VERSION, migrateOpenBotDatabase, NewerDatabaseError } from "./openbot-database-schema";

const VERSION = 89;
const TABLE = "projection_messaging_receiving_periods";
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
    migrateOpenBotDatabase(db, { throughVersion: VERSION - 1 });
  }
  return db;
}

function withEmptyPeriods(before: TableRows): TableRows {
  const expected: TableRows = new Map(before);
  expected.set(TABLE, { columns: ["connection_id", "started_at", "ended_at"], rows: [] });
  return expected;
}

function periodObjects(db: DatabaseSync) {
  return query(db, `SELECT name FROM sqlite_master WHERE tbl_name = '${TABLE}' AND type = 'table'`);
}

function expectHealthy(db: DatabaseSync): void {
  expect(latestAppliedVersion(db)).toBe(VERSION);
  expect(query(db, "PRAGMA foreign_keys")).toEqual([{ foreign_keys: 1 }]);
  expect(healthProblems(db)).toEqual([]);
}

describe("messaging receiving periods migration", () => {
  it.each([...SOURCES])("keeps all data from schema %i and adds an empty table", (version) => {
    const db = open(version);
    const before = readTableRows(db);
    expect(before.get("projection_agents")?.rows.length).toBeGreaterThan(0);
    migrateOpenBotDatabase(db, { throughVersion: VERSION });
    expect(Object.fromEntries(readTableRows(db))).toEqual(Object.fromEntries(withEmptyPeriods(before)));
    expectHealthy(db);
  });

  it("rolls back the table if the marker fails and permits a retry", () => {
    const db = open(VERSION - 1);
    const before = readTableRows(db);
    db.exec(`CREATE TEMP TRIGGER fail_marker BEFORE INSERT ON schema_migrations WHEN new.version=${VERSION}
      BEGIN SELECT RAISE(ABORT, 'fixture failure'); END;`);
    expect(() => migrateOpenBotDatabase(db)).toThrow(`migration to version ${VERSION} failed`);
    expect(latestAppliedVersion(db)).toBe(VERSION - 1);
    expect(periodObjects(db)).toEqual([]);
    expect(readTableRows(db)).toEqual(before);
    expect(query(db, "PRAGMA foreign_keys")).toEqual([{ foreign_keys: 1 }]);
    db.exec("DROP TRIGGER fail_marker");
    migrateOpenBotDatabase(db, { throughVersion: VERSION });
    expect(periodObjects(db)).toEqual([{ name: TABLE }]);
    expectHealthy(db);
  });

  it("refuses a downgrade and an incomplete history before it changes the database", () => {
    const db = open(VERSION - 1);
    const before = readTableRows(db);
    db.prepare("INSERT INTO schema_migrations VALUES (?, 'now')").run(LATEST_SCHEMA_VERSION + 1);
    expect(() => migrateOpenBotDatabase(db)).toThrow(NewerDatabaseError);
    db.prepare("DELETE FROM schema_migrations WHERE version = ?").run(LATEST_SCHEMA_VERSION + 1);
    db.exec("DELETE FROM schema_migrations WHERE version = 20");
    expect(() => migrateOpenBotDatabase(db)).toThrow("missing version 20");
    expect(readTableRows(db)).toEqual(before);
    expect(periodObjects(db)).toEqual([]);
  });

  it("keeps one period for each start and refuses an unknown connection, also when it runs again", () => {
    const db = open(VERSION - 1);
    migrateOpenBotDatabase(db, { throughVersion: VERSION });
    const connection = String(
      query(db, "SELECT connection_id FROM projection_messaging_connections")[0]?.connection_id,
    );
    const insert = db.prepare(`INSERT INTO ${TABLE} VALUES (?, ?, ?)`);
    const [start, end] = ["2026-12-20T09:00:00.000Z", "2026-12-20T10:00:00.000Z"];
    insert.run(connection, start, end);
    expect(() => insert.run(connection, start, end)).toThrow("UNIQUE");
    expect(() => insert.run("unknown", start, end)).toThrow("FOREIGN KEY");
    db.prepare("DELETE FROM schema_migrations WHERE version = ?").run(VERSION);
    migrateOpenBotDatabase(db, { throughVersion: VERSION });
    expect(query(db, `SELECT * FROM ${TABLE}`)).toEqual([
      { connection_id: connection, started_at: start, ended_at: end },
    ]);
    expectHealthy(db);
  });
});
