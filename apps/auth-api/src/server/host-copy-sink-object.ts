import { DurableObject } from "cloudflare:workers";
import { type ActivityRow, copyActivity } from "./activity-truth";
import { HOST_COPY_WINDOW_MS } from "./host-copy-sink-shard";
import { hostD1WriteTruth, withHostD1Truth } from "./host-d1";
import type { HostTruthOutboxRow } from "./host-truth-object";
import { copyHostTruthGroups, type OutboxFlush } from "./host-truth-outbox";
import { d1FailureClass, observedD1, withD1FailureObserver } from "./observed-d1";
import type { WorkerBindings } from "./types";

const HOST_COPY_WINDOW_ROWS = 1_000;
const ISOLATION_FAILURES_LIMIT = 2;

interface Waiting<Row, Result> {
  readonly rows: readonly Row[];
  readonly done: (result: Result) => void;
}

interface BatchAttempt<Result> {
  readonly results: readonly Result[] | null;
  readonly stopIsolation: boolean;
}

function isDatabaseWideFailure(error: unknown): boolean {
  const failure = d1FailureClass(error);
  return failure === "overloaded" || failure === "network" || failure === "schema";
}

async function isolateWindow<Row, Result>(
  waiting: readonly Waiting<Row, Result>[],
  failed: NoInfer<Result>,
  succeeded: (result: Result) => boolean,
  run: (slice: readonly Waiting<Row, Result>[]) => Promise<BatchAttempt<Result>>,
): Promise<void> {
  let stopped = false;
  let isolatedFailures = 0;

  const failAll = (slice: readonly Waiting<Row, Result>[]) => {
    for (const copy of slice) copy.done(failed);
  };

  const attempt = async (slice: readonly Waiting<Row, Result>[]): Promise<void> => {
    if (stopped) {
      failAll(slice);
      return;
    }
    const tried = await run(slice);
    const results = tried.results;
    if (results?.every(succeeded)) {
      for (const [index, copy] of slice.entries()) copy.done(results[index] ?? failed);
      return;
    }
    if (tried.stopIsolation || slice.length <= 1) {
      if (tried.stopIsolation) stopped = true;
      else {
        isolatedFailures += 1;
        if (isolatedFailures >= ISOLATION_FAILURES_LIMIT) stopped = true;
      }
      for (const [index, copy] of slice.entries()) copy.done(tried.results?.[index] ?? failed);
      return;
    }
    const mid = Math.ceil(slice.length / 2);
    await attempt(slice.slice(0, mid));
    await attempt(slice.slice(mid));
  };

  await attempt(waiting);
}

interface CopyWindowWork<Row, Result> {
  readonly windowMs: () => number;
  readonly write: (waiting: readonly Waiting<Row, Result>[]) => Promise<void>;
  readonly keepAlive: (work: Promise<void>) => void;
}

class CopyWindow<Row, Result> {
  readonly #work: CopyWindowWork<Row, Result>;
  #waiting: Waiting<Row, Result>[] = [];
  #waitingRows = 0;
  #timer: ReturnType<typeof setTimeout> | null = null;

  constructor(work: CopyWindowWork<Row, Result>) {
    this.#work = work;
  }

  add(rows: readonly Row[]): Promise<Result> {
    const result = new Promise<Result>((done) => {
      this.#waiting.push({ rows, done });
    });
    this.#waitingRows += rows.length;
    if (this.#waitingRows >= HOST_COPY_WINDOW_ROWS) this.#flushNow();
    else this.#timer ??= setTimeout(() => this.#flushNow(), this.#work.windowMs());
    return result;
  }

  #flushNow(): void {
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
    const waiting = this.#waiting.splice(0);
    this.#waitingRows = 0;
    if (waiting.length === 0) return;
    this.#work.keepAlive(this.#work.write(waiting));
  }
}

export class HostCopySink extends DurableObject<WorkerBindings> {
  readonly #hosts = new CopyWindow<HostTruthOutboxRow, OutboxFlush>({
    windowMs: () => this.windowMs(),
    write: (waiting) => this.#writeHosts(waiting),
    keepAlive: (work) => this.ctx.waitUntil(work),
  });
  readonly #activity = new CopyWindow<ActivityRow, boolean>({
    windowMs: () => this.windowMs(),
    write: (waiting) => this.#writeActivity(waiting),
    keepAlive: (work) => this.ctx.waitUntil(work),
  });

  copy(rows: readonly HostTruthOutboxRow[]): Promise<OutboxFlush> {
    return this.#hosts.add(rows);
  }

  activity(rows: readonly ActivityRow[]): Promise<boolean> {
    return this.#activity.add(rows);
  }

  protected windowMs(): number {
    return HOST_COPY_WINDOW_MS;
  }

  async #writeHosts(waiting: readonly Waiting<HostTruthOutboxRow, OutboxFlush>[]): Promise<void> {
    await isolateWindow(
      waiting,
      { copied: false },
      (flush) => flush.copied,
      (slice) => this.#copyHosts(slice.map((copy) => copy.rows)),
    );
  }

  async #copyHosts(groups: readonly (readonly HostTruthOutboxRow[])[]): Promise<BatchAttempt<OutboxFlush>> {
    let stopIsolation = false;
    try {
      const results = await withD1FailureObserver(
        (error) => {
          if (isDatabaseWideFailure(error)) stopIsolation = true;
        },
        () =>
          withHostD1Truth(this.env, () =>
            copyHostTruthGroups(observedD1(this.env.DB), groups, Date.now(), this.#hostTruth()),
          ),
      );
      return { results, stopIsolation };
    } catch (error) {
      if (isDatabaseWideFailure(error)) stopIsolation = true;
      return { results: null, stopIsolation };
    }
  }

  #hostTruth(): D1Database | undefined {
    return hostD1WriteTruth(this.env) ?? undefined;
  }

  async #writeActivity(waiting: readonly Waiting<ActivityRow, boolean>[]): Promise<void> {
    await isolateWindow(
      waiting,
      false,
      (copied) => copied,
      (slice) => this.#copyActivity(slice),
    );
  }

  async #copyActivity(waiting: readonly Waiting<ActivityRow, boolean>[]): Promise<BatchAttempt<boolean>> {
    let stopIsolation = false;
    const copied = await withD1FailureObserver(
      (error) => {
        if (isDatabaseWideFailure(error)) stopIsolation = true;
      },
      () =>
        copyActivity(
          observedD1(this.env.DB),
          waiting.flatMap((copy) => copy.rows),
        ),
    );
    return { results: copied ? waiting.map(() => true) : null, stopIsolation };
  }
}
