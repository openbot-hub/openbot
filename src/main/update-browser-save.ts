import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import { Cause, type Duration, Effect } from "effect";

const logger = createOpenBotLogger("update-browser-save");

export const saveBrowserBeforeInstall = (
  save: Effect.Effect<void, { readonly cause: unknown }>,
  limit: Duration.Input = "10 seconds",
): Effect.Effect<void> =>
  save.pipe(
    Effect.mapError(({ cause }) => cause),
    Effect.timeout(limit),
    Effect.catchCause((cause) =>
      Effect.sync(() =>
        logger.warn("The browser data was not saved before the update install.", toLogValue(Cause.squash(cause))),
      ),
    ),
  );
