import type { AgentRuntimeSilentTurn } from "@openbot/contracts/ipc";

const CHECK_INTERVAL_MS = 5_000;
const SHORTEST_CHECK_INTERVAL_MS = 50;
const SLEEP_GAP_INTERVALS = 4;

export interface SilentTurnCandidate {
  agentId: string;
  turnId: string;
  since: number;
  noticeAfterMs: number;
  retry: boolean;
}

export interface SilentTurnSources {
  candidates(): SilentTurnCandidate[];
  running(): boolean;
  changed(): void;
  noticeAfterMs?: number | undefined;
}

export class SilentTurns {
  readonly #sources: SilentTurnSources;
  readonly #intervalMs: number;
  #timer: NodeJS.Timeout | null = null;
  #checkedAt = 0;
  #awakeSince = 0;
  #announced = "[]";

  constructor(sources: SilentTurnSources) {
    this.#sources = sources;
    this.#intervalMs =
      sources.noticeAfterMs === undefined
        ? CHECK_INTERVAL_MS
        : Math.min(CHECK_INTERVAL_MS, Math.max(SHORTEST_CHECK_INTERVAL_MS, Math.round(sources.noticeAfterMs / 4)));
  }

  watch(): void {
    if (this.#timer) return;
    this.#checkedAt = Date.now();
    this.#timer = setInterval(() => this.#check(), this.#intervalMs);
    this.#timer.unref();
  }

  current(): AgentRuntimeSilentTurn[] {
    const now = Date.now();
    return this.#sources
      .candidates()
      .filter(
        ({ since, noticeAfterMs }) =>
          now - Math.max(since, this.#awakeSince) >= (this.#sources.noticeAfterMs ?? noticeAfterMs),
      )
      .map(({ agentId, turnId, since, retry }) => ({ agentId, turnId, since, retry }));
  }

  dispose(): void {
    if (this.#timer) clearInterval(this.#timer);
    this.#timer = null;
    this.#announced = "[]";
  }

  #check(): void {
    const now = Date.now();
    if (now - this.#checkedAt > this.#intervalMs * SLEEP_GAP_INTERVALS) this.#awakeSince = now;
    this.#checkedAt = now;
    const current = JSON.stringify(this.current());
    if (current !== this.#announced) {
      this.#announced = current;
      this.#sources.changed();
    }
    if (!this.#sources.running()) this.dispose();
  }
}
