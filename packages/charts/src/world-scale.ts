import type { CountryValue } from "./world-countries";

const WEAKEST_TINT = 20;
const TINT_RANGE = 74;
const CLOSE_VALUES = 0.5;

export type WorldScale = Readonly<{
  low: number;
  middle: number;
  high: number;
  position: (value: number) => number;
  fill: (value: number) => string;
  gradient: string;
}>;

function tinted(color: string, strength: number): string {
  return `color-mix(in oklab, ${color} ${(WEAKEST_TINT + TINT_RANGE * strength).toFixed(1)}%, var(--chart-map-base))`;
}

export function worldScale(known: readonly CountryValue[], color: string): WorldScale {
  const high = known[0]?.value ?? 0;
  const smallest = known.at(-1)?.value ?? 0;
  if (smallest < 0) {
    const reach = Math.max(Math.abs(high), Math.abs(smallest));
    const tone = (share: number) =>
      tinted(share < 0 ? "var(--chart-negative)" : "var(--chart-positive)", Math.sqrt(Math.abs(share)));
    return {
      low: -reach,
      middle: 0,
      high: reach,
      position: (value) => (value / reach + 1) / 2,
      fill: (value) => tone(value / reach),
      gradient: `linear-gradient(to right, ${[-1, -0.5, -0.08, 0.08, 0.5, 1].map(tone).join(", ")})`,
    };
  }
  const isClose = known.length > 1 && smallest > high * CLOSE_VALUES && smallest < high;
  const low = isClose ? smallest : 0;
  const share = (value: number) => {
    const part = high > low ? Math.min(1, Math.max(0, (value - low) / (high - low))) : 1;
    return isClose ? part : Math.sqrt(part);
  };
  return {
    low,
    middle: low + (high - low) * (isClose ? 0.5 : 0.25),
    high,
    position: share,
    fill: (value) => tinted(color, share(value)),
    gradient: `linear-gradient(to right in oklab, ${tinted(color, 0)}, ${tinted(color, 1)})`,
  };
}
