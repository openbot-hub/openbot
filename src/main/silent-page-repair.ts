import { createOpenBotLogger } from "@openbot/logging";
import { Effect, Fiber } from "effect";
import { app, type BrowserWindow, powerMonitor, webContents } from "electron";
import { endRenderer } from "../backend/browser-renderer-exit";
import { withTimeout } from "../backend/with-timeout";

const CHECK_INTERVAL_MS = 10_000;
const ANSWER_TIMEOUT_MS = 5_000;
const LATE_CHECK_MS = 5_000;
const SILENT_CHECKS = 5;
const QUIET_CPU_SECONDS = 0.1;
const REPAIR_LIMIT = 3;
const REPAIR_LIMIT_WINDOW_MS = 60 * 60_000;

const logger = createOpenBotLogger("main-window");

interface SilentCheck {
  pid: number;
  cpuSeconds: number;
  count: number;
}

const pageAnswers = (window: BrowserWindow): Effect.Effect<boolean> =>
  withTimeout(
    Effect.tryPromise(() => window.webContents.mainFrame.executeJavaScript("1")).pipe(Effect.ignore),
    ANSWER_TIMEOUT_MS,
    "The page did not answer.",
  ).pipe(Effect.match({ onFailure: () => false, onSuccess: () => true }));

function sharesProcess(window: BrowserWindow, pid: number): boolean {
  return webContents
    .getAllWebContents()
    .some((other) => other !== window.webContents && !other.isDestroyed() && other.getOSProcessId() === pid);
}

export function repairSilentPage(window: BrowserWindow, paused: () => boolean): void {
  let silent: SilentCheck | null = null;
  let asleep = false;
  let repairs: number[] = [];

  const mayCheck = () =>
    !asleep && !paused() && !window.webContents.isCrashed() && !window.webContents.isDevToolsOpened();

  const check = Effect.fn("repairSilentPage.check")(function* () {
    if (!mayCheck()) {
      silent = null;
      return;
    }
    const answered = yield* pageAnswers(window);
    if (window.isDestroyed()) return;
    const pid = window.webContents.getOSProcessId();
    const cpuSeconds = app.getAppMetrics().find((metric) => metric.pid === pid)?.cpu.cumulativeCPUUsage;
    if (answered || cpuSeconds === undefined || !mayCheck()) {
      silent = null;
      return;
    }
    const quiet = silent?.pid === pid && cpuSeconds - silent.cpuSeconds < QUIET_CPU_SECONDS;
    silent = { pid, cpuSeconds, count: quiet && silent ? silent.count + 1 : 1 };
    if (silent.count < SILENT_CHECKS || sharesProcess(window, pid)) return;
    silent = null;
    const now = Date.now();
    repairs = repairs.filter((at) => now - at < REPAIR_LIMIT_WINDOW_MS);
    if (repairs.length >= REPAIR_LIMIT) return;
    repairs.push(now);
    logger.warn("The page of the main window does not answer and uses no CPU, so OpenBot ends it and loads it again.");
    endRenderer(window.webContents);
  });

  const watch = Effect.gen(function* () {
    while (!window.isDestroyed()) {
      const startedAt = Date.now();
      yield* Effect.sleep(CHECK_INTERVAL_MS);
      if (window.isDestroyed()) return;
      if (Date.now() - startedAt > CHECK_INTERVAL_MS + LATE_CHECK_MS) silent = null;
      yield* check();
    }
  });

  const suspend = () => {
    asleep = true;
    silent = null;
  };
  const resume = () => {
    asleep = false;
    silent = null;
  };
  powerMonitor.on("suspend", suspend);
  powerMonitor.on("resume", resume);
  const fiber = Effect.runFork(watch);
  window.once("closed", () => {
    powerMonitor.off("suspend", suspend);
    powerMonitor.off("resume", resume);
    Effect.runFork(Fiber.interrupt(fiber));
  });
}
