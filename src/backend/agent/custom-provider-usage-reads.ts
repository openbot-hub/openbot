import type {
  CustomProviderHarness,
  CustomProviderUsage,
  CustomProviderUsageAmounts,
  CustomProviderUsageTest,
} from "@openbot/contracts/ipc";
import { CUSTOM_PROVIDER_USAGE_AMOUNTS } from "@openbot/contracts/ipc";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import {
  type CustomProviderUsageFailed,
  type CustomProviderUsageSource,
  customProviderUsageFailedCause,
  readCustomProviderUsage,
} from "../custom-provider-usage";
import { UsageReadGate } from "./usage-read-gate";

const CONCURRENT_READS = 4;
const NO_AMOUNTS: CustomProviderUsageAmounts = { remaining: null, used: null, total: null };

const logger = createOpenBotLogger("custom-provider-usage");

type ReadState = {
  amounts: CustomProviderUsageAmounts | null;
  failure: Pick<CustomProviderUsage, "readFailedCause"> | null;
};

interface SourceReads extends ReadState {
  readonly request: string;
  readonly gate: UsageReadGate;
}

export class CustomProviderUsageReads {
  readonly #sources: () => readonly CustomProviderUsageSource[];
  readonly #off: (harness: CustomProviderHarness) => boolean;
  readonly #changed: () => void;
  readonly #reads = new Map<string, SourceReads>();
  #sent = "[]";

  constructor(options: {
    sources: () => readonly CustomProviderUsageSource[];
    off: (harness: CustomProviderHarness) => boolean;
    changed: () => void;
  }) {
    this.#sources = options.sources;
    this.#off = options.off;
    this.#changed = options.changed;
  }

  current(): CustomProviderUsage[] {
    return this.#active().flatMap(({ id, name, unit, reads }) => {
      if (reads.amounts) return [{ id, name, unit, ...reads.amounts }];
      return reads.failure ? [{ id, name, unit, ...NO_AMOUNTS, readFailed: true as const, ...reads.failure }] : [];
    });
  }

  readonly readDue = Effect.fn("CustomProviderUsageReads.readDue")(function* (this: CustomProviderUsageReads) {
    const active = this.#active();
    this.#sendChange();
    yield* Effect.forEach(active, (source) => this.#read(source, false), {
      concurrency: CONCURRENT_READS,
      discard: true,
    });
  }).bind(this);

  readonly refresh = Effect.fn("CustomProviderUsageReads.refresh")(function* (
    this: CustomProviderUsageReads,
    id: string,
  ) {
    const source = this.#active().find((candidate) => candidate.id === id);
    if (!source) return { failed: false };
    if (source.reads.failure?.readFailedCause !== "rateLimited") source.reads.gate.endFailureWait();
    yield* this.#read(source, true);
    return { failed: source.reads.failure !== null };
  }).bind(this);

  #active() {
    const sources = this.#sources();
    for (const id of this.#reads.keys()) if (!sources.some((source) => source.id === id)) this.#reads.delete(id);
    return sources
      .filter((source) => !this.#off(source.harness))
      .map((source) => ({ ...source, source, reads: this.#readsOf(source) }));
  }

  #readsOf({ id, url, headers, paths, divideBy }: CustomProviderUsageSource): SourceReads {
    const request = JSON.stringify([url, headers, paths, divideBy]);
    const kept = this.#reads.get(id);
    if (kept?.request === request) return kept;
    const reads: SourceReads = { request, gate: new UsageReadGate(), amounts: null, failure: null };
    this.#reads.set(id, reads);
    return reads;
  }

  #read({ source, reads }: { source: CustomProviderUsageSource; reads: SourceReads }, asked: boolean) {
    return reads.gate
      .run({
        asked,
        kept: () => undefined,
        read: readCustomProviderUsage(source).pipe(Effect.map((answer) => keepAnswer(reads, answer))),
      })
      .pipe(
        Effect.catch((error) => Effect.sync(() => keepFailure(reads, error))),
        Effect.andThen(Effect.sync(() => this.#sendChange())),
      );
  }

  #sendChange(): void {
    const readings = JSON.stringify(this.current());
    if (readings === this.#sent) return;
    this.#sent = readings;
    this.#changed();
  }
}

function keepAnswer(reads: SourceReads, { amounts }: CustomProviderUsageTest): void {
  const found = CUSTOM_PROVIDER_USAGE_AMOUNTS.some((amount) => amounts[amount] !== null);
  reads.amounts = found ? amounts : null;
  reads.failure = found ? null : {};
  if (found) reads.gate.recordReading();
  else logger.warn("A custom provider usage answer has no number at the saved field paths.");
}

function keepFailure(reads: SourceReads, error: CustomProviderUsageFailed): void {
  const readFailedCause = customProviderUsageFailedCause(error);
  if (readFailedCause === "refused") reads.amounts = null;
  reads.failure = readFailedCause ? { readFailedCause } : {};
  logger.warn("Could not read custom provider usage.", { reason: error.reason });
}
