export const ROLLOUT_STEPS = [10, 20, 50, 100] as const;
const FIRST_STEP = 10;
const LAST_AUTOMATIC_STEP = 50;

export function nextRolloutStep(percentage: number): number | null {
  if (percentage === 0) return null;
  return ROLLOUT_STEPS.find((step) => step > percentage) ?? null;
}

export function isAutomaticStep(percentage: number): boolean {
  return percentage <= LAST_AUTOMATIC_STEP;
}

export function firstPercentageAfter(previous: { version: string; percentage: number }, runTitles: readonly string[]) {
  if (previous.percentage > 0) return FIRST_STEP;
  const reached = runTitles.flatMap((title) => {
    const match = /^Rollout v(\d+\.\d+\.\d+) to (\d{1,3})%$/u.exec(title);
    return match?.[1] === previous.version ? [Number(match[2])] : [];
  });
  return Math.min(LAST_AUTOMATIC_STEP, Math.max(FIRST_STEP, ...reached));
}
