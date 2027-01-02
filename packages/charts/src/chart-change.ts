import { useChartFormat } from "./chart-format";
import type { ChartValueFormat } from "./chart-types";

export const POSITIVE_COLOR = "var(--chart-positive)";
export const NEGATIVE_COLOR = "var(--chart-negative)";

const MINUS = "\u2212";

export function signColor(value: number): string {
  return value < 0 ? NEGATIVE_COLOR : POSITIVE_COLOR;
}

export function valueChange(from: number, to: number): number {
  return Number((to - from).toPrecision(12));
}

export function useChangeText(): (from: number, to: number, formatValue: ChartValueFormat) => string {
  const { formatPreciseShare } = useChartFormat();
  return (from, to, formatValue) => {
    const change = valueChange(from, to);
    const sign = change > 0 ? "+" : change < 0 ? MINUS : "";
    const amount = `${sign}${formatValue(Math.abs(change))}`;
    return from > 0 ? `${amount} (${sign}${formatPreciseShare(Math.abs(change) / from)})` : amount;
  };
}
