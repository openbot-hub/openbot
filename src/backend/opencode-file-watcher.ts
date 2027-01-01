import { Worker } from "node:worker_threads";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import { Effect, Option, Semaphore } from "effect";

const logger = createOpenBotLogger("opencode-file-watcher");

const WATCH_CHECK_TIMEOUT_MS = 2_000;

const WATCHER_OFF_VARIABLE = "OPENCODE_DISABLE_FILEWATCHER";

const WATCHER_VARIABLES = [
  "OPENCODE_FILEWATCHER_DISABLE",
  WATCHER_OFF_VARIABLE,
  "OPENCODE_EXPERIMENTAL_DISABLE_FILEWATCHER",
];

const WATCH_WORKER_SOURCE = `
const { watch } = require("node:fs");
const { parentPort } = require("node:worker_threads");
try {
  watch("/", () => {}).close();
  parentPort.postMessage("free");
} catch (error) {
  parentPort.postMessage(error.code);
}
`;

const watchChecks = Semaphore.makeUnsafe(1);

const noWatcherIsFree = Effect.callback<boolean>((resume) => {
  let result: unknown;
  const unknownResult = (error: unknown) => {
    logger.warn("Could not check for a free file watcher.", { error: toLogValue(error) });
    resume(Effect.succeed(false));
  };
  let worker: Worker;
  try {
    worker = new Worker(WATCH_WORKER_SOURCE, { eval: true });
  } catch (error) {
    unknownResult(error);
    return;
  }
  worker.once("message", (message: unknown) => {
    result = message;
  });
  worker.once("error", unknownResult);
  worker.once("exit", () => resume(Effect.succeed(result === "EMFILE")));
  return Effect.promise(() => worker.terminate());
}).pipe(
  Effect.timeoutOption(WATCH_CHECK_TIMEOUT_MS),
  Effect.map(Option.getOrElse(() => false)),
  watchChecks.withPermit,
);

export function openCodeFileWatcherStart(context: {
  readonly launchProcess?: unknown;
  readonly agentEnvironment?: () => NodeJS.ProcessEnv;
}): { readonly prepare: () => Effect.Effect<void>; readonly env: () => Record<string, string> } {
  let env: Record<string, string> = {};
  const prepare = Effect.fn("OpenCodeFileWatcher.prepare")(function* () {
    env = {};
    if (process.platform !== "linux" || context.launchProcess) return;
    const environment = { ...process.env, ...context.agentEnvironment?.() };
    if (WATCHER_VARIABLES.some((name) => environment[name]?.trim()) || !(yield* noWatcherIsFree)) return;
    logger.warn("Linux has no free inotify instance. OpenCode starts without its file watcher.");
    env = { [WATCHER_OFF_VARIABLE]: "1" };
  });
  return { prepare, env: () => env };
}
