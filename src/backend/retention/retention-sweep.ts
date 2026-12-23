import { emptyRetentionCounts, type RetentionPolicy, type RetentionPreview } from "@openbot/contracts/ipc";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import { Clock, Duration, Effect, Schema, Semaphore } from "effect";
import type { DeletedEventCursor } from "../database/deleted-event-scrub";
import { storagePlacementPage } from "../database/storage-usage-queries";
import type { MailboxStore } from "../mailbox-store";
import type { OpenBotDatabase } from "../openbot-database";
import {
  type ExpiredWorkflowHistory,
  isExpired,
  type MessageCursor,
  type RetentionCutoffs,
  RetentionQueries,
  type RetentionThread,
  retentionCutoffs,
} from "./retention-queries";

const logger = createOpenBotLogger("retention");

const MESSAGE_BATCH = 100;
const RUN_BATCH = 100;
const REST_PER_WORK = 4;
const SHORTEST_REST = Duration.millis(5);
const SCRUB_LOOKBACK_MS = 2 * 24 * 60 * 60_000;
const NOTHING_EXPIRED: ExpiredWorkflowHistory = { runIds: new Set(), stepIds: new Set() };

export class RetentionFailed extends Schema.TaggedError<RetentionFailed>()("RetentionFailed", {
  cause: Schema.Defect(),
}) {}

type Port<A> = Effect.Effect<A, { readonly cause: unknown }>;

export interface RetentionPorts {
  agents: () => ReadonlyArray<{ id: string; threadId: string | null }>;
  waitsForUser: (agentId: string, threadId: string) => boolean;
  idleThreadsBefore: (before: string) => number;
  archiveIdleThreads: () => void;
  deleteThread: (agentId: string, taskId: string) => Port<void>;
  archiveMemory: (agentId: string, memoryId: string) => void;
  deleteMemory: (agentId: string, memoryId: string) => void;
  expireMessages: (input: {
    agentId: string;
    threadId: string;
    messageIds: readonly string[];
  }) => Port<"busy" | "deleted">;
  messagesExpired: (agentId: string, threadId: string) => void;
  expireChannelMessages: (channelId: string, before: string) => Port<number>;
  runsExpired: () => void;
  savedFiles: () => ReadonlySet<string>;
  filesDeleted: () => void;
}

export interface RetentionSweepOptions {
  database: OpenBotDatabase;
  mailbox: Pick<MailboxStore, "messageFileIds" | "listStoredFiles" | "deleteStoredFile">;
  policy: () => RetentionPolicy;
  ports: RetentionPorts;
  now?: () => number;
}

export class RetentionSweep {
  readonly #database: OpenBotDatabase;
  readonly #mailbox: RetentionSweepOptions["mailbox"];
  readonly #policy: () => RetentionPolicy;
  readonly #ports: RetentionPorts;
  readonly #queries: RetentionQueries;
  readonly #now: () => number;
  readonly #running = Semaphore.makeUnsafe(1);

  constructor(options: RetentionSweepOptions) {
    this.#database = options.database;
    this.#mailbox = options.mailbox;
    this.#policy = options.policy;
    this.#ports = options.ports;
    this.#queries = new RetentionQueries(options.database);
    this.#now = options.now ?? Date.now;
  }

