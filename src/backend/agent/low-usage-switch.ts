import {
  type AccountUsageWindow,
  type AgentModelChoice,
  type AgentSummary,
  sameAgentModelChoice,
} from "@openbot/contracts/ipc";
import type { AgentProvider } from "../agent-client";

export const LOW_USAGE_RETURN_CAUSE = "low-usage";

export type UsageLeft = "enough" | "low" | "reading" | "unknown";

export interface LowUsageSwitchHooks {
  accounts(agent: AgentSummary, choice: AgentModelChoice): readonly AgentModelChoice[];
  windows(choice: AgentModelChoice): readonly AccountUsageWindow[] | null;
  readWhenStale(provider: AgentProvider): void;
  reading(provider: AgentProvider): boolean;
}

export class LowUsageSwitch {
  readonly #hooks: LowUsageSwitchHooks;
  readonly #chosen = new Map<string, AgentModelChoice>();

  constructor(hooks: LowUsageSwitchHooks) {
    this.#hooks = hooks;
  }

  refresh(agent: AgentSummary): void {
    if (switchPercent(agent) !== undefined) this.#hooks.readWhenStale((agent.usageLimitReturn ?? agent).provider);
  }

  left(agent: AgentSummary, choice: AgentModelChoice): UsageLeft {
    const percent = switchPercent(agent);
    if (percent === undefined) return "enough";
    const accounts = this.#hooks.accounts(agent, choice).map((account) => this.#hooks.windows(account));
    if (accounts.some((windows) => windows !== null && !isLow(windows, percent))) return "enough";
    if (accounts.every((windows) => windows !== null)) return "low";
    return this.#hooks.reading(choice.provider) ? "reading" : "unknown";
  }

  leaves(agent: AgentSummary, current: AgentModelChoice): boolean {
    const left = this.left(agent, current);
    if (left === "enough") this.#chosen.delete(agent.id);
    const chosen = this.#chosen.get(agent.id);
    return left === "low" && !(chosen && sameAgentModelChoice(chosen, current));
  }

  chosen(agent: AgentSummary, choice: AgentModelChoice): void {
    if (this.left(agent, choice) === "low") this.#chosen.set(agent.id, choice);
    else this.#chosen.delete(agent.id);
  }
}

function switchPercent(agent: AgentSummary): number | undefined {
  return agent.backupModels?.automatic ? agent.backupModels.switchAtPercentLeft : undefined;
}

function isLow(windows: readonly AccountUsageWindow[], percent: number): boolean {
  const now = Date.now() / 1_000;
  return windows.some(
    ({ usedPercent, resetsAt }) => 100 - usedPercent <= percent && (resetsAt === null || resetsAt > now),
  );
}
