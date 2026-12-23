import {
  DEFAULT_RETENTION_POLICY,
  parseRetentionPolicy,
  type RetentionPolicy,
  type RetentionPreview,
} from "@openbot/contracts/ipc";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect, Result, Semaphore } from "effect";
import { isMissingFileError } from "../backend/file-errors";
import type { RetentionFailed } from "../backend/retention/retention-sweep";
import { type PreferenceFileFailure, readPreferenceFile, writePreferenceFile } from "./preference-file";

export class RetentionPolicyStore {
  readonly #path: string;
  #policy: RetentionPolicy = structuredClone(DEFAULT_RETENTION_POLICY);
  #writes = Semaphore.makeUnsafe(1);

  constructor(path: string) {
    this.#path = path;
  }

  load(): Effect.Effect<void, PreferenceFileFailure> {
    return Effect.gen({ self: this }, function* () {
      const loaded = yield* Effect.result(
        readPreferenceFile(this.#path, (parsed): RetentionPolicy | null =>
          isDynamicRecord(parsed) && parsed.version === 1 ? parseRetentionPolicy(parsed.policy) : null,
        ),
      );
      if (Result.isSuccess(loaded)) {
        if (loaded.success) this.#policy = loaded.success;
      } else if (!isMissingFileError(loaded.failure.cause) && !(loaded.failure.cause instanceof SyntaxError))
        return yield* loaded.failure;
    });
  }

  get(): RetentionPolicy {
    return structuredClone(this.#policy);
  }

  readonly set = Effect.fn("RetentionPolicy.set")(function* (this: RetentionPolicyStore, policy: RetentionPolicy) {
    yield* this.#writes.withPermit(
      Effect.uninterruptible(
        writePreferenceFile(this.#path, { version: 1, policy }).pipe(
          Effect.tap(() =>
            Effect.sync(() => {
              this.#policy = structuredClone(policy);
            }),
          ),
        ),
      ),
    );
    return this.get();
  });
}

export interface RetentionSetting {
  get(): RetentionPolicy;
  set(policy: RetentionPolicy): Effect.Effect<RetentionPolicy, PreferenceFileFailure>;
  preview(policy: RetentionPolicy): Effect.Effect<RetentionPreview, RetentionFailed>;
}

export function retentionSetting(
  store: RetentionPolicyStore,
  agents: {
    retentionChanged(): void;
    previewRetention(policy: RetentionPolicy): Effect.Effect<RetentionPreview, RetentionFailed>;
  },
): RetentionSetting {
  return {
    get: () => store.get(),
    set: (policy) => store.set(policy).pipe(Effect.tap(() => Effect.sync(() => agents.retentionChanged()))),
    preview: (policy) => agents.previewRetention(policy),
  };
}
