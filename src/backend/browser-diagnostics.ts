import type { BrowserActionHistoryEntry, BrowserDiagnosticEntry } from "@openbot/contracts/ipc";
import { redactText } from "@openbot/logging";
import { splitsSurrogatePair } from "./model-text-limit";

const DIAGNOSTIC_LIMIT = 100;
const ACTION_LIMIT = 100;
const SNAPSHOT_DIAGNOSTICS = 20;
const SNAPSHOT_CONSOLE_INFO_LIMIT = 5;
const SNAPSHOT_ACTIONS = 10;
const STATUS_ERRORS = 5;
const MAX_ENTRY_TEXT = 500;
const MAX_URL_TEXT = 240;
const MIN_DEDUPE_REPEATS = 3;

export class BrowserDiagnostics {
  readonly #diagnostics: BrowserDiagnosticEntry[] = [];
  readonly #actions: BrowserActionHistoryEntry[] = [];
  #addedDiagnostics = 0;
  #addedActions = 0;
  #deliveredDiagnostics = 0;
  #deliveredActions = 0;
  #statusDiagnostics = 0;
  #clears = 0;

  add(entry: Omit<BrowserDiagnosticEntry, "timestamp">): void {
    pushRing(
      this.#diagnostics,
      {
        ...entry,
        message: boundedText(entry.message),
        ...(entry.url === undefined ? {} : { url: boundedText(entry.url, MAX_URL_TEXT) }),
        timestamp: new Date().toISOString(),
      },
      DIAGNOSTIC_LIMIT,
    );
    this.#addedDiagnostics += 1;
  }

  action(entry: Omit<BrowserActionHistoryEntry, "timestamp">): void {
    pushRing(
      this.#actions,
      {
        ...entry,
        ...(entry.target === undefined ? {} : { target: boundedText(entry.target) }),
        ...(entry.detail === undefined ? {} : { detail: boundedText(entry.detail) }),
        timestamp: new Date().toISOString(),
      },
      ACTION_LIMIT,
    );
    this.#addedActions += 1;
  }

  snapshot(): {
    diagnostics: BrowserDiagnosticEntry[];
    actions: BrowserActionHistoryEntry[];
    cursor: BrowserHistoryCursor;
  } {
    return {
      diagnostics: boundSnapshotDiagnostics(
        deduplicateDiagnostics(
          newest(this.#diagnostics, this.#addedDiagnostics - this.#deliveredDiagnostics).filter(
            (entry) =>
              (entry.kind !== "network" || entry.level !== "info") &&
              !(entry.kind === "console" && entry.level === "debug"),
          ),
        ),
      ),
      actions: deduplicateActions(
        newest(this.#actions, this.#addedActions - this.#deliveredActions).filter(
          (entry) => entry.outcome !== "success" || entry.detail,
        ),
      ).slice(-SNAPSHOT_ACTIONS),
      cursor: { diagnostics: this.#addedDiagnostics, actions: this.#addedActions },
    };
  }

  takeStatusErrors(): BrowserDiagnosticEntry[] {
    const undelivered = this.#addedDiagnostics - Math.max(this.#deliveredDiagnostics, this.#statusDiagnostics);
    this.#statusDiagnostics = this.#addedDiagnostics;
    return deduplicateDiagnostics(
      newest(this.#diagnostics, undelivered).filter((entry) => entry.level === "error"),
    ).slice(-STATUS_ERRORS);
  }

  delivered(cursor: BrowserHistoryCursor): void {
    this.#deliveredDiagnostics = Math.max(this.#deliveredDiagnostics, cursor.diagnostics);
    this.#deliveredActions = Math.max(this.#deliveredActions, cursor.actions);
  }

  clearDiagnostics(): void {
    this.#diagnostics.length = 0;
    this.#clears += 1;
  }

  get clears(): number {
    return this.#clears;
  }

  get errorCount(): number {
    return this.#diagnostics.filter((entry) => entry.level === "error").length;
  }
}

export interface BrowserHistoryCursor {
  readonly diagnostics: number;
  readonly actions: number;
}

function newest<T>(entries: T[], undelivered: number): T[] {
  return undelivered > 0 ? entries.slice(-undelivered) : [];
}

function boundedText(value: string, limit = MAX_ENTRY_TEXT): string {
  const redacted = redactText(value);
  if (redacted.length <= limit) return redacted;
  const end = splitsSurrogatePair(redacted, limit) ? limit - 1 : limit;
  return `${redacted.slice(0, end)}…`;
}

function pushRing<T>(entries: T[], entry: T, limit: number): void {
  entries.push(entry);
  if (entries.length > limit) entries.splice(0, entries.length - limit);
}

function diagnosticKey(entry: BrowserDiagnosticEntry): string {
  return `${entry.kind}\0${entry.level}\0${entry.url ?? ""}\0${entry.message}`;
}

function deduplicateDiagnostics(entries: readonly BrowserDiagnosticEntry[]): BrowserDiagnosticEntry[] {
  if (entries.length < MIN_DEDUPE_REPEATS) return [...entries];
  const counts = new Map<string, number>();
  const lastIndex = new Map<string, number>();
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry) continue;
    const key = diagnosticKey(entry);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    lastIndex.set(key, index);
  }
  const result: BrowserDiagnosticEntry[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry) continue;
    const key = diagnosticKey(entry);
    const count = counts.get(key) ?? 1;
    if (count < MIN_DEDUPE_REPEATS) {
      result.push(entry);
      continue;
    }
    if (lastIndex.get(key) === index) {
      result.push({ ...entry, message: `${entry.message} (x${count})` });
    }
  }
  return result;
}

function actionKey(entry: BrowserActionHistoryEntry): string {
  return `${entry.action}\0${entry.outcome}\0${entry.target ?? ""}\0${entry.detail ?? ""}`;
}

function deduplicateActions(entries: readonly BrowserActionHistoryEntry[]): BrowserActionHistoryEntry[] {
  if (entries.length < MIN_DEDUPE_REPEATS) return [...entries];
  const counts = new Map<string, number>();
  const lastIndex = new Map<string, number>();
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry) continue;
    const key = actionKey(entry);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    lastIndex.set(key, index);
  }
  const result: BrowserActionHistoryEntry[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry) continue;
    const key = actionKey(entry);
    const count = counts.get(key) ?? 1;
    if (count < MIN_DEDUPE_REPEATS) {
      result.push(entry);
      continue;
    }
    if (lastIndex.get(key) === index) {
      const detail = entry.detail ? `${entry.detail} (x${count})` : `(x${count})`;
      result.push({ ...entry, detail });
    }
  }
  return result;
}

function boundSnapshotDiagnostics(entries: readonly BrowserDiagnosticEntry[]): BrowserDiagnosticEntry[] {
  const priorityIndices: number[] = [];
  const infoIndices: number[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    if (!entry) continue;
    if (entry.kind === "console" && entry.level === "info") infoIndices.push(index);
    else priorityIndices.push(index);
  }
  const keptPriority = priorityIndices.slice(-SNAPSHOT_DIAGNOSTICS);
  const infoSlots = Math.min(SNAPSHOT_CONSOLE_INFO_LIMIT, SNAPSHOT_DIAGNOSTICS - keptPriority.length);
  const keptInfo = infoSlots > 0 ? infoIndices.slice(-infoSlots) : [];
  const kept = new Set<number>([...keptPriority, ...keptInfo]);
  return entries.filter((_entry, index) => kept.has(index));
}
