import { type ChildProcess, execFile } from "node:child_process";
import { win32 } from "node:path";

const TASKKILL_TIMEOUT_MS = 2_500;

export interface LaunchedProcessStop {
  stop(signal: NodeJS.Signals): void;
  end(code: number | null, signal: NodeJS.Signals | null): { code: number | null; signal: NodeJS.Signals | null };
}

export function launchedProcessStop(child: ChildProcess): LaunchedProcessStop {
  let stopSignal: NodeJS.Signals | null = null;
  const running = () => child.exitCode === null && child.signalCode === null;
  return {
    stop(signal) {
      if (!running() || stopSignal) return;
      if (process.platform !== "win32" || child.pid === undefined) {
        child.kill(signal);
        return;
      }
      stopSignal = signal;
      execFile(
        win32.join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe"),
        ["/pid", String(child.pid), "/T", "/F"],
        { windowsHide: true, timeout: TASKKILL_TIMEOUT_MS },
        () => {
          if (running()) child.kill(signal);
        },
      );
    },
    end: (code, signal) => (signal || !stopSignal ? { code, signal } : { code: null, signal: stopSignal }),
  };
}
