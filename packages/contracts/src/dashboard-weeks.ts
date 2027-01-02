const DAY_MS = 86_400_000;
const WEEK_MS = 7 * DAY_MS;
const FIRST_MONDAY_MS = Date.UTC(1970, 0, 5);
const WEEK_PATTERN = /^(19\d{2}|[2-9]\d{3})-W(0[1-9]|[1-4]\d|5[0-3])$/u;

function weekIndexAt(utcMs: number): number {
  return Math.floor((utcMs - FIRST_MONDAY_MS) / WEEK_MS);
}

function thursdayOf(index: number): Date {
  return new Date(dashboardWeekStart(index) + 3 * DAY_MS);
}

export const MIN_DASHBOARD_WEEK = weekIndexAt(Date.UTC(1900, 0, 4));
export const MAX_DASHBOARD_WEEK = weekIndexAt(Date.UTC(9999, 11, 28));

export function dashboardWeekStart(index: number): number {
  return FIRST_MONDAY_MS + index * WEEK_MS;
}

export function dashboardWeekEnd(index: number): number {
  return dashboardWeekStart(index + 1) - 1;
}

export function dashboardWeekOfDay(year: number, month: number, day: number): number {
  return weekIndexAt(Date.UTC(year, month - 1, day));
}

export function dashboardWeekAt(index: number): string {
  const year = thursdayOf(index).getUTCFullYear();
  const week = index - dashboardWeekOfDay(year, 1, 4) + 1;
  return `${year}-W${String(week).padStart(2, "0")}`;
}

export function dashboardWeekIndex(value: string): number | null {
  const match = WEEK_PATTERN.exec(value);
  if (!match?.[1] || !match[2]) return null;
  const index = dashboardWeekOfDay(Number(match[1]), 1, 4) + Number(match[2]) - 1;
  return dashboardWeekAt(index) === value ? index : null;
}

export function dashboardWeekMonth(index: number): { year: number; month: number } {
  const thursday = thursdayOf(index);
  return { year: thursday.getUTCFullYear(), month: thursday.getUTCMonth() + 1 };
}

export function dashboardWeekInYear(index: number, year: number): number {
  const week = index - dashboardWeekOfDay(dashboardWeekMonth(index).year, 1, 4);
  return Math.min(dashboardWeekOfDay(year, 12, 28), dashboardWeekOfDay(year, 1, 4) + week);
}
