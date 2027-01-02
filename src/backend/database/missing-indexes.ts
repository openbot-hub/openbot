import { DatabaseSync } from "node:sqlite";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import { applyOpenBotMigrations, LATEST_SCHEMA_VERSION } from "../openbot-database-schema";
import schemaHistory from "../openbot-database-schema-history.json";
import { databaseRows, requiredStringColumn } from "./database-rows";
import { withTransaction } from "./sqlite-transaction";

const logger = createOpenBotLogger("missing-indexes");

const INDEX_KEY_PREFIX = "index ";

export function restoreMissingIndexes(db: DatabaseSync, schemaVersion: number): void {
  if (schemaVersion > LATEST_SCHEMA_VERSION) return;
  const present = readIndexes(db);
  const missing = expectedIndexNames(schemaVersion).filter((name) => !present.has(name));
  if (missing.length === 0) return;
  const declarations = declaredIndexes(schemaVersion);
  for (const index of missing) {
    const sql = declarations.get(index);
    if (sql === undefined) continue;
    const startedAt = performance.now();
    try {
      withTransaction(db, () => db.exec(sql));
      logger.warn("A missing database index was created again.", {
        index,
        durationMs: Math.round(performance.now() - startedAt),
      });
    } catch (error) {
      logger.error("A missing database index could not be created again.", { index, error: toLogValue(error) });
    }
  }
}

function expectedIndexNames(schemaVersion: number): string[] {
  const names = new Set<string>();
  for (const [version, changes] of Object.entries<Record<string, string | null>>(schemaHistory)) {
    if (Number(version) > schemaVersion) break;
    for (const [key, sql] of Object.entries(changes)) {
      if (!key.startsWith(INDEX_KEY_PREFIX)) continue;
      const name = key.slice(INDEX_KEY_PREFIX.length);
      if (sql === null) names.delete(name);
      else names.add(name);
    }
  }
  return [...names];
}

function declaredIndexes(throughVersion: number): Map<string, string> {
  const db = new DatabaseSync(":memory:");
  try {
    applyOpenBotMigrations(db, { throughVersion });
    return readIndexes(db);
  } finally {
    db.close();
  }
}

function readIndexes(db: DatabaseSync): Map<string, string> {
  return new Map(
    databaseRows(db.prepare("SELECT name, sql FROM sqlite_schema WHERE type = 'index' AND sql IS NOT NULL").all()).map(
      (row) => [requiredStringColumn(row, "name").toLowerCase(), requiredStringColumn(row, "sql")],
    ),
  );
}
