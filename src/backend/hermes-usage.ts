import { join } from "node:path";
import { Effect, Option, Schema } from "effect";
import { readOpenCodeDatabase as readProviderDatabase } from "./opencode-usage";
import { hermesHome } from "./process-confinement";

class HermesUsageFailed extends Schema.TaggedError<HermesUsageFailed>()("HermesUsageFailed", {
  cause: Schema.Defect(),
}) {}

const SESSION_TOTALS_QUERY = `SELECT coalesce(input_tokens, 0) AS inputTokens, coalesce(output_tokens, 0) AS outputTokens,
  coalesce(cache_read_tokens, 0) AS cachedReadTokens, coalesce(cache_write_tokens, 0) AS cachedWriteTokens,
  end_reason AS endReason FROM sessions WHERE id = ?`;
const SessionTotals = Schema.Struct({
  inputTokens: Schema.Number,
  outputTokens: Schema.Number,
  cachedReadTokens: Schema.Number,
  cachedWriteTokens: Schema.Number,
  endReason: Schema.NullOr(Schema.String),
});
const NO_TOKENS = { inputTokens: 0, outputTokens: 0, cachedReadTokens: 0, cachedWriteTokens: 0, endReason: null };
const MOVED_TO_NEW_SESSION = "compression";

export const readHermesSessionTotals = Effect.fn("Hermes.readSessionTotals")(function* (
  sessionId: string,
  env: NodeJS.ProcessEnv,
) {
  const row = yield* Effect.try({
    try: () =>
      readProviderDatabase(
        join(hermesHome(env), "state.db"),
        (database) => database.prepare(SESSION_TOTALS_QUERY).get(sessionId) ?? NO_TOKENS,
      ),
    catch: (cause) => new HermesUsageFailed({ cause }),
  }).pipe(Effect.orElseSucceed(() => null));
  const totals = Option.getOrNull(Schema.decodeUnknownOption(SessionTotals)(row));
  if (!totals || totals.endReason === MOVED_TO_NEW_SESSION) return null;
  const { endReason: _endReason, ...tokens } = totals;
  return {
    ...tokens,
    totalTokens: tokens.inputTokens + tokens.outputTokens + tokens.cachedReadTokens + tokens.cachedWriteTokens,
  };
});
