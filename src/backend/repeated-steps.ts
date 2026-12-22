import { isString } from "@openbot/contracts/runtime-values";
import { isRecord } from "./protocol";

export type RepeatedStepStop = "error.agent.toolLoopStopped" | "error.agent.repeatedStepStopped";

export interface RepeatedStep {
  readonly id: string;
  readonly key: string;
  readonly output: string;
  readonly failed: boolean;
}

const REPEATED_TOOL_FAILURES = 5;

export const REPEATED_STEPS = 8;

const REPEATED_STEP_CYCLE = 3;

const WAITING_TOOL = /(?:^|[^a-z])(?:sleep|wait|waiting|poll|polling|status)(?:[^a-z]|$)/iu;

const WAITING_COMMAND = /(?:^|[^a-z])(?:sleep|wait|poll)(?:[^a-z]|$)/iu;

const TOOL_IDENTIFIER = /^[\w-]+$/u;

export function waitsOrPolls(name: unknown, args: unknown): boolean {
  const tool = isString(name) ? name : "";
  const command = isRecord(args) && isString(args.command) ? args.command : "";
  return (TOOL_IDENTIFIER.test(tool) && WAITING_TOOL.test(tool)) || WAITING_COMMAND.test(command);
}

export function repeatedStepKey(name: unknown, args: unknown, output: string): string {
  return JSON.stringify([name, args ?? null, output]);
}

export function withRepeatedStep(steps: readonly RepeatedStep[], step: RepeatedStep): RepeatedStep[] {
  return [...steps, step].slice(-REPEATED_STEPS * REPEATED_STEP_CYCLE);
}

function repeatsCycle(steps: readonly RepeatedStep[], period: number): boolean {
  return steps.every((step, index) => index < period || step.key === steps[index - period]?.key);
}

export function repeatsSteps(steps: readonly RepeatedStep[]): RepeatedStepStop | null {
  for (let period = 1; period <= REPEATED_STEP_CYCLE; period += 1) {
    const failures = steps.slice(-period * REPEATED_TOOL_FAILURES);
    if (
      failures.length === period * REPEATED_TOOL_FAILURES &&
      failures.every((step) => step.failed) &&
      repeatsCycle(failures, period)
    )
      return "error.agent.toolLoopStopped";
    const repeated = steps.slice(-period * REPEATED_STEPS);
    if (repeated.length === period * REPEATED_STEPS && repeatsCycle(repeated, period))
      return "error.agent.repeatedStepStopped";
  }
  return null;
}
