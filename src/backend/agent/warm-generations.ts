import type { AgentModelOption } from "@openbot/contracts/ipc";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { isScreenAssistantProvider } from "@openbot/contracts/team-protocol/screen-assistant-v1";
import { sourceText } from "@openbot/i18n/source";
import { Cause, Deferred, Effect, Fiber, Option } from "effect";
import type { AgentClient, AgentProvider } from "../agent-client";
import { getString } from "../protocol";
import type { ProfileClients } from "./profile-clients";
import {
  type GenerationObserver,
  generateTextWithoutTools,
  makeToollessDirectory,
  ProfileGenerationFailed,
  prepareScreenThread,
  removeToollessDirectory,
  startToolless,
  stopToolless,
  toollessTurn,
  type WarmThreadState,
} from "./profile-generation";

const WARM_IDLE_MS = 5 * 60_000;
const SCREEN_SETUP_JOIN_MS = 150;

interface ClientTarget {
  readonly provider: AgentProvider;
  readonly owner: AgentClient;
  readonly current: () => boolean;
}

function providerChanged() {
  return new ProfileGenerationFailed({ cause: new Error(sourceText("error.agent.profileEndpointsChanged")) });
}

export function profileBusy() {
  return new ProfileGenerationFailed({ cause: new Error(sourceText("error.agent.sideQuestionBusy")) });
}

export function isProfileBusy({ cause }: { readonly cause: unknown }): boolean {
  return cause instanceof Error && cause.message === sourceText("error.agent.sideQuestionBusy");
}

function preparedFor({ client, prepared }: WarmClient, model: AgentModelOption): boolean {
  return (
    prepared !== null &&
    prepared.settings.model === model.id &&
    prepared.settings.effort === model.defaultReasoningEffort &&
    (client.provider !== "codex" || prepared.settings.serviceTier === (model.fastServiceTier ?? null))
  );
}

interface WarmClient extends WarmThreadState {
  readonly owner: AgentClient;
  readonly client: AgentClient;
  readonly cwd: string;
  readonly onNotification: GenerationObserver;
  current?: () => boolean;
  busy: boolean;
  timer: ReturnType<typeof setTimeout> | null;
  readonly releasing: Set<Fiber.Fiber<void>>;
}

function warmClient(owner: AgentClient, client: AgentClient, cwd: string): WarmClient {
  const warm: WarmClient = {
    owner,
    client,
    cwd,
    busy: false,
    stale: false,
    prepared: null,
    timer: null,
    releasing: new Set(),
    release: (id) => releaseThread(warm, id),
    onNotification: ({ method, params }) => {
      if (method === "thread/closed" && warm.prepared?.id === getString(params, "threadId")) warm.prepared = null;
    },
  };
  if (client.provider === "codex") client.on("notification", warm.onNotification);
  return warm;
}

function releaseThread(entry: WarmClient, id: string) {
  const release = entry.client.releaseThread?.(id);
  if (!release) return Effect.void;
  const released = release.pipe(
    Effect.catch(() =>
      Effect.sync(() => {
        entry.stale = true;
      }),
    ),
  );
  if (entry.client.provider !== "claude") return released;
  return Effect.sync(() => {
    const fiber = Effect.runFork(released);
    entry.releasing.add(fiber);
    fiber.addObserver(() => entry.releasing.delete(fiber));
  });
}

export interface WarmGenerationsOptions {
  readonly ownerFor: (provider: AgentProvider) => AgentClient | null;
  readonly createClient: (provider: AgentProvider) => AgentClient;
  readonly profileClients: ProfileClients;
}

export class WarmGenerations {
  readonly #options: WarmGenerationsOptions;
  readonly #warm = new Map<AgentProvider, WarmClient>();
  readonly #opening = new Set<AgentProvider>();
  readonly #preparing = new Map<
    AgentProvider,
    { owner: AgentClient; ready: Deferred.Deferred<void>; timedOut: boolean }
  >();
  readonly #stopping = new Set<Fiber.Fiber<void>>();
  #revision = 0;

  constructor(options: WarmGenerationsOptions) {
    this.#options = options;
  }

