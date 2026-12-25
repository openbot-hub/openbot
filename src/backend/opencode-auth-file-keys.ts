import { createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import { Effect } from "effect";
import { openCodeUserConfigKeyProviders } from "./opencode-agent-defaults";
import { type OpenCodePlugin, openCodeLoadsPlugins, writeOpenCodePlugin } from "./opencode-plugin";
import { readNewerOpenCodeAuthFileKeys } from "./opencode-usage";

const PLUGIN_ID = "openbot-auth-file-keys";

type ProviderKeys = Readonly<Record<string, string>>;

export interface OpenCodeAuthFileKeys {
  readonly keys: ProviderKeys;
  readonly plugin: string;
}

function authFileKeysPlugin(providers: readonly string[]): OpenCodePlugin {
  const ids = JSON.stringify(providers);
  const id = `${PLUGIN_ID}-${createHash("sha256").update(ids).digest("hex").slice(0, 12)}`;
  return {
    id,
    source: `export default {
  id: ${JSON.stringify(id)},
  async setup(context) {
    await context.provider.transform((providers) => {
      for (const id of ${ids}) {
        const current = providers.get(id);
        if (!current || current.sourceConnection) continue;
        const info = { ...current.provider, integrationID: ${JSON.stringify(`${PLUGIN_ID}:`)} + id };
        providers.add({ info, models: [...current.models.values()] });
      }
    });
  },
};
`,
  };
}

export interface OpenCodeAuthFileKeysSource {
  readonly env: () => NodeJS.ProcessEnv;
  readonly customProviderIds: () => readonly string[];
  readonly stateDirectory: string | undefined;
  readonly cliVersion: string;
}

export class OpenCodeAuthFileKeysOfProcess {
  #started: { readonly keys: ProviderKeys; readonly sent: OpenCodeAuthFileKeys | null } | undefined;

  constructor(private readonly source: OpenCodeAuthFileKeysSource | null) {}

  readonly sent = (): OpenCodeAuthFileKeys | null => {
    if (!this.#started) {
      const keys = this.#read() ?? {};
      this.#started = { keys, sent: this.#prepare(keys) };
    }
    return this.#started.sent;
  };

  readonly secrets = (): string[] => Object.values(this.#started?.sent?.keys ?? {});

  readonly outdated = (): boolean => {
    if (!this.#started) return false;
    const keys = this.#read();
    return keys !== null && !isDeepStrictEqual(keys, this.#started.keys);
  };

  #read(): ProviderKeys | null {
    if (!this.source || !openCodeLoadsPlugins(this.source.cliVersion)) return null;
    const env = this.source.env();
    const keys = Effect.runSync(readNewerOpenCodeAuthFileKeys(env));
    const configured = openCodeUserConfigKeyProviders(env);
    if (keys === null || configured === null) return null;
    const custom = new Set(this.source.customProviderIds());
    return Object.fromEntries(
      Object.entries(keys).filter(([provider]) => !custom.has(provider) && !configured.has(provider)),
    );
  }

  #prepare(keys: ProviderKeys): OpenCodeAuthFileKeys | null {
    const providers = Object.keys(keys).sort();
    if (!this.source || providers.length === 0) return null;
    const { stateDirectory, cliVersion } = this.source;
    const plugin = writeOpenCodePlugin(authFileKeysPlugin(providers), stateDirectory, cliVersion);
    return plugin ? { keys, plugin } : null;
  }
}
