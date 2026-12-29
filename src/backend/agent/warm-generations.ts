import { type AgentModelOption, DEFAULT_PROVIDER_ACCOUNT_ID } from "@openbot/contracts/ipc";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { Effect, Fiber } from "effect";
import type { AgentClient, AgentProvider } from "../agent-client";
import type { ProfileClients } from "./profile-clients";
import {
  type GenerationHooks,
  type GenerationObserver,
  generateTextWithoutTools,
  makeToollessDirectory,
  ProfileGenerationFailed,
  removeToollessDirectory,
  startToolless,
  stopToolless,
  type ToollessMode,
  toollessConfig,
  toollessTurn,
} from "./profile-generation";

const WARM_IDLE_MS = 5 * 60_000;

interface WarmClient {
  readonly key: string;
  readonly provider: AgentProvider;
  readonly owner: AgentClient;
  readonly client: AgentClient;
  readonly cwd: string;
  readonly configs: Partial<Record<ToollessMode, DynamicRecord>>;
  busy: boolean;
  stale: boolean;
  timer: ReturnType<typeof setTimeout> | null;
}

export interface WarmGenerationsOptions {
  readonly ownerFor: (provider: AgentProvider) => AgentClient | null;
  readonly createClient: (provider: AgentProvider, accountId?: string) => AgentClient;
  readonly profileClients: ProfileClients;
}

export interface WarmGenerateOptions {
  readonly accountId?: string | undefined;
  readonly cancelled?: (() => boolean) | undefined;
  readonly hooks?: GenerationHooks | undefined;
  readonly images?: readonly string[] | undefined;
  readonly mode?: ToollessMode | undefined;
  readonly outputSchema?: DynamicRecord | null | undefined;
  readonly promptCache?: boolean | undefined;
}

function warmKey(provider: AgentProvider, accountId?: string): string {
  return `${provider}\0${accountId ?? ""}`;
}

function guardHooks(hooks: GenerationHooks | undefined, cancelled: () => boolean): GenerationHooks | undefined {
  if (!hooks || typeof hooks === "function") return hooks;
  return {
    beforeStart: () => !cancelled() && hooks.beforeStart(),
    observe: hooks.observe,
  };
}

export class WarmGenerations {
  readonly #options: WarmGenerationsOptions;
  readonly #warm = new Map<string, WarmClient>();
  readonly #stopping = new Set<Fiber.Fiber<void>>();

  constructor(options: WarmGenerationsOptions) {
    this.#options = options;
  }

  readonly generate = Effect.fn("WarmGenerations.generate")(function* (
    this: WarmGenerations,
    provider: AgentProvider,
    model: AgentModelOption,
    prompt: string,
    observe?: GenerationObserver,
    images: readonly string[] = [],
    outputSchema: DynamicRecord | null = null,
  ) {
    return yield* this.generateWith(provider, model, prompt, {
      ...(observe ? { hooks: observe } : {}),
      images,
      outputSchema,
    });
  });

