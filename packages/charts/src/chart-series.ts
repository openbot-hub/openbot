import { createMemo, createSignal } from "solid-js";
import { seriesColor } from "./chart-parts";
import type { ChartSeries } from "./chart-types";

export type ShownSeries = Readonly<{ key: string; label: string; color: string; index: number }>;

export type SeriesState = ReturnType<typeof createSeriesState>;

export function createSeriesState(series: () => readonly ChartSeries[]) {
  const [hidden, setHidden] = createSignal<readonly string[]>([]);
  const [focused, setFocused] = createSignal<string | null>(null);

  const all = createMemo((): ShownSeries[] =>
    series().map((entry, index) => ({ key: entry.key, label: entry.label, color: seriesColor(entry, index), index })),
  );
  const effectiveHidden = createMemo(() => {
    const keys = new Set(all().map((entry) => entry.key));
    const pruned = hidden().filter((item) => keys.has(item));
    return pruned.length >= all().length ? [] : pruned;
  });
  const visible = createMemo(() => all().filter((entry) => !effectiveHidden().includes(entry.key)));
  const isHidden = (key: string) => effectiveHidden().includes(key);

  const toggle = (key: string) => {
    const current = effectiveHidden();
    if (current.includes(key)) {
      setHidden(current.filter((item) => item !== key));
      return;
    }
    if (visible().length <= 1) return;
    setHidden([...current, key]);
    if (focused() === key) setFocused(null);
  };

  return {
    all,
    visible,
    isHidden,
    toggle,
    focus: (key: string | null) => setFocused(key),
    isDimmed: (key: string) => {
      const current = focused();
      return current !== null && current !== key && !isHidden(current);
    },
  };
}
