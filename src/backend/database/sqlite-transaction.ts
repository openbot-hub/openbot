import type { DatabaseSync } from "node:sqlite";
import { sourceText } from "@openbot/i18n/source";
import { createOpenBotLogger } from "@openbot/logging";

const logger = createOpenBotLogger("sqlite-transaction");

const MAX_KEPT_COMMIT_DURATIONS = 10_000;
let commitDurations: number[] = [];
const commitObservers = new WeakMap<DatabaseSync, () => void>();
const transactionOwners = new WeakMap<DatabaseSync, TransactionOwner>();
const transactionScopes = new WeakMap<DatabaseSync, TransactionScope>();

interface TransactionOwner {
  running: boolean;
}

interface TransactionScope {
  readonly rollback: (() => void)[];
  readonly commit: (() => void)[];
}

export interface TransactionCallbacks {
  readonly onRollback?: () => void;
  readonly onCommit?: () => void;
}

export function registerTransactionCallbacks(db: DatabaseSync, callbacks: TransactionCallbacks): boolean {
  const scope = db.isTransaction ? transactionScopes.get(db) : undefined;
  if (!scope) return false;
  if (callbacks.onRollback) scope.rollback.push(callbacks.onRollback);
  if (callbacks.onCommit) scope.commit.push(callbacks.onCommit);
  return true;
}

export function observeCommits(db: DatabaseSync, observer: () => void): void {
  commitObservers.set(db, observer);
}

export function drainCommitDurations(): number[] {
  const drained = commitDurations;
  commitDurations = [];
  return drained;
}

function beginTransaction(db: DatabaseSync): void {
  db.exec("BEGIN IMMEDIATE");
}

function commitTransaction(db: DatabaseSync): void {
  const startedAt = performance.now();
  db.exec("COMMIT");
  if (commitDurations.length < MAX_KEPT_COMMIT_DURATIONS) commitDurations.push(performance.now() - startedAt);
  commitObservers.get(db)?.();
}

function transactionOwner(db: DatabaseSync): TransactionOwner {
  const known = transactionOwners.get(db);
  if (known) return known;
  const owner = { running: false };
  transactionOwners.set(db, owner);
  return owner;
}

export function rollbackAbandonedTransaction(db: DatabaseSync): void {
  if (!db.isTransaction || transactionOwner(db).running) return;
  db.exec("ROLLBACK");
  logger.warn("Rolled back a database transaction that an earlier failure left open");
}

export function withTransaction<T>(db: DatabaseSync, work: () => T): T {
  rollbackAbandonedTransaction(db);
  return db.isTransaction ? withSavepoint(db, work) : withOwnTransaction(db, work);
}

function withSavepoint<T>(db: DatabaseSync, work: () => T): T {
  const scope = transactionScopes.get(db);
  const rollbackMark = scope?.rollback.length ?? 0;
  const commitMark = scope?.commit.length ?? 0;
  db.exec("SAVEPOINT openbot_savepoint");
  try {
    const result = work();
    db.exec("RELEASE openbot_savepoint");
    return result;
  } catch (error) {
    try {
      rollback(db, true);
    } finally {
      if (scope) {
        scope.commit.splice(commitMark);
        for (const restore of scope.rollback.splice(rollbackMark).reverse()) restore();
      }
    }
    throw error;
  }
}

function withOwnTransaction<T>(db: DatabaseSync, work: () => T): T {
  const owner = transactionOwner(db);
  const scope: TransactionScope = { rollback: [], commit: [] };
  beginTransaction(db);
  owner.running = true;
  transactionScopes.set(db, scope);
  let result: T;
  try {
    result = work();
    commitTransaction(db);
  } catch (error) {
    transactionScopes.delete(db);
    owner.running = false;
    try {
      rollback(db, false);
    } finally {
      for (const restore of scope.rollback.reverse()) restore();
    }
    throw error;
  }
  transactionScopes.delete(db);
  owner.running = false;
  runCommitCallbacks(scope.commit);
  return result;
}

export async function withTransactionAsync<T>(db: DatabaseSync, work: () => Promise<T>): Promise<T> {
  rollbackAbandonedTransaction(db);
  if (db.isTransaction) {
    throw new Error("withTransactionAsync cannot start within a transaction.");
  }
  const owner = transactionOwner(db);
  const scope: TransactionScope = { rollback: [], commit: [] };
  beginTransaction(db);
  owner.running = true;
  transactionScopes.set(db, scope);
  let result: T;
  try {
    result = await work();
    commitTransaction(db);
  } catch (error) {
    transactionScopes.delete(db);
    owner.running = false;
    try {
      rollback(db, false);
    } finally {
      for (const restore of scope.rollback.reverse()) restore();
    }
    throw error;
  }
  transactionScopes.delete(db);
  owner.running = false;
  runCommitCallbacks(scope.commit);
  return result;
}

function runCommitCallbacks(callbacks: readonly (() => void)[]): void {
  const errors = callbacks.flatMap((callback): unknown[] => {
    try {
      callback();
      return [];
    } catch (reason) {
      return [reason];
    }
  });
  switch (errors.length) {
    case 0:
      return;
    case 1:
      throw errors[0];
    default:
      throw new AggregateError(errors, sourceText("error.agent.commitEffectsFailed"));
  }
}

function rollback(db: DatabaseSync, nested: boolean): void {
  if (!db.isTransaction) return;
  db.exec(nested ? "ROLLBACK TO openbot_savepoint; RELEASE openbot_savepoint" : "ROLLBACK");
}
