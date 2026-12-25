import { Effect } from "effect";
import { yieldToEventLoop } from "./effect-boundary";

let startedInThisTurn = false;

function claimTurn(): boolean {
  if (startedInThisTurn) return false;
  startedInThisTurn = true;
  setImmediate(() => {
    startedInThisTurn = false;
  });
  return true;
}

export function startClaudeInTurn<A, E, R>(start: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> {
  return Effect.suspend(() =>
    claimTurn() ? start : yieldToEventLoop.pipe(Effect.andThen(() => startClaudeInTurn(start))),
  );
}
