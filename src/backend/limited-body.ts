import { Effect } from "effect";

export type LimitedBodyFailure = "too-large" | "unreadable";

export interface LimitedBodyResponse {
  readonly headers: Pick<Headers, "get">;
  readonly body: { getReader(): LimitedBodyReader; cancel(): Promise<void> } | null;
}

interface LimitedBodyReader {
  read(): Promise<{ done: true } | { done: false; value: Uint8Array }>;
  cancel(): Promise<void>;
  releaseLock(): void;
}

export function readLimitedBody<E>(
  response: LimitedBodyResponse,
  limit: number,
  failure: (reason: LimitedBodyFailure) => E,
): Effect.Effect<Buffer, E> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > limit) return Effect.fail(failure("too-large"));
  const reader = response.body?.getReader();
  if (!reader) return Effect.succeed(Buffer.alloc(0));
  return Effect.acquireUseRelease(
    Effect.succeed(reader),
    (body) =>
      Effect.gen(function* () {
        const chunks: Uint8Array[] = [];
        let size = 0;
        for (;;) {
          const chunk = yield* Effect.tryPromise({ try: () => body.read(), catch: () => failure("unreadable") });
          if (chunk.done) break;
          size += chunk.value.byteLength;
          if (size > limit) return yield* Effect.fail(failure("too-large"));
          chunks.push(chunk.value);
        }
        return Buffer.concat(chunks);
      }),
    (body) =>
      Effect.promise(() => body.cancel().catch(() => undefined)).pipe(
        Effect.ensuring(Effect.sync(() => body.releaseLock())),
      ),
  );
}
