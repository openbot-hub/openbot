import {
  type CustomProviderModel,
  composedCustomModelId,
  customProviderOfModel,
  isCustomProviderContextWindow,
} from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { EndpointUnread, endpointHeaders, ollamaRoot, readEndpointJson } from "./ollama-api";
import type { CustomProviderConfig } from "./opencode-config";

const READ_TIMEOUT_MS = 3_000;

const LOAD_TIMEOUT_MS = 60_000;

const WAIT_POLL_MS = 250;

const REFUSED_READ_MS = 10 * 60_000;

export interface ServedWindows {
  configs(): readonly CustomProviderConfig[];
  refresh(modelId: string, stillWaits: () => boolean): Effect.Effect<boolean>;
  waitForLoadNextTime(modelId: string): void;
}

function withServedWindow(model: CustomProviderModel, served: number | undefined): CustomProviderModel {
  if (served === undefined || (model.contextWindow !== undefined && model.contextWindow <= served)) return model;
  const { maxOutput, ...rest } = model;
  return { ...rest, contextWindow: served, ...(maxOutput !== undefined && maxOutput < served ? { maxOutput } : {}) };
}

function loadedWindow(answer: DynamicRecord, model: string): number | null {
  const loaded = (Array.isArray(answer.models) ? answer.models : []).find(
    (entry) => isDynamicRecord(entry) && (entry.model === model || entry.model === `${model}:latest`),
  );
  const window = isDynamicRecord(loaded) ? loaded.context_length : null;
  return isCustomProviderContextWindow(window) ? window : null;
}

const stopsWaiting = (stillWaits: () => boolean) =>
  Effect.gen(function* () {
    while (stillWaits()) yield* Effect.sleep(WAIT_POLL_MS);
    return null;
  });

export function createServedWindows(source: () => readonly CustomProviderConfig[]): ServedWindows {
  const known = new Map<string, number>();
  const skipUntil = new Map<string, number>();
  const local = new Map<string, boolean>();
  const refused = new Set<string>();
  const windowKey = (provider: CustomProviderConfig, model: string) => `${provider.id}\n${provider.baseUrl}\n${model}`;

  const runsHere = Effect.fn("ServedWindows.runsHere")(function* (
    provider: CustomProviderConfig,
    root: string,
    headers: Headers,
    model: string,
  ) {
    const key = windowKey(provider, model);
    const answered = local.get(key);
    if (answered !== undefined) return answered;
    if ((skipUntil.get(root) ?? 0) > Date.now()) return false;
    const skipForNow = Effect.sync(() => {
      skipUntil.set(root, Date.now() + REFUSED_READ_MS);
      return false;
    });
    return yield* Effect.gen(function* () {
      const version = yield* readEndpointJson(`${root}/api/version`, headers, null).pipe(
        Effect.catch((unread) => (unread.unreachable ? Effect.fail(unread) : Effect.succeed({ version: null }))),
      );
      if (!isString(version.version)) return yield* skipForNow;
      const shown = yield* readEndpointJson(`${root}/api/show`, headers, JSON.stringify({ model }));
      const answer = !shown.remote_host && !shown.remote_model;
      local.set(key, answer);
      return answer;
    }).pipe(Effect.timeoutOrElse({ duration: READ_TIMEOUT_MS, orElse: () => skipForNow }));
  });

  const readWindow = Effect.fn("ServedWindows.readWindow")(function* (
    provider: CustomProviderConfig,
    model: string,
    waitsForLoad: boolean,
  ) {
    const root = ollamaRoot(provider.baseUrl);
    if (root === null) return null;
    const headers = yield* Effect.try({
      try: () => endpointHeaders(provider),
      catch: () => new EndpointUnread({ unreachable: false }),
    });
    if (!(yield* runsHere(provider, root, headers, model))) return null;
    const loaded = readEndpointJson(`${root}/api/ps`, headers, null).pipe(
      Effect.map((answer) => loadedWindow(answer, model)),
      Effect.timeoutOrElse({
        duration: READ_TIMEOUT_MS,
        orElse: () => Effect.fail(new EndpointUnread({ unreachable: true })),
      }),
    );
    const before = yield* loaded;
    const last = known.get(windowKey(provider, model));
    if (last !== undefined && (before === last || (before === null && !waitsForLoad))) return last;
    yield* readEndpointJson(`${root}/api/generate`, headers, JSON.stringify({ model, stream: false }));
    const window = yield* loaded;
    if (window === null) local.set(windowKey(provider, model), false);
    return window;
  });

  return {
    configs: () =>
      source().map((provider) => {
        const servedWindows = new Map(
          provider.models.flatMap(({ id }) => {
            const window = known.get(windowKey(provider, id));
            return window === undefined ? [] : [[id, window] as const];
          }),
        );
        if (servedWindows.size === 0) return provider;
        const models = provider.models.map((model) => withServedWindow(model, servedWindows.get(model.id)));
        return { ...provider, models, servedWindows };
      }),
    refresh: Effect.fn("ServedWindows.refresh")(function* (modelId: string, stillWaits: () => boolean) {
      const provider = customProviderOfModel(modelId, source());
      const model = provider?.models.find(({ id }) => composedCustomModelId(provider.id, id) === modelId);
      if (!provider || !model) return false;
      const window = yield* readWindow(provider, model.id, refused.has(modelId)).pipe(
        Effect.timeoutOrElse({ duration: LOAD_TIMEOUT_MS, orElse: () => Effect.succeed(null) }),
        Effect.catch(() => Effect.succeed(null)),
        Effect.raceFirst(stopsWaiting(stillWaits)),
      );
      const key = windowKey(provider, model.id);
      if (window === null) return false;
      refused.delete(modelId);
      const before = known.get(key);
      known.set(key, window);
      return window !== before;
    }),
    waitForLoadNextTime: (modelId) => {
      refused.add(modelId);
    },
  };
}
