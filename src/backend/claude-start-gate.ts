import { Effect, Semaphore } from "effect";
import { yieldToEventLoop } from "./effect-boundary";

const claudeStarts = Semaphore.makeUnsafe(1);

const allowNextStart = yieldToEventLoop.pipe(
  Effect.ensuring(claudeStarts.release(1)),
  Effect.forkDetach({ startImmediately: true }),
);

export function startClaudeInTurn<A, E, R>(start: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> {
  return Effect.uninterruptibleMask((restore) =>
    restore(claudeStarts.take(1)).pipe(Effect.andThen(start.pipe(Effect.ensuring(allowNextStart)))),
  );
}