  readonly preview = Effect.fn("RetentionSweep.preview")(function* (
    this: RetentionSweep,
    policy: RetentionPolicy,
  ): Effect.fn.Return<RetentionPreview, RetentionFailed> {
    const cutoffs = retentionCutoffs(policy, this.#now());
    const archive = emptyRetentionCounts();
    const remove = emptyRetentionCounts();
    const has = new Set(policy.kinds);
    if (has.has("threads")) {
      archive.threads = yield* this.#step(() => this.#ports.idleThreadsBefore(cutoffs.archive));
      remove.threads = yield* this.#step(() => this.#queries.expiredThreads(cutoffs).length);
    }
    if (has.has("memories")) {
      archive.memories = yield* this.#step(() => this.#queries.unusedMemories(cutoffs).length);
      remove.memories = yield* this.#step(() => this.#queries.expiredMemories(cutoffs).length);
    }
    if (has.has("main"))
      for (const { threadId } of this.#mainThreads())
        remove.main += yield* this.#step(() => this.#queries.countExpiredMessages(threadId, cutoffs.delete));
    if (has.has("channels"))
      for (const channelId of yield* this.#step(() => this.#queries.channelIds()))
        remove.channels += yield* this.#step(() =>
          this.#queries.countExpiredChannelMessages(channelId, cutoffs.delete),
        );
    if (has.has("runs")) {
      const history = yield* this.#step(() => this.#expiredWorkflows(cutoffs));
      remove.runs = yield* this.#step(
        () =>
          this.#queries.expiredRoutineRuns("agent", cutoffs.delete).length +
          this.#queries.expiredRoutineRuns("channel", cutoffs.delete).length +
          history.runIds.size +
          history.stepIds.size,
      );
    }
    const files = policy.files ? yield* this.#expiredFiles(policy, cutoffs) : new Set<string>();
    const stored = yield* this.#step(() => this.#storedFiles(files));
    return {
      archive,
      delete: remove,
      files: stored.length,
      fileBytes: stored.reduce((total, file) => total + file.size, 0),
    };
  }).bind(this);

  run(): Effect.Effect<void> {
    return this.#running.withPermit(
      this.#sweep().pipe(
        Effect.catch((failure) =>
          Effect.sync(() => logger.warn("Data retention cleanup stopped.", toLogValue(failure.cause))),
        ),
      ),
    );
  }

  readonly #sweep = Effect.fn("RetentionSweep.run")(function* (
    this: RetentionSweep,
  ): Effect.fn.Return<void, RetentionFailed> {
    const policy = this.#policy();
    if (!policy.enabled) return;
    const cutoffs = retentionCutoffs(policy, this.#now());
    const active = () => samePolicy(policy, this.#policy());
    const has = new Set(policy.kinds);
    const files = policy.files ? yield* this.#expiredFiles(policy, cutoffs) : new Set<string>();
    if (has.has("threads") && active()) {
      yield* this.#step(() => this.#ports.archiveIdleThreads());
      for (const thread of yield* this.#step(() => this.#queries.expiredThreads(cutoffs))) {
        if (!active()) return;
        yield* this.#attempt("side thread", this.#ports.deleteThread(thread.agentId, thread.taskId));
      }
    }
    if (has.has("memories")) {
      for (const { agentId, memoryId } of yield* this.#step(() => this.#queries.expiredMemories(cutoffs))) {
        if (!active()) return;
        yield* this.#attempt(
          "memory",
          storedPort(() => this.#ports.deleteMemory(agentId, memoryId)),
        );
      }
      for (const { agentId, memoryId } of yield* this.#step(() => this.#queries.unusedMemories(cutoffs))) {
        if (!active()) return;
        yield* this.#attempt(
          "memory",
          storedPort(() => this.#ports.archiveMemory(agentId, memoryId)),
        );
      }
    }
    const threads: RetentionThread[] = [];
    if (has.has("main")) threads.push(...this.#mainThreads());
    if (has.has("channels")) threads.push(...(yield* this.#step(() => this.#queries.channelThreads())));
    if (has.has("runs")) threads.push(...(yield* this.#step(() => this.#queries.runThreads())));
    for (const thread of threads) {
      if (!active()) return;
      yield* this.#attempt("messages", this.#expireThreadMessages(thread, cutoffs.delete, active));
    }
    if (has.has("channels"))
      for (const channelId of yield* this.#step(() => this.#queries.channelIds())) {
        let changed = false;
        while (active()) {
          const removed = yield* this.#attempt(
            "channel messages",
            this.#ports.expireChannelMessages(channelId, cutoffs.delete),
          );
          if (!removed) break;
          changed = true;
        }
        if (changed) yield* this.#scrub({ scope: "channel", ownerId: channelId });
      }
    if (has.has("runs") && active()) yield* this.#deleteRuns(cutoffs, active);
    const since = new Date(Date.now() - SCRUB_LOOKBACK_MS).toISOString();
    for (const threadId of yield* this.#step(() => this.#queries.threadsWithDeletionsSince(since)))
      yield* this.#scrub({ scope: "thread", ownerId: threadId });
    if (files.size > 0 && active()) yield* this.#deleteFiles(files);
  }).bind(this);

  #mainThreads(): RetentionThread[] {
    return this.#ports.agents().flatMap(({ id, threadId }) => (threadId ? [{ agentId: id, threadId }] : []));
  }

  readonly #expireThreadMessages = Effect.fn("RetentionSweep.threadMessages")(function* (
    this: RetentionSweep,
    { agentId, threadId }: RetentionThread,
    before: string,
    active: () => boolean,
  ): Effect.fn.Return<void, RetentionFailed> {
    if (this.#ports.waitsForUser(agentId, threadId)) return;
    let after: MessageCursor | null = null;
    let changed = false;
    while (active()) {
      const cursor: MessageCursor | null = after;
      const page: MessageCursor[] = yield* this.#step(() =>
        this.#queries.expiredMessages(threadId, before, cursor, MESSAGE_BATCH),
      );
      after = page.at(-1) ?? null;
      if (!after) break;
      const outcome = yield* this.#rested(
        this.#ports
          .expireMessages({ agentId, threadId, messageIds: page.map((message) => message.id) })
          .pipe(Effect.mapError(({ cause }) => new RetentionFailed({ cause }))),
      );
      if (outcome === "busy") break;
      changed = true;
    }
    if (changed) yield* this.#step(() => this.#ports.messagesExpired(agentId, threadId));
  }).bind(this);

  #expiredWorkflows(cutoffs: RetentionCutoffs) {
    return {
      runIds: new Set(this.#queries.expiredWorkflowRuns(cutoffs.delete)),
      stepIds: new Set(this.#queries.expiredStepTests(cutoffs.delete)),
    };
  }

  readonly #deleteRuns = Effect.fn("RetentionSweep.runs")(function* (
    this: RetentionSweep,
    cutoffs: RetentionCutoffs,
    active: () => boolean,
  ): Effect.fn.Return<void, RetentionFailed> {
    let changed = false;
    for (const owner of ["agent", "channel"] as const) {
      const byRoutine = new Map<string, string[]>();
      for (const { routineId, runId } of yield* this.#step(() =>
        this.#queries.expiredRoutineRuns(owner, cutoffs.delete),
      ))
        byRoutine.set(routineId, [...(byRoutine.get(routineId) ?? []), runId]);
      for (const [routineId, runIds] of byRoutine)
        for (const batch of batches(runIds)) {
          if (!active()) return;
          yield* this.#step(() => this.#queries.deleteRoutineRuns(owner, routineId, batch));
          changed = true;
        }
    }
    const { runIds, stepIds } = yield* this.#step(() => this.#expiredWorkflows(cutoffs));
    for (const batch of batches([...runIds])) {
      if (!active()) return;
      yield* this.#step(() => this.#queries.deleteWorkflowHistory(batch, []));
      changed = true;
    }
    for (const batch of batches([...stepIds])) {
      if (!active()) return;
      yield* this.#step(() => this.#queries.deleteWorkflowHistory([], batch));
      changed = true;
    }
    if (changed) this.#ports.runsExpired();
  }).bind(this);

  readonly #expiredFiles = Effect.fn("RetentionSweep.files")(function* (
    this: RetentionSweep,
    policy: RetentionPolicy,
    cutoffs: RetentionCutoffs,
  ): Effect.fn.Return<Set<string>, RetentionFailed> {
    const has = new Set(policy.kinds);
    const wholeThreads = new Set(
      has.has("threads") ? (yield* this.#step(() => this.#queries.expiredThreads(cutoffs))).map((t) => t.threadId) : [],
    );
    const agedThreads = new Set(
      [
        ...(has.has("main") ? this.#mainThreads() : []),
        ...(has.has("channels") ? yield* this.#step(() => this.#queries.channelThreads()) : []),
        ...(has.has("runs") ? yield* this.#step(() => this.#queries.runThreads()) : []),
      ].map((thread) => thread.threadId),
    );
    const pinned = yield* this.#step(() => this.#queries.pinnedMessages());
    const history = has.has("runs") ? yield* this.#step(() => this.#expiredWorkflows(cutoffs)) : NOTHING_EXPIRED;
    const recordings = new Set<string>();
    for (const threadId of wholeThreads)
      for (const id of yield* this.#step(() => this.#queries.voiceRecordings(threadId, cutoffs.delete)))
        recordings.add(id);
    for (const threadId of agedThreads)
      for (const id of yield* this.#step(() => this.#queries.voiceRecordings(threadId, cutoffs.delete)))
        recordings.add(id);
    const { expired, used } = yield* this.#fileUse({
      message: (threadId, messageId, createdAt) =>
        wholeThreads.has(threadId) ||
        (agedThreads.has(threadId) && createdAt < cutoffs.delete && !pinned.has(`${threadId}:${messageId}`)),
      channelMessage: (createdAt) => has.has("channels") && createdAt < cutoffs.delete,
      history,
    });
    for (const id of recordings) expired.add(id);
    return yield* this.#unusedFiles(expired, used, history);
  }).bind(this);

  readonly #fileUse = Effect.fn("RetentionSweep.fileUse")(function* (
    this: RetentionSweep,
    expires: {
      message: (threadId: string, messageId: string, createdAt: string) => boolean;
      channelMessage: (createdAt: string) => boolean;
      history: ExpiredWorkflowHistory;
    },
  ): Effect.fn.Return<{ expired: Set<string>; used: Set<string> }, RetentionFailed> {
    const expired = new Set<string>();
    const used = new Set<string>();
    let afterId: string | null = "";
    while (afterId !== null) {
      const cursor: string = afterId;
      const page: ReturnType<typeof storagePlacementPage> = yield* this.#step(() =>
        storagePlacementPage(this.#database.connection, cursor),
      );
      for (const { attachmentId, threadId, messageId, createdAt } of page.placements)
        (expires.message(threadId, messageId, createdAt) ? expired : used).add(attachmentId);
      afterId = page.nextId;
    }
    let afterRow: number | null = 0;
    while (afterRow !== null) {
      const cursor: number = afterRow;
      const page: ReturnType<RetentionQueries["channelFilePage"]> = yield* this.#step(() =>
        this.#queries.channelFilePage(cursor),
      );
      for (const file of page.files)
        (!file.open && expires.channelMessage(file.createdAt) ? expired : used).add(file.fileId);
      afterRow = page.next;
    }
    for (const { fileId, runId, stepId } of yield* this.#step(() => this.#queries.workflowFiles()))
      (isExpired(expires.history, runId, stepId) ? expired : used).add(fileId);
    return { expired, used };
  }).bind(this);

  #unusedFiles(
    candidates: ReadonlySet<string>,
    used: ReadonlySet<string>,
    history: ExpiredWorkflowHistory,
  ): Effect.Effect<Set<string>, RetentionFailed> {
    return this.#step(() => {
      const saved = this.#ports.savedFiles();
      const unused = new Set([...candidates].filter((id) => !used.has(id) && !saved.has(id)));
      for (const id of this.#queries.mentionedInWorkflows(unused, history)) unused.delete(id);
      return unused;
    });
  }

  readonly #deleteFiles = Effect.fn("RetentionSweep.deleteFiles")(function* (
    this: RetentionSweep,
    candidates: ReadonlySet<string>,
  ): Effect.fn.Return<void, RetentionFailed> {
    const { used } = yield* this.#fileUse({
      message: () => false,
      channelMessage: () => false,
      history: NOTHING_EXPIRED,
    });
    const unused = yield* this.#unusedFiles(candidates, used, NOTHING_EXPIRED);
    const inMessages = this.#mailbox.messageFileIds();
    let changed = false;
    for (const { id } of this.#storedFiles(unused)) {
      if (inMessages.has(id)) continue;
      yield* this.#attempt("file", this.#mailbox.deleteStoredFile(id));
      changed = true;
    }
    if (changed) this.#ports.filesDeleted();
  }).bind(this);

  #storedFiles(ids: ReadonlySet<string>) {
    const files = new Map(this.#mailbox.listStoredFiles(ids).map(({ attachment }) => [attachment.id, attachment]));
    return [...files.values()];
  }

  readonly #scrub = Effect.fn("RetentionSweep.scrub")(function* (
    this: RetentionSweep,
    start: DeletedEventCursor,
  ): Effect.fn.Return<void, RetentionFailed> {
    let cursor: DeletedEventCursor | null = start;
    while (cursor) {
      const current: DeletedEventCursor = cursor;
      cursor = yield* this.#step(() => this.#database.scrubDeletedEvents(current));
    }
  }).bind(this);

  #attempt<A>(what: string, operation: Port<A>): Effect.Effect<A | undefined> {
    return this.#rested(
      operation.pipe(
        Effect.catch(({ cause }) =>
          Effect.sync((): undefined => {
            logger.warn(`Data retention kept one ${what}.`, toLogValue(cause));
          }),
        ),
      ),
    );
  }

  #step<A>(operation: () => A): Effect.Effect<A, RetentionFailed> {
    return this.#rested(Effect.try({ try: operation, catch: (cause) => new RetentionFailed({ cause }) }));
  }

  #rested<A, E>(operation: Effect.Effect<A, E>): Effect.Effect<A, E> {
    return Effect.gen(function* () {
      const started = yield* Clock.monotonicTimeNanos;
      const result = yield* operation;
      const worked = Duration.nanos((yield* Clock.monotonicTimeNanos) - started);
      yield* Effect.sleep(Duration.max(SHORTEST_REST, Duration.times(worked, REST_PER_WORK)));
      return result;
    });
  }
}

function storedPort(operation: () => void): Port<void> {
  return Effect.try({ try: operation, catch: (cause) => new RetentionFailed({ cause }) });
}

function batches(ids: readonly string[]): string[][] {
  const result: string[][] = [];
  for (let index = 0; index < ids.length; index += RUN_BATCH) result.push(ids.slice(index, index + RUN_BATCH));
  return result;
}

function samePolicy(left: RetentionPolicy, right: RetentionPolicy): boolean {
  return (
    right.enabled &&
    left.files === right.files &&
    left.archiveDays === right.archiveDays &&
    left.deleteDays === right.deleteDays &&
    left.kinds.join() === right.kinds.join()
  );
}
