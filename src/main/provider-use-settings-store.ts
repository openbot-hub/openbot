import {
  AGENT_PROVIDERS,
  type AgentProviderId,
  isAgentProvider,
  MANAGED_RUNTIME_PROVIDERS,
  type ManagedProviderId,
} from "@openbot/contracts/agent-providers";
import { sourceText } from "@openbot/i18n/source";
import { Effect, Result, Schema, Semaphore } from "effect";
import type { ProviderCliRecord } from "../backend/agent/provider-runtime";
import { isMissingFileError } from "../backend/file-errors";
import { PreferenceFileFailure, readPreferenceFile, writePreferenceFile } from "./preference-file";

const ProviderUseFile = Schema.Struct({
  version: Schema.Literal(1),
  off: Schema.Array(Schema.Literals(AGENT_PROVIDERS.filter((provider) => provider !== "acp"))),
  installed: Schema.optional(Schema.Array(Schema.String)),
  connected: Schema.optional(Schema.Array(Schema.String)),
  undecided: Schema.optional(Schema.Array(Schema.String)),
});
const decodeProviderUseFile = Schema.decodeUnknownResult(ProviderUseFile);

function isManagedProviderId(value: string): value is ManagedProviderId {
  return MANAGED_RUNTIME_PROVIDERS.some((provider) => provider === value);
}

export class ProviderUseSettingsStore {
  readonly #path: string;
  readonly #writes = Semaphore.makeUnsafe(1);
  #off: AgentProviderId[] = [];
  #installed: ManagedProviderId[] = [];
  #cliRecord: ProviderCliRecord | null = null;
  #readOnly = false;

  constructor(path: string) {
    this.#path = path;
  }

  readonly load = Effect.fn("ProviderUseSettings.load")(function* (this: ProviderUseSettingsStore) {
    const result = yield* Effect.result(
      readPreferenceFile(this.#path, (value) => {
        const decoded = decodeProviderUseFile(value);
        return Result.isSuccess(decoded)
          ? {
              off: [...decoded.success.off],
              installed: (decoded.success.installed ?? []).filter(isManagedProviderId),
              cliRecord: decoded.success.connected
                ? {
                    connected: decoded.success.connected.filter(isAgentProvider),
                    undecided: (decoded.success.undecided ?? []).filter(isAgentProvider),
                  }
                : null,
            }
          : null;
      }),
    );
    if (Result.isFailure(result)) {
      if (isMissingFileError(result.failure.cause)) return;
      if (!(result.failure.cause instanceof SyntaxError)) return yield* result.failure;
    } else if (result.success) {
      this.#off = result.success.off;
      this.#installed = result.success.installed;
      this.#cliRecord = result.success.cliRecord;
      return;
    }
    this.#readOnly = true;
  }).bind(this);

  off(): readonly AgentProviderId[] {
    return [...this.#off];
  }

  installed(): readonly ManagedProviderId[] {
    return [...this.#installed];
  }

  cliRecord(): ProviderCliRecord | null {
    return this.#cliRecord;
  }

  readonly set = Effect.fn("ProviderUseSettings.set")(function* (
    this: ProviderUseSettingsStore,
    provider: AgentProviderId,
    on: boolean,
  ) {
    return yield* this.#writes.withPermit(
      Effect.gen({ self: this }, function* () {
        const off = this.#off.filter((id) => id !== provider);
        if (!on) off.push(provider);
        yield* this.#write(off, this.#installed, this.#cliRecord);
        this.#off = off;
      }).pipe(Effect.uninterruptible),
    );
  }).bind(this);

  readonly setInstalled = Effect.fn("ProviderUseSettings.setInstalled")(function* (
    this: ProviderUseSettingsStore,
    provider: ManagedProviderId,
    chosen: boolean,
  ) {
    return yield* this.#writes.withPermit(
      Effect.gen({ self: this }, function* () {
        const installed = this.#installed.filter((id) => id !== provider);
        if (chosen) installed.push(provider);
        yield* this.#write(this.#off, installed, this.#cliRecord);
        this.#installed = installed;
      }).pipe(Effect.uninterruptible),
    );
  }).bind(this);

  readonly setCliRecord = Effect.fn("ProviderUseSettings.setCliRecord")(function* (
    this: ProviderUseSettingsStore,
    record: ProviderCliRecord,
  ) {
    return yield* this.#writes.withPermit(
      Effect.gen({ self: this }, function* () {
        yield* this.#write(this.#off, this.#installed, record);
        this.#cliRecord = record;
      }).pipe(Effect.uninterruptible),
    );
  }).bind(this);

  #write(
    off: readonly AgentProviderId[],
    installed: readonly ManagedProviderId[],
    cliRecord: ProviderCliRecord | null,
  ) {
    if (this.#readOnly)
      return Effect.fail(
        new PreferenceFileFailure({ cause: new Error(sourceText("error.provider.useSettingsReadOnly")) }),
      );
    const file = {
      version: 1,
      off,
      ...(installed.length > 0 ? { installed } : {}),
      ...(cliRecord ? { connected: cliRecord.connected } : {}),
      ...(cliRecord && cliRecord.undecided.length > 0 ? { undecided: cliRecord.undecided } : {}),
    };
    return writePreferenceFile(this.#path, file, { createDirectory: true });
  }
}
