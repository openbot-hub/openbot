import { createEffect, createSignal, onCleanup, untrack } from "solid-js";

const ROWS_PER_FRAME = 5;
const REPORT_GROWTH = 4;

export function createSearchedRows(options: { matching: () => readonly string[]; onDrawn: () => void }) {
  const [drawn, setDrawn] = createSignal<ReadonlySet<string>>(new Set());
  let frame: number | undefined;
  let reported = 0;

  function drawMore(): void {
    frame = undefined;
    const matching = untrack(options.matching);
    const before = untrack(drawn);
    if (matching.length === 0 && before.size === 0) return;
    const next = new Set(matching.filter((id) => before.has(id)));
    const missing = matching.filter((id) => !next.has(id));
    for (const id of missing.slice(0, ROWS_PER_FRAME)) next.add(id);
    setDrawn(next);
    const complete = missing.length <= ROWS_PER_FRAME;
    if (!complete) frame = requestAnimationFrame(drawMore);
    if (!complete && next.size < reported * REPORT_GROWTH) return;
    reported = complete ? 0 : next.size;
    options.onDrawn();
  }

  createEffect(options.matching, () => {
    if (frame !== undefined) cancelAnimationFrame(frame);
    reported = 0;
    drawMore();
  });
  onCleanup(() => {
    if (frame !== undefined) cancelAnimationFrame(frame);
  });

  return drawn;
}
