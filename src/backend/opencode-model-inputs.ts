import { readFileSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { CUSTOM_PROVIDER_DEFAULT_INPUTS, type CustomProviderInputKind, customModelKey } from "@openbot/contracts/ipc";
import { Option, Schema } from "effect";
import { openCodeUserModelInputs } from "./opencode-agent-defaults";
import type { CustomProviderSource } from "./opencode-config";
import { OPENCODE_CONFINED_ENV } from "./process-confinement";

type ModelListing = (provider: string, model: string) => boolean;

export interface OpenCodeDefaultInputs {
  readonly provider: string;
  readonly model: string;
  readonly inputs: CustomProviderInputKind[];
}

const decodeCatalog = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Record(
      Schema.String,
      Schema.Struct({ models: Schema.optionalKey(Schema.Record(Schema.String, Schema.Unknown)) }),
    ),
  ),
);

const loadedCatalogs = new Map<string, { readonly modified: number; readonly lists: ModelListing }>();

function catalogListing(file: string): ModelListing {
  try {
    const modified = statSync(file).mtimeMs;
    const loaded = loadedCatalogs.get(file);
    if (loaded?.modified === modified) return loaded.lists;
    const catalog = Option.getOrElse(decodeCatalog(readFileSync(file, "utf8")), () => ({}));
    const models = new Set(
      Object.entries(catalog).flatMap(([provider, entry]) =>
        Object.keys(entry.models ?? {}).map((model) => `${provider}/${model}`),
      ),
    );
    const lists: ModelListing = (provider, model) => models.has(`${provider}/${model}`);
    loadedCatalogs.set(file, { modified, lists });
    return lists;
  } catch {
    return () => false;
  }
}

function firstMajorCatalog(env: NodeJS.ProcessEnv, home: string): ModelListing {
  const caches = [env.XDG_CACHE_HOME?.trim() || join(home, ".cache"), OPENCODE_CONFINED_ENV.XDG_CACHE_HOME];
  const files = env.OPENCODE_MODELS_PATH
    ? [env.OPENCODE_MODELS_PATH]
    : caches.flatMap((cache) => (cache ? [join(cache, "opencode", "models.json")] : []));
  const listings = files.map(catalogListing);
  return (provider, model) => listings.some((lists) => lists(provider, model));
}

export function openCodeDefaultInputs(
  source: CustomProviderSource,
  cliVersion: string,
  env: NodeJS.ProcessEnv,
  home = homedir(),
): OpenCodeDefaultInputs[] {
  const unsaved = source().flatMap((provider) =>
    provider.models.filter((model) => model.inputs === undefined).map((model) => ({ provider: provider.id, model })),
  );
  if (unsaved.length === 0) return [];
  const userInputs = openCodeUserModelInputs(env, home);
  const allowsImagesByDefault = Number.parseInt(cliVersion, 10) >= 2;
  const inCatalog = allowsImagesByDefault ? () => true : firstMajorCatalog(env, home);
  return unsaved.flatMap(({ provider, model }) => {
    const key = customModelKey(provider, model.id);
    const listed = userInputs(provider, key) ?? userInputs(provider, model.id);
    if (listed ? listed.includes("image") : inCatalog(provider, model.id)) return [];
    const defaults = CUSTOM_PROVIDER_DEFAULT_INPUTS.opencode;
    return [{ provider, model: key, inputs: listed?.includes("pdf") ? [...defaults, "pdf"] : [...defaults] }];
  });
}

export function withOpenCodeDefaultInputs(
  source: CustomProviderSource,
  defaults: readonly OpenCodeDefaultInputs[],
): CustomProviderSource {
  return () =>
    source().map((provider) => ({
      ...provider,
      models: provider.models.map((model) => {
        const key = customModelKey(provider.id, model.id);
        const found = defaults.find((entry) => entry.provider === provider.id && entry.model === key);
        return found && model.inputs === undefined ? { ...model, inputs: found.inputs } : model;
      }),
    }));
}
