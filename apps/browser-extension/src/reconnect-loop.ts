import {
  REMOTE_HEALTHY_CONNECTION_MS,
  REMOTE_RETRY_DELAYS_MS,
  remoteCooldownDelay,
} from "@openbot/team-client/remote-recovery";
import { hostProblem } from "./host-connection-error";

export type ReconnectTimers = (run: () => void, delayMs: number) => () => void;

const browserTimers: ReconnectTimers = (run, delayMs) => {
  const timer = setTimeout(run, delayMs);
  return () => clearTimeout(timer);
};

function reconnectDelayMs(tries: number, random: () => number = Math.random): number {
  const fast = REMOTE_RETRY_DELAYS_MS[tries];
  if (fast !== undefined) return fast;
  return remoteCooldownDelay(tries - REMOTE_RETRY_DELAYS_MS.length, random);
}

export function createReconnectLoop(options: {
  connectAgain(hostId: string, connected: () => void): Promise<void>;
  fail(hostId: string, error: unknown): void;
  timers?: ReconnectTimers;
  random?: () => number;
  now?: () => number;
}) {
  const timers = options.timers ?? browserTimers;
  const now = options.now ?? Date.now;
  let generation = 0;
  let tries = 0;
  let shortConnections = 0;
  let onlineAt: number | null = null;
  let running = false;
  let cancelTimer: (() => void) | null = null;

  function clearTimer() {
    cancelTimer?.();
    cancelTimer = null;
  }

  function later(hostId: string) {
    const delayMs = reconnectDelayMs(Math.max(tries, shortConnections - 1), options.random);
    tries += 1;
    clearTimer();
    cancelTimer = timers(() => {
      cancelTimer = null;
      void reconnect(hostId);
    }, delayMs);
  }

  function waitForServer(hostId: string) {
    tries = Math.max(tries, REMOTE_RETRY_DELAYS_MS.length);
    later(hostId);
  }

  async function reconnect(hostId: string) {
    if (running || cancelTimer) return;
    running = true;
    const current = generation;
    try {
      await options.connectAgain(hostId, () => {
        if (current === generation) tries = 0;
      });
    } catch (error) {
      if (current !== generation) return;
      const problem = hostProblem(error);
      if (problem === "server_off") waitForServer(hostId);
      else if (problem === null || problem === "unavailable") later(hostId);
      else options.fail(hostId, error);
    } finally {
      running = false;
    }
  }

  function online() {
    clearTimer();
    tries = 0;
    onlineAt ??= now();
  }

  function offline(hostId: string) {
    const since = onlineAt;
    onlineAt = null;
    if (since === null) {
      void reconnect(hostId);
      return;
    }
    shortConnections = now() - since < REMOTE_HEALTHY_CONNECTION_MS ? shortConnections + 1 : 0;
    if (shortConnections <= 1) void reconnect(hostId);
    else if (!running && !cancelTimer) later(hostId);
  }

  function reset() {
    clearTimer();
    tries = 0;
    shortConnections = 0;
    onlineAt = null;
  }

  function stop() {
    generation += 1;
    reset();
  }

  function networkRestored(hostId: string | null) {
    if (!cancelTimer || !hostId) return;
    reset();
    void reconnect(hostId);
  }

  function retryNow(hostId: string | null) {
    if (!cancelTimer || !hostId) return;
    clearTimer();
    void reconnect(hostId);
  }

  return { reconnect, waitForServer, online, offline, stop, networkRestored, retryNow };
}
