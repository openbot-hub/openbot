import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import { Cause, Effect } from "effect";
import { app, type ProcessMetric, WebContentsView } from "electron";

const CHECK_PAGE_WAIT_MS = 5_000;
const ANSWER_CHECK_MS = 250;
const ANSWER_WAIT_CHECKS = 20;
const LONGEST_CHECK_GAP_MS = 1_500;
const WORKING_GPU_CPU_SECONDS = 1.5;
const REPAIR_LIMIT = 2;
const REPAIR_WINDOW_MS = 60 * 60_000;
const RESULT_KEPT_MS = 10_000;
const REQUEST_GRAPHICS = 'Boolean(document.createElement("canvas").getContext("webgl"))';

const logger = createOpenBotLogger("stuck-gpu");

export function createStuckGpuRepair(): Effect.Effect<boolean> {
  let repairs: number[] = [];
  const repair = Effect.gen(function* () {
    const now = performance.now();
    repairs = repairs.filter((at) => now - at < REPAIR_WINDOW_MS);
    if (repairs.length >= REPAIR_LIMIT) return false;
    return yield* Effect.acquireUseRelease(
      Effect.sync(() => new WebContentsView({ webPreferences: { sandbox: true, contextIsolation: true } })),
      (view) =>
        Effect.gen(function* () {
          const loaded = yield* Effect.tryPromise(() => view.webContents.loadURL("about:blank")).pipe(
            Effect.as(true),
            Effect.timeoutOrElse({ duration: CHECK_PAGE_WAIT_MS, orElse: () => Effect.succeed(false) }),
          );
          const before = gpuProcess();
          if (!loaded || !before) return false;
          if (!(yield* staysSilent(before, graphicsAnswer(view)))) return false;
          repairs.push(performance.now());
          process.kill(before.pid, "SIGKILL");
          const answered = yield* answersAfterRestart(before, view);
          logger.warn(
            answered
              ? "The GPU process did not answer, so OpenBot restarted it."
              : "The GPU process did not answer, and it does not answer after a restart.",
          );
          return answered;
        }),
      (view) => Effect.sync(() => view.webContents.close()),
    );
  }).pipe(
    Effect.catchCause((cause) =>
      Effect.sync(() => {
        logger.warn("The GPU process could not be checked.", toLogValue(Cause.squash(cause)));
        return false;
      }),
    ),
  );
  return Effect.runSync(Effect.cachedWithTTL(repair, RESULT_KEPT_MS));
}

function graphicsAnswer(view: WebContentsView): () => boolean {
  let answered = false;
  const settled = () => {
    answered = true;
  };
  view.webContents.executeJavaScript(REQUEST_GRAPHICS).then(settled, settled);
  return () => answered;
}

const answersAfterRestart = Effect.fn("StuckGpuRepair.answersAfterRestart")(function* (
  before: ProcessMetric,
  view: WebContentsView,
) {
  let answered: (() => boolean) | undefined;
  for (let check = 0; check < ANSWER_WAIT_CHECKS; check += 1) {
    yield* Effect.sleep(ANSWER_CHECK_MS);
    if (answered?.()) return true;
    const current = gpuProcess();
    if (!answered && current && current.pid !== before.pid) answered = graphicsAnswer(view);
  }
  return false;
});

const staysSilent = Effect.fn("StuckGpuRepair.staysSilent")(function* (before: ProcessMetric, answered: () => boolean) {
  let checkedAt = performance.now();
  for (let check = 0; check < ANSWER_WAIT_CHECKS; check += 1) {
    yield* Effect.sleep(ANSWER_CHECK_MS);
    const now = performance.now();
    const computerPaused = now - checkedAt > LONGEST_CHECK_GAP_MS;
    checkedAt = now;
    if (answered() || computerPaused || !sameIdleProcess(before, gpuProcess())) return false;
  }
  return true;
});

function sameIdleProcess(before: ProcessMetric, current: ProcessMetric | undefined): boolean {
  const start = before.cpu.cumulativeCPUUsage;
  const end = current?.cpu.cumulativeCPUUsage;
  return (
    current?.pid === before.pid &&
    current.creationTime === before.creationTime &&
    start !== undefined &&
    end !== undefined &&
    end - start < WORKING_GPU_CPU_SECONDS
  );
}

function gpuProcess(): ProcessMetric | undefined {
  return app.getAppMetrics().find(({ type }) => type === "GPU");
}
