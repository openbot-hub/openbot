import {
  accessSync,
  chmodSync,
  closeSync,
  existsSync,
  constants as fileAccess,
  fstatSync,
  openSync,
  readSync,
  statSync,
} from "node:fs";
import { freemem } from "node:os";
import { basename, dirname } from "node:path";
import { createInterface } from "node:readline";
import { constants, DatabaseSync, type StatementSync } from "node:sqlite";
import { Context, Effect, Layer, ManagedRuntime, Result, Schema } from "effect";
import { withTransaction } from "../database/sqlite-transaction.ts";
import type {
  AgentDatabaseCopyTables,
  AgentDatabaseFailure,
  AgentDatabaseHostReady,
  AgentDatabaseLimits,
  AgentDatabaseMode,
  AgentDatabaseParameter,
  AgentDatabaseRequest,
  AgentDatabaseResponse,
  AgentDatabaseRows,
  AgentDatabaseStatement,
  AgentDatabaseValue,
  AgentTableLeftOutReason,
} from "./agent-database-protocol";

const METADATA_TABLE = "openbot_metadata";

const SCHEMA_VERSION = 1;

const MAX_OPEN_DATABASES = 8;

const ALLOWED_VTABLE_MODULES = new Set(["fts5", "fts5vocab", "rtree", "rtreecheck"]);

const MODULE_PRAGMAS = new Set(["data_version", "page_size"]);

const READ_AHEAD_CHUNK_BYTES = 8 * 1024 * 1024;
const READ_AHEAD_MEMORY_SHARE = 0.8;

const SQLITE_BUSY = 5;
const SQLITE_FULL = 13;
const SQLITE_READONLY_ROLLBACK = 776;
const SQLITE_READONLY = 8;
const SQLITE_IOERR = 10;
const SQLITE_CORRUPT = 11;