  #target(provider: AgentProvider): ClientTarget | null {
    const owner = this.#options.ownerFor(provider);
    if (!owner || owner.provider !== provider) return null;
    const revision = this.#revision;
    return {
      provider,
      owner,
      current: () => this.#revision === revision && this.#options.ownerFor(provider) === owner,
    };
  }

  readonly generate = Effect.fn("WarmGenerations.generate")(function* (
    this: WarmGenerations,
    provider: AgentProvider,
    model: AgentModelOption,
    prompt: string,
    observe?: GenerationObserver,
    images: readonly string[] = [],
    outputSchema: DynamicRecord | null = null,
    mode: "text" | "screen" = "text",
  ) {
    const target = this.#target(provider);
    if (target && mode === "screen") {
      const preparing = this.#preparing.get(provider);
      if (preparing?.owner === target.owner && !preparing.timedOut) {
        const joined = yield* Deferred.await(preparing.ready).pipe(Effect.timeoutOption(SCREEN_SETUP_JOIN_MS));
        if (Option.isNone(joined)) preparing.timedOut = true;
        if (!target.current()) return yield* providerChanged();
      }
    }
    let warm = this.#warm.get(provider);
    if (warm && !warm.busy && (warm.stale || warm.owner !== target?.owner || !warm.client.running)) {
      yield* this.#drop(provider, warm);
      if (target && !target.current()) return yield* providerChanged();
      warm = this.#warm.get(provider);
    }
    if (this.#options.profileClients.busy()) return yield* profileBusy();
    if (!target || warm?.busy || this.#opening.has(provider) || (warm && warm.owner !== target.owner)) {
      const client = this.#options.createClient(provider);
      return yield* this.#options.profileClients.run(client, (cancelled) =>
        generateTextWithoutTools(
          client,
          model,
          prompt,
          () => cancelled() || target?.current() === false,
          observe,
          mode,
          images,
          outputSchema,
        ),
      );
    }
    return yield* this.#useWarm(target, warm, "generate", (entry, prepare) =>
      toollessTurn(
        entry.client,
        entry.cwd,
        model,
        prompt,
        prepare,
        observe,
        mode,
        images,
        outputSchema,
        undefined,
        entry,
      ).pipe(
        Effect.tap(({ threadId }) => entry.release(threadId)),
        Effect.map((turn) => turn.text),
      ),
    );
  });

  readonly prepareScreen = Effect.fn("WarmGenerations.prepareScreen")(function* (
    this: WarmGenerations,
    model: AgentModelOption,
    outputSchema: DynamicRecord | null,
  ) {
    const { provider } = model;
    if (!isScreenAssistantProvider(provider) || !this.#options.profileClients.hasSpare()) return;
    const target = this.#target(provider);
    if (!target) return;
    const { owner } = target;
    let warm = this.#warm.get(provider);
    if (warm?.busy) return;
    if (warm && (warm.stale || warm.owner !== owner || !warm.client.running)) {
      yield* this.#drop(provider, warm);
      if (!target.current() || this.#warm.has(provider) || !this.#options.profileClients.hasSpare()) return;
      warm = undefined;
    }
    if ((warm && preparedFor(warm, model)) || this.#opening.has(provider) || this.#preparing.has(provider)) return;
    const ready = Deferred.makeUnsafe<void>();
    this.#preparing.set(provider, { owner, ready, timedOut: false });
    yield* this.#useWarm(target, warm, "prepare", (entry, prepare) =>
      Effect.gen(function* () {
        yield* prepare;
        const outdated = entry.prepared;
        entry.prepared = null;
        if (outdated) yield* entry.release(outdated.id);
        entry.prepared = yield* prepareScreenThread(entry.client, entry.cwd, model, outputSchema);
      }),
    ).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          this.#preparing.delete(provider);
          Deferred.doneUnsafe(ready, Effect.void);
        }),
      ),
      Effect.ignore,
    );
  });

  #useWarm<A, E>(
    target: ClientTarget,
    warm: WarmClient | undefined,
    operation: "prepare" | "generate",
    use: (entry: WarmClient, prepare: Effect.Effect<void, ProfileGenerationFailed>) => Effect.Effect<A, E>,
  ) {
    const { provider, owner } = target;
    return Effect.uninterruptibleMask((restore) =>
      Effect.gen({ self: this }, function* () {
        let entry = warm;
        if (!entry) {
          this.#opening.add(provider);
          const cwd = yield* makeToollessDirectory().pipe(
            Effect.ensuring(Effect.sync(() => this.#opening.delete(provider))),
          );
          const { profileClients } = this.#options;
          const full = operation === "prepare" ? !profileClients.hasSpare() : profileClients.busy();
          if (full || !target.current()) {
            yield* removeToollessDirectory(cwd).pipe(Effect.ignore);
            return yield* full ? profileBusy() : providerChanged();
          }
          entry = warmClient(owner, this.#options.createClient(provider), cwd);
          this.#warm.set(provider, entry);
        }
        const current = entry;
        if (current.timer) clearTimeout(current.timer);
        current.timer = null;
        current.busy = true;
        current.current = target.current;
        const result = yield* restore(
          this.#options.profileClients.run(current.client, (cancelled) => {
            const start = warm
              ? Effect.void
              : Effect.suspend(() =>
                  cancelled() || !target.current() ? Effect.fail(providerChanged()) : startToolless(current.client),
                );
            return use(current, start);
          }),
        ).pipe(
          Effect.onError((cause) => {
            if (current.client.provider !== "claude") return this.#drop(provider, current);
            return Effect.sync(() => {
              if (Cause.hasInterruptsOnly(cause) && current.prepared && this.#reusable(provider, current, target))
                this.#arm(provider, current);
              else this.#dropInBackground(provider, current);
            });
          }),
          Effect.ensuring(
            Effect.sync(() => {
              current.busy = false;
              delete current.current;
            }),
          ),
        );
        if (!this.#reusable(provider, current, target)) {
          if (current.client.provider === "claude") this.#dropInBackground(provider, current);
          else yield* this.#drop(provider, current);
        } else this.#arm(provider, current);
        return result;
      }),
    );
  }

  readonly ownerStopped = Effect.fn("WarmGenerations.ownerStopped")(function* (
    this: WarmGenerations,
    owner: AgentClient,
  ) {
    for (const warm of this.#warm.values()) {
      if (warm.owner !== owner) continue;
      if (warm.busy) warm.stale = true;
      else yield* this.#drop(warm.client.provider, warm);
    }
  });

  readonly stopIdle = Effect.fn("WarmGenerations.stopIdle")(function* (this: WarmGenerations, provider: AgentProvider) {
    const warm = this.#warm.get(provider);
    if (warm?.busy) warm.stale = true;
    else if (warm) yield* this.#drop(provider, warm);
  });

  readonly dispose = Effect.fn("WarmGenerations.dispose")(function* (this: WarmGenerations) {
    this.#revision++;
    yield* Effect.forEach([...this.#warm], ([provider, warm]) => this.#drop(provider, warm), {
      concurrency: "unbounded",
      discard: true,
    });
    yield* Fiber.awaitAll([...this.#stopping]);
  });

  #reusable(provider: AgentProvider, warm: WarmClient, target: ClientTarget): boolean {
    return !warm.stale && target.current() && warm.client.running && this.#warm.get(provider) === warm;
  }

  #arm(provider: AgentProvider, warm: WarmClient): void {
    warm.timer = setTimeout(() => {
      warm.timer = null;
      if (this.#warm.get(provider) !== warm || warm.busy) return;
      this.#dropInBackground(provider, warm);
    }, WARM_IDLE_MS);
    warm.timer.unref?.();
  }

  #dropInBackground(provider: AgentProvider, warm: WarmClient): void {
    const fiber = Effect.runFork(this.#drop(provider, warm));
    this.#stopping.add(fiber);
    fiber.addObserver(() => this.#stopping.delete(fiber));
  }

  #drop(provider: AgentProvider, warm: WarmClient): Effect.Effect<void> {
    return Effect.suspend(() => {
      if (this.#warm.get(provider) === warm) this.#warm.delete(provider);
      if (warm.timer) clearTimeout(warm.timer);
      warm.timer = null;
      if (warm.client.provider === "codex") warm.client.off("notification", warm.onNotification);
      warm.prepared = null;
      return Fiber.awaitAll([...warm.releasing]).pipe(
        Effect.andThen(stopToolless(warm.client)),
        Effect.ignore,
        Effect.andThen(removeToollessDirectory(warm.cwd).pipe(Effect.ignore)),
      );
    });
  }
}
