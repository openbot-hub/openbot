import type { ChatChartRow } from "./chat-chart";

export type ViolinPoint = Readonly<{ value: number; width: number }>;

export type ViolinSummary = Readonly<{
  label: string;
  column: number;
  samples: readonly number[];
  low: number;
  from: number;
  median: number;
  to: number;
  high: number;
  outline: readonly ViolinPoint[];
}>;

const OUTLINE_STEPS = 56;
const TAIL_BANDWIDTHS = 2;
export const MIN_VIOLIN_SAMPLES = 5;

function quantile(sorted: readonly number[], share: number): number {
  const position = (sorted.length - 1) * share;
  const low = Math.floor(position);
  const from = sorted[low] ?? 0;
  const to = sorted[Math.ceil(position)] ?? from;
  return from + (to - from) * (position - low);
}

function bandwidth(samples: readonly number[], spread: number): number {
  const mean = samples.reduce((sum, value) => sum + value, 0) / samples.length;
  const deviation = Math.sqrt(samples.reduce((sum, value) => sum + (value - mean) ** 2, 0) / samples.length);
  const scale = spread > 0 ? Math.min(deviation, spread / 1.34) : deviation;
  if (scale <= 0) return Math.max(Math.abs(mean) * 0.01, 0.01);
  return 0.9 * scale * samples.length ** -0.2;
}

function outline(samples: readonly number[], spread: number, floor: number): ViolinPoint[] {
  const width = bandwidth(samples, spread);
  const low = Math.max(floor, (samples[0] ?? 0) - width * TAIL_BANDWIDTHS);
  const high = (samples.at(-1) ?? 0) + width * TAIL_BANDWIDTHS;
  const points = Array.from({ length: OUTLINE_STEPS + 1 }, (_, step) => {
    const value = low + ((high - low) * step) / OUTLINE_STEPS;
    return { value, width: samples.reduce((sum, sample) => sum + Math.exp(-0.5 * ((value - sample) / width) ** 2), 0) };
  });
  const widest = Math.max(...points.map((point) => point.width));
  return points.map((point) => ({ value: point.value, width: widest > 0 ? point.width / widest : 0 }));
}

export function violinSummaries(columns: readonly string[], rows: readonly ChatChartRow[]): ViolinSummary[] {
  const samples = columns.slice(1).map((label, index) => ({
    label,
    column: index,
    sorted: rows
      .flatMap((row) => {
        const value = row[index + 1];
        return typeof value === "number" ? [value] : [];
      })
      .toSorted((a, b) => a - b),
  }));
  const filled = samples.filter(({ sorted }) => sorted.length > 0);
  const positive = filled.every(({ sorted }) => (sorted[0] ?? 0) >= 0);
  return filled.map(({ label, column, sorted }) => {
    const from = quantile(sorted, 0.25);
    const to = quantile(sorted, 0.75);
    return {
      label,
      column,
      samples: sorted,
      low: sorted[0] ?? 0,
      from,
      median: quantile(sorted, 0.5),
      to,
      high: sorted.at(-1) ?? 0,
      outline: outline(sorted, to - from, positive ? 0 : Number.NEGATIVE_INFINITY),
    };
  });
}