const LARGEST_PROBLEM_COUNT = 2_147_483_647;
const REBUILD_TIME_PER_QUICK_CHECK = 2;
const TIMED_LOOKUPS = 20_000;
const LOOKUP_MS_WITHOUT_ROWID = 0.01;
const INDEX_PROBLEM =
  /^(?:row \d+ missing from index|row \d+ values differ from index|wrong # of entries in index|non-unique entry in index) (.+)$/u;

const DENIED_FUNCTIONS = new Set(["load_extension", "readfile", "writefile", "edit", "fts3_tokenizer"]);

interface OpenDatabase {
  database: DatabaseSync;
  lastUsedAt: number;
}

const open = new Map<string, OpenDatabase>();

let provisioning = false;

let protectedTables = new Set<string>();

function authorize(
  action: number,
  first: string | null,
  second: string | null,
  _database: string | null,
  triggerOrView: string | null,
): number {
  switch (action) {
    case constants.SQLITE_ATTACH:
    case constants.SQLITE_DETACH:
      return constants.SQLITE_DENY;
    case constants.SQLITE_PRAGMA:
      return second === null && first !== null && MODULE_PRAGMAS.has(first.toLowerCase())
        ? constants.SQLITE_OK
        : constants.SQLITE_DENY;
    case constants.SQLITE_CREATE_VTABLE:
      return second !== null && ALLOWED_VTABLE_MODULES.has(second.toLowerCase())
        ? constants.SQLITE_OK
        : constants.SQLITE_DENY;
    case constants.SQLITE_FUNCTION:
      return second !== null && DENIED_FUNCTIONS.has(second.toLowerCase())
        ? constants.SQLITE_DENY
        : constants.SQLITE_OK;
    case constants.SQLITE_INSERT:
    case constants.SQLITE_UPDATE:
    case constants.SQLITE_DELETE:
      return first === METADATA_TABLE && !(provisioning && triggerOrView === null)
        ? constants.SQLITE_DENY
        : constants.SQLITE_OK;
    case constants.SQLITE_DROP_TABLE:
    case constants.SQLITE_DROP_VTABLE:
      return tableOwnedByAnother(first);
    case constants.SQLITE_ALTER_TABLE:
      return tableOwnedByAnother(second);
    case constants.SQLITE_CREATE_TRIGGER:
    case constants.SQLITE_DROP_TRIGGER:
    case constants.SQLITE_DROP_TEMP_TRIGGER:
      return tableOwnedByAnother(second);
    case constants.SQLITE_CREATE_TEMP_TRIGGER:
      return constants.SQLITE_DENY;
    default:
      return constants.SQLITE_OK;
  }
}

function tableOwnedByAnother(table: string | null): number {
  if (provisioning) return constants.SQLITE_OK;
  if (table === null) return constants.SQLITE_OK;
  const name = table.toLowerCase();
  return name === METADATA_TABLE || protectedTables.has(name) ? constants.SQLITE_DENY : constants.SQLITE_OK;
}

function openDatabase(request: AgentDatabaseStatement): DatabaseSync {
  const key = `${request.mode}:${request.databasePath}`;
  const cached = open.get(key);
  if (cached) {
    cached.lastUsedAt = Date.now();
    return cached.database;
  }
  if (!request.provision && !existsSync(request.databasePath)) {
    throw new HostFailure(
      "missing",
      `${basename(request.databasePath)} does not exist yet. Write something to it first.`,
    );
  }

  const database = new DatabaseSync(request.databasePath, {
    readOnly: request.mode === "read",
    allowExtension: false,
    enableForeignKeyConstraints: true,
    enableDoubleQuotedStringLiterals: false,
    timeout: request.limits.busyTimeoutMs,
  });
  try {
    checkSchemaVersion(database, "main", request.mode);
    database.exec("PRAGMA trusted_schema = OFF");
    database.exec(`PRAGMA max_page_count = ${request.limits.maxPageCount}`);
    if (typeof database.setAuthorizer !== "function") {
      throw new HostFailure("internal", "Shared data is unavailable in this build.");
    }
    database.setAuthorizer(authorize);
  } catch (error) {
    database.close();
    throw error;
  }

  evictOldest();
  open.set(key, { database, lastUsedAt: Date.now() });
  return database;
}

function checkSchemaVersion(database: DatabaseSync, schema: "main" | "source", mode: AgentDatabaseMode): void {
  const row = database.prepare(`PRAGMA ${schema}.user_version`).get();
  const version = row === undefined ? 0 : Number(row.user_version);
  if (version > SCHEMA_VERSION) {
    throw new HostFailure(
      "newer-schema",
      `A newer version of OpenBot made the shared tables file (schema ${version}; this version reads ${SCHEMA_VERSION}). Nothing was read or changed. Install the newer version of OpenBot to use the shared tables.`,
    );
  }
  if (mode === "write" && version < SCHEMA_VERSION) database.exec(`PRAGMA user_version = ${SCHEMA_VERSION}`);
}

function evictOldest(): void {
  while (open.size >= MAX_OPEN_DATABASES) {
    let oldestKey: string | null = null;
    let oldestAt = Number.POSITIVE_INFINITY;
    for (const [key, entry] of open) {
      if (entry.lastUsedAt < oldestAt) {
        oldestAt = entry.lastUsedAt;
        oldestKey = key;
      }
    }
    if (oldestKey === null) return;
    closeKey(oldestKey);
  }
}

function closeKey(key: string): void {
  const entry = open.get(key);
  if (!entry) return;
  open.delete(key);
  try {
    entry.database.close();
  } catch {}
}

function closePath(databasePath: string): void {
  for (const mode of ["read", "write"] satisfies AgentDatabaseMode[]) closeKey(`${mode}:${databasePath}`);
}

class HostFailure extends Schema.TaggedError<HostFailure>()("AgentDatabaseHostFailure", {
  kind: Schema.Literals(["sqlite", "not-authorized", "size-limit", "busy", "missing", "newer-schema", "internal"]),
  message: Schema.String,
  sqliteCode: Schema.optional(Schema.Number),
}) {
  constructor(kind: AgentDatabaseFailure["kind"], message: string, sqliteCode?: number) {
    super({ kind, message, ...(sqliteCode === undefined ? {} : { sqliteCode }) });
  }

  get failure(): AgentDatabaseFailure {
    return {
      kind: this.kind,
      message: this.message,
      ...(this.sqliteCode === undefined ? {} : { sqliteCode: this.sqliteCode }),
    };
  }
}

function cellValue(value: unknown, maxCellChars: number): AgentDatabaseValue {
  if (value === null || value === undefined) return null;
  if (value instanceof Uint8Array) return { blobBytes: value.byteLength };
  if (typeof value === "bigint") {
    return Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
  }
  if (typeof value === "number") return value;
  const text = String(value);
  return text.length > maxCellChars ? `${text.slice(0, maxCellChars)}…` : text;
}

function readRows(
  statement: StatementSync,
  parameters: readonly AgentDatabaseParameter[],
  limits: AgentDatabaseLimits,
): AgentDatabaseRows {
  statement.setReturnArrays(true);
  const iterator = statement.iterate(...parameters);
  try {
    let next = iterator.next();
    const columns = statement.columns().map((column, index) => column.name ?? column.column ?? `column${index + 1}`);
    const rows: AgentDatabaseValue[][] = [];
    const result = { columns, rows, truncated: false, changes: 0, lastInsertRowid: null };
    let bytes = Buffer.byteLength(JSON.stringify(result));
    if (bytes > limits.maxResultBytes) {
      throw new HostFailure(
        "size-limit",
        "The column names exceed the page size. Select fewer columns or use shorter aliases.",
      );
    }
    for (; !next.done; next = iterator.next()) {
      if (rows.length >= limits.maxRows) {
        result.truncated = true;
        break;
      }
      const raw = next.value;
      const cells: unknown[] = Array.isArray(raw) ? raw : Object.values(raw);
      const row: AgentDatabaseValue[] = [];
      let added = 2 + (rows.length === 0 ? 0 : 1);
      for (const cell of cells) {
        const value = cellValue(cell, limits.maxCellChars);
        added += Buffer.byteLength(JSON.stringify(value)) + (row.length === 0 ? 0 : 1);
        if (bytes + added > limits.maxResultBytes) break;
        row.push(value);
      }
      if (bytes + added > limits.maxResultBytes) {
        if (rows.length === 0) {
          throw new HostFailure(
            "size-limit",
            "The first row exceeds the page size. Select fewer columns or read long text in parts with substr().",
          );
        }
        result.truncated = true;
        break;
      }
      bytes += added;
      rows.push(row);
    }
    return result;
  } finally {
    iterator.return?.();
  }
}

function runStatement(statement: StatementSync, parameters: readonly AgentDatabaseParameter[]): AgentDatabaseRows {
  const result = statement.run(...parameters);
  const rowid = result.lastInsertRowid;
  return {
    columns: [],
    rows: [],
    truncated: false,
    changes: Number(result.changes),
    lastInsertRowid: typeof rowid === "bigint" ? (Number.isSafeInteger(Number(rowid)) ? Number(rowid) : null) : rowid,
  };
}

function toFailure(error: unknown, request: AgentDatabaseStatement | AgentDatabaseCopyTables): AgentDatabaseFailure {
  const { databasePath } = request;
  if (error instanceof HostFailure) return redactFailure(error.failure, databasePath);
  const code = typeof error === "object" && error !== null && "errcode" in error ? Number(error.errcode) : undefined;
  const message = error instanceof Error ? error.message : String(error);

  if (code === SQLITE_FULL) {
    return {
      kind: "size-limit",
      message: "The shared database reached its 256 MB limit. Delete rows or tables that are no longer needed.",
      sqliteCode: code,
    };
  }
  const writes = request.kind === "copy-tables" || request.mode === "write";
  if (writes && code !== undefined && (code & 0xff) === SQLITE_READONLY) {
    return {
      kind: "sqlite",
      message:
        "Nothing was saved, because OpenBot does not have permission to change the shared tables file or its Data folder. The user account that runs OpenBot needs permission to change that folder and the files in it.",
      sqliteCode: code,
    };
  }
  if (code === SQLITE_BUSY) {
    return {
      kind: "busy",
      message: "The shared database was busy with another statement. Try the call again.",
      sqliteCode: code,
    };
  }
  if (/not authorized/i.test(message)) {
    return {
      kind: "not-authorized",
      message:
        "SQLite refused part of this statement. ATTACH, DETACH, PRAGMA, VACUUM, extensions, and TEMP triggers are not available, and a table another agent created cannot be dropped, altered, or given a trigger.",
      ...(code === undefined ? {} : { sqliteCode: code }),
    };
  }
  return redactFailure({ kind: "sqlite", message, ...(code === undefined ? {} : { sqliteCode: code }) }, databasePath);
}

function redactFailure(failure: AgentDatabaseFailure, databasePath: string): AgentDatabaseFailure {
  return { ...failure, message: failure.message.replaceAll(databasePath, basename(databasePath)) };
}

function loadFileIntoSystemCache(path: string): void {
  try {
    const file = openSync(path, "r");
    try {
      const memory = Math.min(freemem(), process.constrainedMemory() || Number.POSITIVE_INFINITY);
      if (fstatSync(file).size > memory * READ_AHEAD_MEMORY_SHARE) return;
      const chunk = Buffer.allocUnsafe(READ_AHEAD_CHUNK_BYTES);
      while (readSync(file, chunk, 0, chunk.length, null) > 0);
    } finally {
      closeSync(file);
    }
  } catch {}
}

function quickCheckProblems(database: DatabaseSync): AgentDatabaseValue[][] {
  return database
    .prepare("PRAGMA quick_check(20)")
    .all()
    .map((row) => [String(row.quick_check)]);
}

function damagedIndexes(database: DatabaseSync): AgentDatabaseValue[][] {
  const tables = new Map(
    database
      .prepare("SELECT name, tbl_name FROM sqlite_schema WHERE type = 'index'")
      .all()
      .map((row) => [String(row.name), String(row.tbl_name)]),
  );
  const damaged = new Map<string, string>();
  for (const row of database.prepare(`PRAGMA integrity_check(${LARGEST_PROBLEM_COUNT})`).iterate()) {
    const problem = String(row.integrity_check);
    if (problem === "ok") break;
    const index = INDEX_PROBLEM.exec(problem)?.[1];
    const table = index === undefined ? undefined : tables.get(index);
    if (index === undefined || table === undefined) throw new Error("The database has damage outside its indexes.");
    damaged.set(index, table);
  }
  const checked = new Set<string>();
  const rebuildMs = new Map(
    [...new Set(damaged.values())].map((table) => [table, estimatedRebuildMs(database, table)]),
  );
  return [...damaged].map(([index, table]) => {
    const tableCheckMs = checked.has(table) ? 0 : estimatedLookupsMs(database, table);
    checked.add(table);
    return [index, Math.round((rebuildMs.get(table) ?? 0) + tableCheckMs)];
  });
}

function quoteName(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

function estimatedRebuildMs(database: DatabaseSync, table: string): number {
  const startedAt = performance.now();
  database.prepare(`PRAGMA quick_check(${quoteName(table)})`).all();
  return (performance.now() - startedAt) * REBUILD_TIME_PER_QUICK_CHECK;
}

function estimatedLookupsMs(database: DatabaseSync, table: string): number {
  const rows = Number(
    database.prepare(`SELECT count(*) AS total FROM ${quoteName(table)} NOT INDEXED`).get()?.total ?? 0,
  );
  const indexes = Number(
    database.prepare("SELECT count(*) AS total FROM sqlite_schema WHERE type = 'index' AND tbl_name = ?").get(table)
      ?.total ?? 0,
  );
  return rows * indexes * lookupMs(database, table);
}

function lookupMs(database: DatabaseSync, table: string): number {
  const withoutRowid = database.prepare("SELECT 1 FROM pragma_table_list WHERE name = ? AND wr = 1").get(table);
  if (withoutRowid) return LOOKUP_MS_WITHOUT_ROWID;
  const lookups = database.prepare(
    `WITH RECURSIVE
       last(id) AS MATERIALIZED (SELECT max(rowid) FROM ${quoteName(table)}),
       pick(step, id) AS (
         VALUES (1, abs(random() % 1000000007))
         UNION ALL SELECT step + 1, abs(random() % 1000000007) FROM pick WHERE step < ${TIMED_LOOKUPS}
       )
     SELECT count(row.rowid) AS found
     FROM pick CROSS JOIN last CROSS JOIN ${quoteName(table)} AS row ON row.rowid = 1 + pick.id % last.id`,
  );
  const startedAt = performance.now();
  lookups.get();
  return (performance.now() - startedAt) / TIMED_LOOKUPS;
}

function checkDatabase(
  databasePath: string,
  columns: string[],
  check: (database: DatabaseSync) => AgentDatabaseValue[][],
): Effect.Effect<AgentDatabaseRows, HostFailure> {
  return Effect.try({
    try: () => {
      loadFileIntoSystemCache(databasePath);
      const database = new DatabaseSync(databasePath, { readOnly: true, timeout: 5_000 });
      try {
        return { columns, rows: check(database), truncated: false, changes: 0, lastInsertRowid: null };
      } finally {
        database.close();
      }
    },
    catch: (error) => {
      const code =
        typeof error === "object" && error !== null && "errcode" in error ? Number(error.errcode) : undefined;
      const failure = redactFailure(
        { kind: "sqlite", message: error instanceof Error ? error.message : String(error) },
        databasePath,
      );
      return new HostFailure(failure.kind, failure.message, code);
    },
  });
}

interface SchemaObject {
  type: string;
  name: string;
  table: string;
  sql: string;
}

interface CopiedTable extends SchemaObject {
  withoutRowid: boolean;
  internal: string[];
  columns: string[];
}

const SCHEMA_NAME =
  /^(CREATE (?:UNIQUE )?(?:INDEX|TRIGGER) )("(?:[^"]|"")*"|`(?:[^`]|``)*`|'(?:[^']|'')*'|\[[^\]]*\]|[^\s"'`[(]+)/iu;
const ROWID_NAMES = ["rowid", "_rowid_", "oid"];

function runCheckedSchema(database: DatabaseSync, sql: string, tables: ReadonlySet<string> = new Set()): void {
  withAuthorizer(database, tables, () => database.prepare(sql).run());
}

function withAuthorizer<A>(database: DatabaseSync, tables: ReadonlySet<string>, operation: () => A): A {
  protectedTables = new Set(tables);
  database.setAuthorizer(authorize);
  try {
    return operation();
  } finally {
    database.setAuthorizer(null);
    protectedTables = new Set();
  }
}

function sourceObjects(database: DatabaseSync): SchemaObject[] {
  return database
    .prepare(
      `SELECT type, name, tbl_name, sql FROM source.sqlite_schema
       WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite~_%' ESCAPE '~' AND tbl_name <> '${METADATA_TABLE}' ORDER BY name`,
    )
    .all()
    .map((row) => ({
      type: String(row.type),
      name: String(row.name),
      table: String(row.tbl_name),
      sql: String(row.sql),
    }));
}

function openEmptySchema(): DatabaseSync {
  const schema = new DatabaseSync(":memory:", {
    allowExtension: false,
    enableForeignKeyConstraints: true,
    defensive: false,
  });
  schema.exec("PRAGMA trusted_schema = OFF");
  return schema;
}

function isVirtualTable(object: SchemaObject): boolean {
  return /^CREATE VIRTUAL/iu.test(object.sql);
}

function internalTables(table: SchemaObject): string[] {
  const schema = openEmptySchema();
  try {
    runCheckedSchema(schema, table.sql);
    return schema
      .prepare("SELECT name FROM sqlite_schema WHERE type = 'table' AND name <> ?")
      .all(table.name)
      .map((row) => String(row.name));
  } catch {
    return [];
  } finally {
    schema.close();
  }
}

function sourceTables(database: DatabaseSync, objects: readonly SchemaObject[]): CopiedTable[] {
  const withoutRowid = new Set(
    database
      .prepare("SELECT name FROM pragma_table_list WHERE schema = 'source' AND wr = 1")
      .all()
      .map((row) => String(row.name)),
  );
  const listColumns = database.prepare(
    "SELECT name FROM pragma_table_xinfo(?, 'source') WHERE hidden = 0 ORDER BY cid",
  );
  const tables = objects.filter((object) => object.type === "table");
  const names = new Set(tables.map(({ name }) => name));
  const internal = new Map(
    tables.filter(isVirtualTable).map((table) => [table.name, internalTables(table).filter((name) => names.has(name))]),
  );
  const internalNames = new Set([...internal.values()].flat());
  return tables
    .filter(({ name }) => !internalNames.has(name))
    .map((table) => ({
      ...table,
      withoutRowid: withoutRowid.has(table.name),
      internal: internal.get(table.name) ?? [],
      columns: isVirtualTable(table) ? [] : listColumns.all(table.name).map((row) => String(row.name)),
    }));
}

function statementsThatUse(schema: DatabaseSync, object: SchemaObject): string[] {
  const name = quoteName(object.name);
  const statements = [`SELECT * FROM ${name}`, `INSERT INTO ${name} DEFAULT VALUES`, `DELETE FROM ${name}`];
  try {
    const columns = schema.prepare("SELECT name FROM pragma_table_xinfo(?) WHERE hidden = 0").all(object.name);
    const changes = columns.map((column) => `${quoteName(String(column.name))} = NULL`);
    if (changes.length > 0) statements.push(`UPDATE ${name} SET ${changes.join(", ")}`);
  } catch {}
  return statements.filter((sql) => statementWorks(schema, object, sql));
}

function statementWorks(schema: DatabaseSync, object: SchemaObject, sql: string): boolean {
  try {
    withAuthorizer(schema, new Set(), () => {
      const statement = schema.prepare(sql);
      if (isVirtualTable(object) && sql.startsWith("SELECT")) statement.get();
    });
    return true;
  } catch {
    return false;
  }
}

function leaveOutBroken(
  objects: readonly SchemaObject[],
  tables: ReadonlySet<string>,
  leftOut: Map<string, AgentTableLeftOutReason>,
): void {
  const schema = openEmptySchema();
  try {
    const parts = objects.filter(
      (object) => object.type === "view" || (object.type === "table" && tables.has(object.name)),
    );
    for (const object of parts) if (object.type === "table") runCheckedSchema(schema, object.sql);
    for (const type of ["index", "view", "trigger"])
      for (const object of objects) if (object.type === type) runCheckedSchema(schema, object.sql);
    const statements = new Map(parts.map((object) => [object.name, statementsThatUse(schema, object)]));
    const drop = (object: SchemaObject) =>
      runCheckedSchema(schema, `DROP ${object.type === "view" ? "VIEW" : "TABLE"} ${quoteName(object.name)}`);
    for (const object of parts) if (leftOut.has(object.name)) drop(object);
    for (let changed = true; changed; ) {
      changed = false;
      for (const object of parts) {
        if (leftOut.has(object.name)) continue;
        if (statements.get(object.name)?.every((sql) => statementWorks(schema, object, sql))) continue;
        drop(object);
        leftOut.set(object.name, "needs-another");
        changed = true;
      }
    }
  } finally {
    schema.close();
  }
}

function copyRows(database: DatabaseSync, table: CopiedTable): void {
  if (isVirtualTable(table)) {
    for (const internal of table.internal) {
      const name = quoteName(internal);
      database.exec(`DELETE FROM main.${name}; INSERT INTO main.${name} SELECT * FROM source.${name}`);
    }
    return;
  }
  const taken = new Set(table.columns.map((column) => column.toLowerCase()));
  const rowid = table.withoutRowid ? undefined : ROWID_NAMES.find((name) => !taken.has(name));
  const columns = [...(rowid ? [rowid] : []), ...table.columns.map(quoteName)].join(", ");
  const name = quoteName(table.name);
  withAuthorizer(database, new Set(), () =>
    database.prepare(`INSERT INTO main.${name} (${columns}) SELECT ${columns} FROM source.${name}`).run(),
  );
}

function copySequences(database: DatabaseSync, tables: readonly CopiedTable[]): void {
  if (!database.prepare("SELECT 1 FROM source.sqlite_schema WHERE name = 'sqlite_sequence'").get()) return;
  const counted = database.prepare("SELECT 1 FROM source.sqlite_sequence WHERE name = ?");
  for (const { name } of tables) {
    if (!counted.get(name)) continue;
    database.prepare("DELETE FROM main.sqlite_sequence WHERE name = ?").run(name);
    database
      .prepare(
        "INSERT INTO main.sqlite_sequence (name, seq) SELECT name, seq FROM source.sqlite_sequence WHERE name = ?",
      )
      .run(name);
  }
}

function freeName(name: string, taken: ReadonlySet<string>): string {
  for (let suffix = 2; ; suffix += 1) {
    const candidate = `${name}_${suffix}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
}

function createParts(
  database: DatabaseSync,
  objects: readonly SchemaObject[],
  type: "index" | "trigger",
  protectedNames: ReadonlySet<string>,
): void {
  const taken = new Set(
    database
      .prepare("SELECT name FROM main.sqlite_schema")
      .all()
      .map((row) => String(row.name).toLowerCase()),
  );
  const sourceNames = objects.map((object) => object.name.toLowerCase());
  for (const object of objects) {
    if (object.type !== type) continue;
    const free = taken.has(object.name.toLowerCase())
      ? freeName(object.name, new Set([...taken, ...sourceNames]))
      : null;
    if (free !== null && !SCHEMA_NAME.test(object.sql)) throw new Error(`The ${type} name is already used.`);
    const sql = free === null ? object.sql : object.sql.replace(SCHEMA_NAME, (_all, start) => start + quoteName(free));
    runCheckedSchema(database, sql, protectedNames);
    taken.add((free ?? object.name).toLowerCase());
  }
}

function copyTables(request: AgentDatabaseCopyTables): AgentDatabaseRows {
  const { limits } = request;
  for (const path of [request.databasePath, ...(request.newTarget ? [] : [request.targetPath])])
    if (!existsSync(path)) throw new HostFailure("missing", `${basename(path)} does not exist.`);
  const database = new DatabaseSync(request.targetPath, {
    allowExtension: false,
    enableForeignKeyConstraints: false,
    enableDoubleQuotedStringLiterals: false,
    timeout: limits.busyTimeoutMs,
    defensive: false,
  });
  try {
    checkSchemaVersion(database, "main", "write");
    database.prepare("ATTACH ? AS source").run(request.databasePath);
    checkSchemaVersion(database, "source", "read");
    database.exec(
      `PRAGMA trusted_schema = OFF; PRAGMA ignore_check_constraints = ON; PRAGMA main.max_page_count = ${limits.maxPageCount}`,
    );
    return withTransaction(database, () => copyAttachedTables(database, request));
  } finally {
    database.close();
  }
}

function copyAttachedTables(database: DatabaseSync, request: AgentDatabaseCopyTables): AgentDatabaseRows {
  const objects = sourceObjects(database);
  const tables = sourceTables(database, objects);
  const views = objects.filter((object) => object.type === "view");
  const hasOwners = database.prepare("SELECT 1 FROM source.sqlite_schema WHERE name = ?").get(METADATA_TABLE);
  const recorded = new Map(
    (hasOwners ? database.prepare(`SELECT table_name, owner_agent_id FROM source.${METADATA_TABLE}`).all() : []).map(
      (row) => [String(row.table_name), String(row.owner_agent_id)],
    ),
  );
  const newOwners = new Map(request.owners);
  const existing = database.prepare("SELECT type, name FROM main.sqlite_schema").all();
  const taken = new Set(existing.map((row) => String(row.name).toLowerCase()));
  const existingTables = new Set(
    existing.filter((row) => row.type === "table").map((row) => String(row.name).toLowerCase()),
  );
  let room =
    (request.maxTables ?? Number.POSITIVE_INFINITY) -
    [...existingTables].filter((name) => !name.startsWith("sqlite_") && name !== METADATA_TABLE).length;

  const leftOut = new Map<string, AgentTableLeftOutReason>();
  const isTaken = (names: readonly string[]) => names.some((name) => taken.has(name.toLowerCase()));
  for (const table of tables) {
    const names = [table.name, ...table.internal];
    if (!newOwners.has(recorded.get(table.name) ?? "")) leftOut.set(table.name, "owner");
    else if (isTaken(names)) leftOut.set(table.name, "name-taken");
    else if (room <= 0) leftOut.set(table.name, "table-limit");
    else room -= names.length;
  }
  for (const view of views) if (isTaken([view.name])) leftOut.set(view.name, "name-taken");
  leaveOutBroken(objects, new Set(tables.map(({ name }) => name)), leftOut);

  const copied = tables.filter((table) => !leftOut.has(table.name));
  const leftOutTables = tables.filter((table) => leftOut.has(table.name));
  const leftOutNames = new Set(
    [...leftOut.keys(), ...leftOutTables.flatMap((table) => table.internal)].map((name) => name.toLowerCase()),
  );
  const parts = objects.filter((object) => !leftOutNames.has(object.table.toLowerCase()));
  for (const table of copied) {
    runCheckedSchema(database, table.sql, existingTables);
    copyRows(database, table);
  }
  copySequences(database, copied);
  createParts(database, parts, "index", existingTables);
  for (const view of parts) if (view.type === "view") runCheckedSchema(database, view.sql, existingTables);
  createParts(database, parts, "trigger", existingTables);

  database.exec(
    `CREATE TABLE IF NOT EXISTS main.${METADATA_TABLE} (table_name TEXT PRIMARY KEY, owner_agent_id TEXT NOT NULL, created_at TEXT NOT NULL)`,
  );
  const claim = database.prepare(`INSERT OR REPLACE INTO main.${METADATA_TABLE} VALUES (?, ?, ?)`);
  const createdAt = new Date().toISOString();
  for (const table of copied) {
    const owner = newOwners.get(recorded.get(table.name) ?? "") ?? "";
    for (const name of [table.name, ...table.internal]) claim.run(name, owner, createdAt);
  }
  return {
    columns: ["name", "reason"],
    rows: [...leftOut],
    truncated: false,
    changes: copied.length,
    lastInsertRowid: null,
  };
}

function databaseCall<A>(
  request: AgentDatabaseStatement | AgentDatabaseCopyTables,
  operation: () => A,
): Effect.Effect<A, HostFailure> {
  return Effect.try({
    try: operation,
    catch: (error) => {
      const failure = toFailure(error, request);
      return new HostFailure(failure.kind, failure.message, failure.sqliteCode);
    },
  });
}

function rollBackHotJournal(request: AgentDatabaseStatement): Effect.Effect<void, HostFailure> {
  return databaseCall(request, () => {
    openDatabase({ ...request, mode: "write" })
      .prepare("SELECT 1 FROM sqlite_master LIMIT 1")
      .get();
  });
}

function reopenWritable(request: AgentDatabaseStatement): Effect.Effect<void> {
  return Effect.sync(() => {
    closePath(request.databasePath);
    const folder = dirname(request.databasePath);
    for (const [path, ownerBits] of [
      [folder, 0o700],
      [request.databasePath, 0o600],
      [`${request.databasePath}-journal`, 0o600],
      [`${request.databasePath}-wal`, 0o600],
      [`${request.databasePath}-shm`, 0o600],
    ] as const) {
      try {
        accessSync(path, fileAccess.R_OK | fileAccess.W_OK);
      } catch {
        try {
          chmodSync(path, statSync(path).mode | ownerBits);
        } catch {}
      }
    }
  });
}

function primaryCode(failure: HostFailure): number | undefined {
  return failure.sqliteCode === undefined ? undefined : failure.sqliteCode & 0xff;
}

function lostFileAccess(failure: HostFailure): boolean {
  const code = primaryCode(failure);
  return code === SQLITE_CORRUPT || code === SQLITE_IOERR;
}

function safeToRunAgain(request: AgentDatabaseStatement, failure: HostFailure): boolean {
  return primaryCode(failure) === SQLITE_CORRUPT || request.mode === "read";
}

function reopenAfterLostFileAccess<A>(
  request: AgentDatabaseStatement,
  failure: HostFailure,
  run: Effect.Effect<A, HostFailure>,
): Effect.Effect<A, HostFailure> {
  return Effect.sync(() => closePath(request.databasePath)).pipe(
    Effect.andThen(safeToRunAgain(request, failure) ? run : Effect.fail(failure)),
  );
}

class AgentDatabaseHost extends Context.Service<
  AgentDatabaseHost,
  { execute(request: AgentDatabaseRequest): Effect.Effect<AgentDatabaseRows, HostFailure> }
>()("openbot/agent-data/AgentDatabaseHost") {
  static readonly layer = Layer.effect(
    AgentDatabaseHost,
    Effect.gen(function* () {
      yield* Effect.addFinalizer(() => Effect.sync(closeEverything));
      const execute = Effect.fn("AgentDatabaseHost.execute")(function* (request: AgentDatabaseRequest) {
        if (request.kind === "close") {
          yield* Effect.sync(() => closePath(request.databasePath));
          return { columns: [], rows: [], truncated: false, changes: 0, lastInsertRowid: null };
        }
        if (request.kind === "integrity-check")
          return yield* checkDatabase(request.databasePath, ["quick_check"], quickCheckProblems);
        if (request.kind === "index-check")
          return yield* checkDatabase(request.databasePath, ["index", "estimated_repair_ms"], damagedIndexes);
        if (request.kind === "copy-tables") return yield* databaseCall(request, () => copyTables(request));
        return yield* Effect.acquireUseRelease(
          Effect.sync(() => {
            provisioning = request.provision;
            protectedTables = new Set(request.protectedTables.map((table) => table.toLowerCase()));
          }),
          () => {
            const run = Effect.gen(function* () {
              const database = yield* databaseCall(request, () => openDatabase(request));
              const statement = yield* databaseCall(request, () => database.prepare(request.sql));
              return yield* databaseCall(request, () =>
                request.mode === "read"
                  ? readRows(statement, request.parameters, request.limits)
                  : runStatement(statement, request.parameters),
              );
            });
            return run.pipe(
              Effect.catchIf(lostFileAccess, (failure) => reopenAfterLostFileAccess(request, failure, run)),
              Effect.catchIf(
                (failure) => request.mode === "read" && failure.sqliteCode === SQLITE_READONLY_ROLLBACK,
                () => rollBackHotJournal(request).pipe(Effect.andThen(run)),
              ),
              Effect.catchIf(
                (failure) =>
                  request.mode === "write" &&
                  failure.sqliteCode !== undefined &&
                  (failure.sqliteCode & 0xff) === SQLITE_READONLY,
                () => reopenWritable(request).pipe(Effect.andThen(run)),
              ),
            );
          },
          () =>
            Effect.sync(() => {
              provisioning = false;
              protectedTables = new Set();
            }),
        );
      });
      return AgentDatabaseHost.of({ execute });
    }),
  );
}

const runtime = ManagedRuntime.make(AgentDatabaseHost.layer);

function handle(request: AgentDatabaseRequest): AgentDatabaseResponse {
  const result = runtime.runSync(Effect.result(AgentDatabaseHost.use((host) => host.execute(request))));
  return Result.isFailure(result)
    ? { id: request.id, ok: false, failure: result.failure.failure }
    : { id: request.id, ok: true, result: result.success };
}

interface ParentPort {
  on(event: "message", listener: (message: { data: unknown }) => void): void;
  postMessage(value: unknown): void;
  start(): void;
}

function isParentPort(value: unknown): value is ParentPort {
  return typeof value === "object" && value !== null && "postMessage" in value && "start" in value;
}

const parentPort: ParentPort | undefined = isParentPort(process.parentPort) ? process.parentPort : undefined;

function accept(value: unknown, respond: (response: AgentDatabaseResponse) => void): void {
  if (!isRequest(value)) return;
  respond(handle(value));
}

function isRequest(value: unknown): value is AgentDatabaseRequest {
  return typeof value === "object" && value !== null && "kind" in value && "id" in value;
}

function closeEverything(): void {
  for (const key of [...open.keys()]) closeKey(key);
}

const READY: AgentDatabaseHostReady = { kind: "ready" };

if (parentPort) {
  parentPort.on("message", (message) => accept(message.data, (response) => parentPort.postMessage(response)));
  parentPort.start();
  parentPort.postMessage(READY);
} else {
  const lines = createInterface({ input: process.stdin });
  lines.on("line", (line) => {
    if (line.trim().length === 0) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      return;
    }
    accept(parsed, (response) => process.stdout.write(`${JSON.stringify(response)}\n`));
  });
  lines.on("close", () => {
    Effect.runSync(runtime.disposeEffect);
    process.exit(0);
  });
  process.stdout.write(`${JSON.stringify(READY)}\n`);
}
