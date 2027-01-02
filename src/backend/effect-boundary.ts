import { Cause, Effect, Result } from "effect";

type CauseError<E> = new (fields: { readonly cause: unknown }) => E;

export function causeHelpers<E>(ErrorClass: CauseError<E>) {
  const fail = (cause: unknown) => new ErrorClass({ cause });
  return {
    io: <A>(operation: (signal: AbortSignal) => PromiseLike<A>): Effect.Effect<A, E> =>
      Effect.tryPromise({ try: operation, catch: fail }),
    sync: <A>(operation: () => A): Effect.Effect<A, E> => Effect.try({ try: operation, catch: fail }),
    rewrap: <A, R>(operation: Effect.Effect<A, { readonly cause: unknown }, R>): Effect.Effect<A, E, R> =>
      Effect.mapError(operation, (failure) => fail(failure.cause)),
  };
}

export async function runCauseEffect<A, E>(
  operation: Effect.Effect<A, E>,
  options?: { readonly signal: AbortSignal },
): Promise<A> {
  const result = await Effect.runPromise(Effect.result(operation), options);
  if (Result.isFailure(result)) {
    const failure = result.failure;

    if (typeof failure === "object" && failure !== null && "cause" in failure) {
      const cause = failure.cause;
      if (cause !== undefined) throw cause;
    }

    throw failure;
  }
  return result.success;
}

export function reportOriginalFailure(
  cause: Cause.Cause<{ readonly cause: unknown }>,
  report: (failure: unknown) => void,
): Effect.Effect<void> {
  return Effect.sync(() => {
    const failure = Cause.findError(cause);
    report(Result.isSuccess(failure) ? failure.success.cause : Cause.squash(cause));
  });
}

export const yieldToEventLoop = Effect.callback<void>((resume) => {
  const pending = setImmediate(() => resume(Effect.void));
  return Effect.sync(() => clearImmediate(pending));
});