  readonly generateWith = Effect.fn("WarmGenerations.generateWith")(function* (
    this: WarmGenerations,
    provider: AgentProvider,
    model: AgentModelOption,
    prompt: string,
    options: WarmGenerateOptions = {},
  ) {
    const {
      accountId,
      cancelled: externalCancelled,
      hooks,
      images = [],
      mode = "text",
      outputSchema = null,
      promptCache,
    } = options;
    const isCancelled = (slotCancelled: () => boolean) => slotCancelled() || externalCancelled?.() === true;
    const key = warmKey(provider, accountId);
    const owner = this.#options.ownerFor(provider);
    let warm = this.#warm.get(key);
    if (warm && !warm.busy && (warm.stale || warm.owner !== owner || !warm.client.running)) {
      yield* this.#drop(key, warm);
      warm = undefined;
    }
    if (!owner || warm?.busy || warm?.stale) {
      const client = yield* Effect.try({
        try: () => this.#options.createClient(provider, accountId),
        catch: (cause) => new ProfileGenerationFailed({ cause }),
      });
      return yield* this.#options.profileClients.run(client, (cancelled) => {
        const checkCancelled = () => isCancelled(cancelled);
        return generateTextWithoutTools(
          client,
          model,
          prompt,
          checkCancelled,
          guardHooks(hooks, checkCancelled),
          mode,
          images,
          outputSchema,
          null,
          promptCache,
        );
      });
    }
    const started = warm !== undefined;
    return yield* Effect.uninterruptibleMask((restore) =>
      Effect.gen({ self: this }, function* () {
        let entry = warm;
        if (!entry) {
          const client = yield* Effect.try({
            try: () => this.#options.createClient(provider, accountId),
            catch: (cause) => new ProfileGenerationFailed({ cause }),
          });
          const cwd = yield* makeToollessDirectory();
          entry = { key, provider, owner, client, cwd, configs: {}, busy: false, stale: false, timer: null };
          this.#warm.set(key, entry);
        }
        const current = entry;
        if (current.timer) clearTimeout(current.timer);
        current.timer = null;
        current.busy = true;
        return yield* Effect.gen({ self: this }, function* () {
          const turn = yield* restore(
            this.#turn(
              key,
              current,
              model,
              prompt,
              started,
              isCancelled,
              hooks,
              mode,
              images,
              outputSchema,
              promptCache,
            ),
          );
          if (current.client.releaseThread) yield* current.client.releaseThread(turn.threadId).pipe(Effect.ignore);
          if (current.stale || !current.client.running || this.#warm.get(key) !== current)
            yield* this.#drop(key, current);
          else this.#arm(key, current);
          return turn.text;
        }).pipe(Effect.ensuring(Effect.sync(() => (current.busy = false))));
      }),
    );
  });

  #turn(
    key: string,
    entry: WarmClient,
    model: AgentModelOption,
    prompt: string,
    started: boolean,
    isCancelled: (slotCancelled: () => boolean) => boolean,
    hooks: GenerationHooks | undefined,
    mode: ToollessMode,
    images: readonly string[],
    outputSchema: DynamicRecord | null,
    promptCache: boolean | undefined,
  ) {
    return this.#options.profileClients
      .run(entry.client, (cancelled) =>
        Effect.gen(function* () {
          const checkCancelled = () => isCancelled(cancelled);
          const prepare = Effect.suspend(() => {
            if (checkCancelled())
              return Effect.fail(
                new ProfileGenerationFailed({
                  cause: new Error(sourceText("error.agent.profileEndpointsChanged")),
                }),
              );
            return started ? Effect.void : startToolless(entry.client);
          });
          yield* prepare;
          let config = entry.configs[mode];
          if (!config) {
            config = yield* toollessConfig(entry.client, mode);
            entry.configs[mode] = config;
          }
          return yield* toollessTurn(
            entry.client,
            entry.cwd,
            model,
            prompt,
            Effect.void,
            guardHooks(hooks, checkCancelled),
            mode,
            images,
            outputSchema,
            undefined,
            null,
            promptCache,
            config,
          );
        }),
      )
      .pipe(Effect.onError(() => this.#drop(key, entry)));
  }

  readonly ownerStopped = Effect.fn("WarmGenerations.ownerStopped")(function* (
    this: WarmGenerations,
    owner: AgentClient,
  ) {
    for (const [key, warm] of this.#warm) {
      if (warm.owner !== owner) continue;
      if (warm.busy) warm.stale = true;
      else yield* this.#drop(key, warm);
    }
  });

  readonly stopAccount = Effect.fn("WarmGenerations.stopAccount")(function* (
    this: WarmGenerations,
    provider: AgentProvider,
    accountId?: string,
  ) {
    const isDefault = accountId === undefined || accountId === DEFAULT_PROVIDER_ACCOUNT_ID;
    for (const [key, warm] of this.#warm) {
      if (warm.provider !== provider) continue;
      const matches = isDefault
        ? key === warmKey(provider, undefined) || key === warmKey(provider, DEFAULT_PROVIDER_ACCOUNT_ID)
        : key === warmKey(provider, accountId);
      if (!matches) continue;
      if (warm.busy) warm.stale = true;
      else yield* this.#drop(key, warm);
    }
  });

  readonly stopIdle = Effect.fn("WarmGenerations.stopIdle")(function* (
    this: WarmGenerations,
    provider?: AgentProvider,
  ) {
    for (const [key, warm] of this.#warm) {
      if (provider !== undefined && warm.provider !== provider) continue;
      if (!warm.busy) yield* this.#drop(key, warm);
      else warm.stale = true;
    }
  });

  readonly dispose = Effect.fn("WarmGenerations.dispose")(function* (this: WarmGenerations) {
    yield* Effect.forEach([...this.#warm], ([key, warm]) => this.#drop(key, warm), {
      concurrency: "unbounded",
      discard: true,
    });
    yield* Fiber.awaitAll([...this.#stopping]);
  });

  #arm(key: string, warm: WarmClient): void {
    warm.timer = setTimeout(() => {
      warm.timer = null;
      if (this.#warm.get(key) !== warm || warm.busy) return;
      const fiber = Effect.runFork(this.#drop(key, warm));
      this.#stopping.add(fiber);
      fiber.addObserver(() => this.#stopping.delete(fiber));
    }, WARM_IDLE_MS);
    warm.timer.unref?.();
  }

  #drop(key: string, warm: WarmClient): Effect.Effect<void> {
    return Effect.suspend(() => {
      if (this.#warm.get(key) === warm) this.#warm.delete(key);
      if (warm.timer) clearTimeout(warm.timer);
      warm.timer = null;
      return stopToolless(warm.client).pipe(
        Effect.ignore,
        Effect.andThen(removeToollessDirectory(warm.cwd).pipe(Effect.ignore)),
      );
    });
  }
}
