import { lstat, mkdir, readlink, stat } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { Effect, Result } from "effect";
import { errorCode } from "./database/database-rows";
import { StoredStateFailure, storedIO } from "./stored-state-effects";

const ACCESS_ERROR_CODES: readonly (string | null)[] = ["EACCES", "EPERM"];

export class UnusableFolderError extends Error {
  readonly path: string;
  readonly linkTarget: string | null;

  constructor(path: string, linkTarget: string | null, cause: unknown) {
    super(
      linkTarget === null
        ? `A file is in the place of the folder ${path}.`
        : `The folder ${path} is a link to ${linkTarget}, which cannot be opened.`,
      { cause },
    );
    this.path = path;
    this.linkTarget = linkTarget;
  }
}

const findUnusableFolder = Effect.fn("findUnusableFolder")(function* (path: string, cause: unknown) {
  const entry = yield* storedIO(() => lstat(path));
  const opened = yield* Effect.result(storedIO(() => stat(path)));
  if (Result.isSuccess(opened)) return opened.success.isDirectory() ? null : new UnusableFolderError(path, null, cause);
  if (!entry.isSymbolicLink() || ACCESS_ERROR_CODES.includes(errorCode(opened.failure.cause))) return null;
  const target = yield* storedIO(() => readlink(path));
  return new UnusableFolderError(path, resolve(dirname(path), target), cause);
});

export const makeOpenBotFolder = Effect.fn("makeOpenBotFolder")(function* (folder: string) {
  yield* storedIO(() => mkdir(folder, { recursive: true, mode: 0o700 })).pipe(
    Effect.catch((failure) =>
      Effect.gen(function* () {
        for (const path of [dirname(folder), folder]) {
          const unusable = yield* findUnusableFolder(path, failure.cause).pipe(Effect.orElseSucceed(() => null));
          if (unusable) return yield* new StoredStateFailure({ cause: unusable });
        }
        return yield* failure;
      }),
    ),
  );
});
