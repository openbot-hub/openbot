export const ROLLOUT_STEPS = [10, 20, 50, 100] as const;
const FIRST_STEP = 10;
const HIGHEST_FIRST_STEP = 50;

export function nextRolloutStep(percentage: number): number | null {
  if (percentage === 0) return null;
  return ROLLOUT_STEPS.find((step) => step > percentage) ?? null;
}

export function firstPercentageAfter(previous: { version: string; percentage: number }, changes: readonly string[]) {
  if (previous.percentage > 0) return FIRST_STEP;
  const reached = changes.flatMap((change) => {
    const match = /^(?:Publish|Rollout) v(\d+\.\d+\.\d+) to (\d{1,3})%$/u.exec(change);
    return match?.[1] === previous.version ? [Number(match[2])] : [];
  });
  return Math.min(HIGHEST_FIRST_STEP, Math.max(FIRST_STEP, ...reached));
}
