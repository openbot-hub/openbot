import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";

export type ExecutionBudgetStop = "steps" | "input" | "cost" | "time";

export interface ExecutionBudgetState {
  steps: number;
  inputTokens: number;
  costUsd: number;
}

export interface ExecutionBudgetLimits {
  steps: number;
  inputTokens: number;
  costUsd: number;
  elapsedMs: number;
}

export interface ExecutionBudgetSnapshot extends ExecutionBudgetState {
  readonly stop: ExecutionBudgetStop | null;
  readonly limit: number;
}

export const DEFAULT_EXECUTION_BUDGET: ExecutionBudgetLimits = {
  steps: 20,
  inputTokens: 1_000_000,
  costUsd: 0.25,
  elapsedMs: 10 * 60_000,
};

export class ExecutionBudget {
  readonly #startedAtMs: number;
  readonly #limits: ExecutionBudgetLimits;
  readonly #now: () => number;
  readonly #state: ExecutionBudgetState = { steps: 0, inputTokens: 0, costUsd: 0 };
  readonly #costAtStart: number | null;

  constructor(limits: ExecutionBudgetLimits, now: () => number = Date.now, costAtStart: number | null = 0) {
    this.#limits = limits;
    this.#now = now;
    this.#startedAtMs = now();
    this.#costAtStart = costAtStart;
  }

  step(): ExecutionBudgetSnapshot {
    this.#state.steps += 1;
    return this.snapshot();
  }

  usage(inputTokens: number, costUsd = 0): ExecutionBudgetSnapshot {
    this.#state.inputTokens += inputTokens;
    this.#state.costUsd += costUsd;
    return this.snapshot();
  }

  totals(inputTokens: number, costUsd: number | null): ExecutionBudgetSnapshot {
    this.#state.inputTokens = Math.max(this.#state.inputTokens, inputTokens);
    if (costUsd !== null) this.#state.costUsd = Math.max(this.#state.costUsd, costUsd);
    return this.snapshot();
  }

  snapshot(): ExecutionBudgetSnapshot {
    const checks: readonly [ExecutionBudgetStop, number, number][] = [
      ["steps", this.#state.steps, this.#limits.steps],
      ["input", this.#state.inputTokens, this.#limits.inputTokens],
      ["cost", this.#state.costUsd, this.#limits.costUsd],
      ["time", this.#now() - this.#startedAtMs, this.#limits.elapsedMs],
    ];
    const reached = checks.find(([, used, limit]) => used >= limit);
    return { ...this.#state, stop: reached?.[0] ?? null, limit: reached?.[2] ?? 0 };
  }

  sessionCost(costUsd: number | null): number | null {
    return costUsd === null || this.#costAtStart === null ? null : Math.max(0, costUsd - this.#costAtStart);
  }

  remainingMs(): number {
    return Math.max(0, this.#limits.elapsedMs - (this.#now() - this.#startedAtMs));
  }
}

export function executionBudgetFailure(provider: string, snapshot: ExecutionBudgetSnapshot): string {
  const limit = snapshot.limit;
  switch (snapshot.stop) {
    case "steps":
      return sourceText("error.agent.executionBudgetSteps", { provider, limit });
    case "input":
      return sourceText("error.agent.executionBudgetInput", { provider, limit });
    case "cost":
      return sourceText("error.agent.executionBudgetCost", { provider, limit });
    case "time":
      return sourceText("error.agent.executionBudgetTime", {
        provider,
        minutes: Math.max(1, Math.round(limit / 60_000)),
      });
    case null:
      throw new Error("No execution budget limit was reached.");
  }
}

export function piUsageDelta(usage: DynamicRecord | null): Pick<ExecutionBudgetState, "inputTokens" | "costUsd"> {
  const cost = usage?.cost;
  const total = typeof cost === "object" && cost !== null && "total" in cost ? cost.total : undefined;
  return {
    inputTokens: nonNegative(usage?.input) + nonNegative(usage?.cacheRead) + nonNegative(usage?.cacheWrite),
    costUsd: nonNegative(total),
  };
}

export function openCodeUsageDelta(usage: DynamicRecord): number {
  return nonNegative(usage.inputTokens) + nonNegative(usage.cachedReadTokens) + nonNegative(usage.cachedWriteTokens);
}

function nonNegative(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : 0;
}
