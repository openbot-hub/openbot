import { type CountryValues, countryValues } from "@openbot/charts/world-countries";
import {
  countryCenter,
  isPointCountry,
  isRegion,
  labelPlace,
  placePoint,
  regionProjection,
  shapeWriter,
  worldLands,
  worldProjection,
} from "@openbot/charts/world-map";
import { worldScale } from "@openbot/charts/world-scale";
import { type SunburstNode, sunburstNodes } from "@openbot/contracts/chart-sunburst";
import { insetTreemapBox, type TreemapBox, treemapBoxes, treemapGroups } from "@openbot/contracts/chart-treemap";
import { violinSummaries } from "@openbot/contracts/chart-violin";
import {
  CHAT_CHART_MAX_SERIES,
  type ChatChartCell,
  type ChatChartSpec,
  chatChartHeading,
  chatChartReferences,
  chatChartRowNote,
  chatChartViewSpec,
  parseChatChart,
} from "@openbot/contracts/chat-chart";

const WIDTH = 800;
const PLOT_HEIGHT = 220;
const PAD_TOP = 12;
const PAD_BOTTOM = 28;
const LABEL_CHARACTER_WIDTH = 6.6;
const MAX_X_LABELS = 12;
const HORIZONTAL_ROW = 26;
const TREEMAP_HEIGHT = 320;
const MAX_HORIZONTAL_LABEL = 160;
const MAP_HEIGHT = 400;
const MAP_LABEL_HEIGHT = 12;
const MAP_LISTED_COUNTRIES = 8;
const SUNBURST_SIZE = 360;
const SUNBURST_HOLE = 62;
const SUNBURST_LABEL_HEIGHT = 13;
const VIOLIN_MAX_HALF_WIDTH = 56;

export const STATIC_CHART_STYLE = `
.figure { margin: 0; position: relative; font-variant-numeric: tabular-nums; }
.figure + .figure { margin-top: 20px; }
.figure figcaption { font-weight: 600; margin-bottom: 8px; }
.chart-view + .chart-view { margin-top: 16px; }
.chart-view-title { margin: 0 0 6px; font-size: 13px; font-weight: 600; color: var(--muted-foreground); }
.figure svg { direction: ltr; display: block; width: 100%; max-width: 960px; height: auto; overflow: visible; }
.figure text { fill: var(--muted-foreground); font-size: 11px; font-family: var(--font-sans); }
.figure .grid-line { stroke: var(--line); stroke-dasharray: 4 4; }
.figure .base { stroke: var(--muted-foreground); stroke-opacity: 0.45; }
.s1 { --c: var(--chart-1); } .s2 { --c: var(--chart-2); } .s3 { --c: var(--chart-3); }
.s4 { --c: var(--chart-4); } .s5 { --c: var(--chart-5); } .s6 { --c: var(--chart-6); }
.s7 { --c: var(--chart-7); } .s8 { --c: var(--chart-8); }
.s-other { --c: var(--chart-other); }
.figure .bar, .figure .dot { fill: var(--c); }
.figure .ring { fill: none; stroke: var(--c); stroke-width: 30; }
.figure .dot { fill-opacity: 0.8; }
.figure .line { fill: none; stroke: var(--c); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
.figure .line.outline { stroke: var(--card); stroke-width: 4; }
.figure .forecast, .figure .guide { stroke-dasharray: 5 4; }
.figure .guide { stroke: var(--muted-foreground); fill: none; }
.figure .range { fill: var(--muted-foreground); fill-opacity: 0.1; }
.figure .increase { --c: var(--good); }
.figure .decrease { --c: var(--bad); }
.figure .reference { --c: var(--muted-foreground); }
.figure .reference .line { stroke-width: 1.5; stroke-dasharray: 5 4; }
.figure .gap { fill: var(--c); fill-opacity: 0.22; }
.figure .goal { fill: none; stroke: var(--ink); stroke-width: 2.5; stroke-linecap: round; }
.figure .goal.outline { stroke: var(--card); stroke-width: 5.5; }
.figure .cell { fill: var(--c); }
.figure .cell-name { fill: var(--ink); font-weight: 600; }
.figure .cell-value { fill: var(--ink); fill-opacity: 0.8; }
.figure .slice { fill: var(--c); stroke: var(--card); stroke-width: 1.5; }
.figure .slice-name { fill: var(--ink); font-weight: 500; }
.figure .land { fill: var(--muted-foreground); fill-opacity: 0.16; stroke: var(--card); stroke-width: 0.6; }
.figure .country { fill: var(--c); stroke: var(--card); stroke-width: 0.6; }
.figure .country-value { fill: var(--ink); font-weight: 600; stroke: var(--card); stroke-width: 3; stroke-linejoin: round; paint-order: stroke; }
.figure .violin { fill: var(--c); fill-opacity: 0.24; stroke: var(--c); stroke-width: 1.5; }
.figure .middle { stroke: var(--c); stroke-width: 7; stroke-linecap: round; }
.figure .median { fill: var(--card); stroke: var(--c); stroke-width: 2; }
.figure .whisker { fill: none; stroke: var(--c); stroke-width: 1.5; }
.figure .box { fill: var(--c); fill-opacity: 0.2; stroke: var(--c); }
.figure .area { fill: var(--c); fill-opacity: 0.14; }
.figure .track { fill: none; stroke: var(--line); stroke-width: 18; }
.figure .meter { fill: none; stroke: var(--c); stroke-width: 18; stroke-linecap: round; }
.figure .total { fill: var(--ink); font-size: 22px; font-weight: 600; }
.figure .value { fill: var(--ink); font-size: 12px; }
.legend { list-style: none; display: flex; flex-wrap: wrap; gap: 6px 14px; padding: 0; margin: 10px 0 0; font-size: 13px; color: var(--muted-foreground); }
.legend li { display: flex; align-items: center; gap: 6px; min-width: 0; margin: 0; }
.legend i { width: 10px; height: 10px; border-radius: 50%; background: var(--c); flex: none; }
.legend .goal-key { --c: var(--ink); }
.legend .goal-key i, .legend .reference i { height: 3px; border-radius: 1px; }
.legend b { color: var(--ink); font-weight: 600; margin-inline-start: auto; padding-inline-start: 12px; }
.pie { display: flex; flex-wrap: wrap; align-items: center; gap: 16px 28px; }
.pie svg { width: 200px; max-width: 100%; flex: none; }
.pie.sunburst svg { width: 360px; }
.pie .legend { flex: 0 1 360px; flex-direction: column; flex-wrap: nowrap; margin: 0; }
.legend.places { gap: 6px 22px; }
.legend.places b { margin: 0; padding: 0; }
.chart-data { position: absolute; inset-block-start: 0; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
@media (max-width: 600px) {
  .chart-art.scaled { display: none; }
  .chart-art.scaled + .chart-data { position: static; width: 100%; height: auto; overflow: visible; clip-path: none; white-space: normal; }
}
`;

function escapeText(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

const compactNumber = new Intl.NumberFormat(undefined, { notation: "compact", maximumFractionDigits: 1 });
const fullNumber = new Intl.NumberFormat(undefined, { maximumSignificantDigits: 15 });

function withUnit(text: string, unit: string): string {
  return unit === "" ? text : `${text} ${unit}`;
}

function round(value: number): number {
  return Math.round(value * 10) / 10;
}

function seriesClass(index: number): string {
  return index < CHAT_CHART_MAX_SERIES ? `s${index + 1}` : "s-other";
}

function cellText(cell: ChatChartCell | undefined): string {
  if (cell === null || cell === undefined) return "";
  return typeof cell === "number" ? fullNumber.format(cell) : cell;
}

function numberCell(cell: ChatChartCell | undefined): number | null {
  return typeof cell === "number" && Number.isFinite(cell) ? cell : null;
}

function tooltip(text: string): string {
  return `<title>${escapeText(text)}</title>`;
}

function niceStep(range: number, count: number): number {
  const raw = range / count;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const factor = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  return factor * magnitude;
}

type ValueScale = Readonly<{ ticks: readonly number[]; min: number; max: number }>;

function valueScale(values: readonly number[], includeZero: boolean): ValueScale {
  const finite = values.filter((value) => Number.isFinite(value));
  let low = Math.min(...finite, ...(includeZero ? [0] : []));
  let high = Math.max(...finite, ...(includeZero ? [0] : []));
  if (!Number.isFinite(low) || !Number.isFinite(high)) {
    low = 0;
    high = 1;
  }
  if (low === high) high = low + Math.max(1, Math.abs(low));
  const step = niceStep(high - low, 4);
  const min = Math.floor(low / step) * step;
  const max = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  const count = Math.round((max - min) / step);
  if (!Number.isFinite(count) || count < 1 || count > 12 || min + step === min)
    return { ticks: [low, high], min: low, max: high };
  for (let index = 0; index <= count; index += 1) ticks.push(Number((min + index * step).toPrecision(15)));
  return { ticks, min, max };
}

function labelWidth(labels: readonly string[]): number {
  return Math.max(
    0,
    ...labels.map((label) =>
      Array.from(label).reduce((sum, char) => sum + (char.charCodeAt(0) > 255 ? 11 : LABEL_CHARACTER_WIDTH), 0),
    ),
  );
}

function shownLabelIndexes(count: number, room: number, widest: number): Set<number> {
  const fit = Math.max(2, Math.min(MAX_X_LABELS, Math.floor(room / (widest + 12))));
  if (count <= fit) return new Set(Array.from({ length: count }, (_, index) => index));
  const step = (count - 1) / (fit - 1);
  return new Set(Array.from({ length: fit }, (_, index) => Math.round(index * step)));
}

function svgOpen(height: number): string {
  return `<svg viewBox="0 0 ${WIDTH} ${round(height)}" aria-hidden="true">`;
}

function pointName(label: string, series: string): string {
  return series === "" ? label : `${label} · ${series}`;
}

function legend(names: readonly string[], lastClass?: string): string {
  if (names.length < 2 || names.every((name) => name === "")) return "";
  const items = names.map(
    (name, index) =>
      `<li class="${lastClass && index === names.length - 1 ? lastClass : seriesClass(index)}"><i></i>${escapeText(name)}</li>`,
  );
  return `<ul class="legend">${items.join("")}</ul>`;
}

function yAxis(scale: ValueScale, left: number, right: number, y: (value: number) => number, unit: string): string {
  return scale.ticks
    .map((tick) => {
      const position = round(y(tick));
      const text = escapeText(withUnit(compactNumber.format(tick), tick === scale.max ? unit : ""));
      const lineClass = tick === 0 ? "base" : "grid-line";
      return `<line class="${lineClass}" x1="${left}" x2="${right}" y1="${position}" y2="${position}"/><text x="${left - 6}" y="${position}" dy="0.32em" text-anchor="end">${text}</text>`;
    })
    .join("");
}

function xLabels(labels: readonly string[], x: (index: number) => number, left: number, right: number): string {
  const shown = shownLabelIndexes(labels.length, right - left, labelWidth(labels));
  const baseline = PAD_TOP + PLOT_HEIGHT + 18;
  return labels
    .map((label, index) => {
      if (!shown.has(index)) return "";
      const anchor =
        labels.length > 1 && index === 0
          ? "start"
          : index === labels.length - 1 && labels.length > 1
            ? "end"
            : "middle";
      const position = labels.length === 1 ? (left + right) / 2 : x(index);
      return `<text x="${round(position)}" y="${baseline}" text-anchor="${anchor}">${escapeText(label)}</text>`;
    })
    .join("");
}

function categoryLayout(spec: ChatChartSpec) {
  const labels = spec.rows.map((row) => cellText(row[0]));
  const series = spec.columns.slice(1);
  const values = spec.rows.map((row) => series.map((_, index) => numberCell(row[index + 1])));
  return { labels, series, values };
}

function plotLeft(scale: ValueScale, unit: string): number {
  const widest = Math.max(...scale.ticks.map((tick) => withUnit(compactNumber.format(tick), unit).length));
  return Math.ceil(widest * LABEL_CHARACTER_WIDTH) + 12;
}

function referenceValues(spec: ChatChartSpec): number[] {
  return [...(spec.target ? [spec.target.value] : []), ...(spec.range ? [spec.range.from, spec.range.to] : [])];
}

type Position = (value: number) => number;

function guides(spec: ChatChartSpec, left: number, right: number, x: Position, y: Position): string {
  const shapes: string[] = [];
  if (spec.range) {
    const top = y(spec.range.to);
    shapes.push(
      `<rect class="range" x="${left}" y="${round(top)}" width="${right - left}" height="${round(y(spec.range.from) - top)}"/>`,
    );
  }
  if (spec.target) shapes.push(`<path class="guide" d="M${left} ${round(y(spec.target.value))}H${right}"/>`);
  for (const { row } of spec.markers ?? []) {
    shapes.push(`<path class="guide" d="M${round(x(row))} ${PAD_TOP}v${PLOT_HEIGHT}"/>`);
  }
  return shapes.join("");
}

type PlotPoint = { index: number; value: number; floor: number };

function lineShapes(
  spec: ChatChartSpec,
  samples: readonly (PlotPoint | null)[],
  x: Position,
  y: Position,
  kind: "line" | "area" | "band",
): string {
  const runs: PlotPoint[][] = [[]];
  for (const point of samples) {
    const run = runs.at(-1);
    if (!point) {
      if (run?.length) runs.push([]);
      continue;
    }
    const previous = run?.at(-1);
    if (previous && previous.index === spec.forecastAfter) runs.push([previous, point]);
    else run?.push(point);
  }
  const coordinates = (run: PlotPoint[], key: "value" | "floor") =>
    run.flatMap((point, index) => {
      const previous = run[index - 1];
      const column = round(x(point.index));
      const at = `${column},${round(y(point[key]))}`;
      return spec.curve === "step" && previous ? [`${column},${round(y(previous[key]))}`, at] : [at];
    });
  return runs
    .map((run) => {
      const first = run[0];
      if (!first) return "";
      const points = coordinates(run, "value");
      const fill =
        kind === "line"
          ? ""
          : `<polygon class="area" points="${[...points, ...coordinates(run, "floor").reverse()].join(" ")}"/>`;
      if (kind === "band") return fill;
      const projected = spec.forecastAfter !== undefined && (run.at(-1)?.index ?? 0) > spec.forecastAfter;
      if (run.length === 1)
        return `<circle class="dot" r="3" cx="${round(x(first.index))}" cy="${round(y(first.value))}"/>`;
      const path = points.join(" ");
      const line = projected ? "line forecast" : "line";
      const outline =
        spec.plot?.kind === "composed" && spec.plot.marks.includes("bar")
          ? `<polyline class="${line} outline" points="${path}"/>`
          : "";
      return `${fill}${outline}<polyline class="${line}" points="${path}"/>`;
    })
    .join("");
}

function gapShapes(spec: ChatChartSpec, values: readonly (readonly (number | null)[])[], x: Position, y: Position) {
  const plot = spec.plot;
  if (plot?.kind !== "gap") return "";
  const above: string[] = [];
  const below: string[] = [];
  const shape = (points: readonly (readonly [number, number])[]) =>
    `M${points.map(([left, top]) => `${round(left)} ${round(top)}`).join("L")}Z`;
  for (const [index, row] of values.entries()) {
    const next = values[index + 1];
    const [value, plan] = row;
    const [nextValue, nextPlan] = next ?? [];
    if (typeof value !== "number" || typeof plan !== "number") continue;
    if (typeof nextValue !== "number" || typeof nextPlan !== "number") continue;
    const start = x(index);
    const end = x(index + 1);
    const before = value - plan;
    const after = spec.curve === "step" ? before : nextValue - nextPlan;
    const endValue = spec.curve === "step" ? value : nextValue;
    const endPlan = spec.curve === "step" ? plan : nextPlan;
    if (before * after >= 0) {
      if (before === 0 && after === 0) continue;
      (before + after > 0 ? above : below).push(
        shape([
          [start, y(value)],
          [end, y(endValue)],
          [end, y(endPlan)],
          [start, y(plan)],
        ]),
      );
      continue;
    }
    const part = before / (before - after);
    const cross = [start + (end - start) * part, y(value + (nextValue - value) * part)] as const;
    (before > 0 ? above : below).push(shape([[start, y(value)], cross, [start, y(plan)]]));
    (after > 0 ? above : below).push(shape([[end, y(nextValue)], cross, [end, y(nextPlan)]]));
  }
  const [good, bad] = plot.lowerIsBetter ? [below, above] : [above, below];
  return `<g class="increase"><path class="gap" d="${good.join("")}"/></g><g class="decrease"><path class="gap" d="${bad.join("")}"/></g>`;
}

function goalTick(x1: number, y1: number, x2: number, y2: number, tip: string): string {
  const d = `M${round(x1)} ${round(y1)}L${round(x2)} ${round(y2)}`;
  return `<g><path class="goal outline" d="${d}"/><path class="goal" d="${d}"/>${tip}</g>`;
}

function lineChart(spec: ChatChartSpec, area: boolean): string {
  const { labels, series, values } = categoryLayout(spec);
  const stacked = area && spec.stacked;
  const gap = spec.plot?.kind === "gap";
  const totals = values.map((row) => {
    if (!stacked) return row;
    let sum = 0;
    return row.map((value) => {
      sum += value ?? 0;
      return sum;
    });
  });
  const scale = valueScale(
    [...totals.flat().filter((value): value is number => value !== null), ...referenceValues(spec)],
    (area && !gap) || spec.plot?.kind === "profit-loss",
  );
  const left = plotLeft(scale, spec.unit);
  const right = WIDTH - 8;
  const x = (index: number) =>
    labels.length < 2 ? (left + right) / 2 : left + ((right - left) * index) / (labels.length - 1);
  const y = (value: number) => PAD_TOP + PLOT_HEIGHT - ((value - scale.min) / (scale.max - scale.min)) * PLOT_HEIGHT;
  const band =
    spec.plot?.kind === "band"
      ? lineShapes(
          spec,
          values.map(([low, high], index) =>
            typeof low === "number" && typeof high === "number" ? { index, value: high, floor: low } : null,
          ),
          x,
          y,
          "band",
        )
      : "";
  const marks = series
    .map((name, seriesIndex) => {
      const samples = totals.map((row, index) => {
        const value = row[seriesIndex];
        if (typeof value !== "number") return null;
        const floor = stacked && seriesIndex > 0 ? (row[seriesIndex - 1] ?? 0) : 0;
        return { index, value, floor };
      });
      const shapes = lineShapes(spec, samples, x, y, area && !gap ? "area" : "line");
      const tips = values
        .map((row, index) => {
          const value = row[seriesIndex];
          if (value === null || value === undefined || labels.length > 120) return "";
          return `<circle cx="${round(x(index))}" cy="${round(y(totals[index]?.[seriesIndex] ?? value))}" r="6" fill="transparent">${tooltip(`${pointName(labels[index] ?? "", name)}: ${withUnit(fullNumber.format(value), spec.unit)}`)}</circle>`;
        })
        .join("");
      return `<g class="${gap && seriesIndex === 1 ? "reference" : seriesClass(seriesIndex)}">${shapes}${tips}</g>`;
    })
    .join("");
  const height = PAD_TOP + PLOT_HEIGHT + PAD_BOTTOM;
  return `${svgOpen(height)}${yAxis(scale, left, right, y, spec.unit)}${guides(spec, left, right, x, y)}<g class="s1">${band}</g>${gapShapes(spec, values, x, y)}${marks}${xLabels(labels, x, left, right)}</svg>${legend(series, gap ? "reference" : undefined)}`;
}

function lollipop(series: number, x: number, y: number, endX: number, endY: number, tip: string): string {
  return `<g class="${seriesClass(series)}"><path class="line" d="M${round(x)} ${round(y)}L${round(endX)} ${round(endY)}"/><circle class="dot" cx="${round(endX)}" cy="${round(endY)}" r="4">${tip}</circle></g>`;
}

function intervalPlot(spec: ChatChartSpec) {
  const plot = spec.plot;
  return plot?.kind === "waterfall" || plot?.kind === "boxplot" ? plot : undefined;
}

function intervalBars(spec: ChatChartSpec, x: Position, y: Position, width: number): string {
  const plot = intervalPlot(spec);
  if (!plot) return "";
  return plot.intervals
    .map((mark, index) => {
      const center = round(x(index));
      const left = round(center - width / 2);
      const top = round(Math.min(y(mark.from), y(mark.to)));
      const height = Math.max(1, round(Math.abs(y(mark.from) - y(mark.to))));
      const row = spec.rows[index] ?? [];
      const tip = row.flatMap((cell, column) => {
        if (column === 0) return [cellText(cell)];
        if (cell === null) return [];
        const name = spec.columns[column] ?? "";
        const value = withUnit(cellText(cell), spec.unit);
        return [name === "" ? value : `${name}: ${value}`];
      });
      const dimensions = `x="${left}" y="${top}" width="${width}" height="${height}" rx="2"`;
      if ("median" in mark) {
        const cap = round(width / 4);
        const low = round(y(mark.low));
        const high = round(y(mark.high));
        const path = `M${center - cap} ${low}h${cap * 2}M${center} ${low}V${round(y(mark.from))}M${center - cap} ${high}h${cap * 2}M${center} ${high}V${round(y(mark.to))}M${left} ${round(y(mark.median))}h${width}`;
        return `<g class="s1">${tooltip(tip.join(" · "))}<path class="whisker" d="${path}"/><rect class="box" ${dimensions}/></g>`;
      }
      const tone = mark.total ? "s1" : mark.to >= mark.from ? "increase" : "decrease";
      if (!mark.total) tip.push(`${spec.columns[2] ?? ""}: ${withUnit(cellText(mark.to), spec.unit)}`);
      const previous = plot.intervals[index - 1];
      const join =
        previous && round(y(previous.to)) === round(y(mark.total ? mark.to : mark.from))
          ? `<path class="guide" d="M${round(x(index - 1) + width / 2)} ${round(y(previous.to))}H${left}"/>`
          : "";
      return `${join}<rect class="bar ${tone}" ${dimensions}>${tooltip(tip.join(" · "))}</rect>`;
    })
    .join("");
}

function verticalBars(spec: ChatChartSpec): string {
  const { labels, series, values } = categoryLayout(spec);
  const stackEnds = values.map((row) => {
    let up = 0;
    let down = 0;
    return row.map((value) => {
      const amount = value ?? 0;
      const start = amount >= 0 ? up : down;
      if (amount >= 0) up += amount;
      else down += amount;
      return { start, end: start + amount };
    });
  });
  const plot = spec.plot;
  const intervals = intervalPlot(spec) !== undefined;
  const mixed = plot?.kind === "composed" ? plot.marks : undefined;
  const hasGoal = plot?.kind === "target";
  const barIndexes = series.flatMap((_, index) =>
    hasGoal ? (index === 0 ? [index] : []) : !mixed || mixed[index] === "bar" ? [index] : [],
  );
  const extents =
    plot?.kind === "waterfall"
      ? plot.intervals.flatMap((step) => [step.from, step.to])
      : spec.stacked
        ? stackEnds.flat().flatMap((bar) => [bar.start, bar.end])
        : values.flat().filter((value): value is number => value !== null);
  const scale = valueScale([...extents, ...referenceValues(spec)], plot?.kind !== "boxplot");
  const left = plotLeft(scale, spec.unit);
  const right = WIDTH - 8;
  const band = (right - left) / Math.max(1, labels.length);
  const group = band * 0.72;
  const barWidth = spec.stacked ? group : group / Math.max(1, barIndexes.length);
  const x = (index: number) => left + band * index + band / 2;
  const y = (value: number) => PAD_TOP + PLOT_HEIGHT - ((value - scale.min) / (scale.max - scale.min)) * PLOT_HEIGHT;
  const lines =
    mixed
      ?.map((kind, seriesIndex) => {
        if (kind === "bar") return "";
        const samples = values.map((row, index) => {
          const value = row[seriesIndex];
          return typeof value === "number" ? { index, value, floor: 0 } : null;
        });
        return `<g class="${seriesClass(seriesIndex)}">${lineShapes(spec, samples, x, y, kind)}</g>`;
      })
      .join("") ?? "";
  const bars = intervals
    ? intervalBars(spec, x, y, round(Math.min(group, 64)))
    : values
        .flatMap((row, index) =>
          barIndexes.map((seriesIndex, offset) => {
            const value = row[seriesIndex];
            if (value === null || value === undefined) return "";
            const stack = stackEnds[index]?.[seriesIndex];
            const from = spec.stacked && stack ? stack.start : 0;
            const to = spec.stacked && stack ? stack.end : value;
            const top = Math.min(y(from), y(to));
            const height = Math.max(Math.abs(y(from) - y(to)), value === 0 ? 0 : 1);
            const start = spec.stacked ? x(index) - group / 2 : x(index) - group / 2 + barWidth * offset;
            const tip = tooltip(
              `${pointName(labels[index] ?? "", series.length > 1 ? (series[seriesIndex] ?? "") : "")}: ${withUnit(fullNumber.format(value), spec.unit)}`,
            );
            if (plot?.kind === "lollipop")
              return lollipop(seriesIndex, start + barWidth / 2, y(from), start + barWidth / 2, y(to), tip);
            const tone = value < 0 ? "decrease" : "increase";
            return `<rect class="bar ${plot?.kind === "profit-loss" ? tone : seriesClass(seriesIndex)}" x="${round(start)}" y="${round(top)}" width="${round(Math.max(barWidth - 1, 1))}" height="${round(height)}" rx="2">${tip}</rect>`;
          }),
        )
        .join("");
  const goals = hasGoal
    ? values
        .map(([, goal], index) => {
          if (typeof goal !== "number") return "";
          const tip = tooltip(
            `${pointName(labels[index] ?? "", series[1] ?? "")}: ${withUnit(fullNumber.format(goal), spec.unit)}`,
          );
          return goalTick(x(index) - group / 2 - 4, y(goal), x(index) + group / 2 + 4, y(goal), tip);
        })
        .join("")
    : "";
  const height = PAD_TOP + PLOT_HEIGHT + PAD_BOTTOM;
  const shown = shownLabelIndexes(labels.length, right - left, labelWidth(labels));
  const baseline = PAD_TOP + PLOT_HEIGHT + 18;
  const names = labels
    .map((label, index) =>
      shown.has(index)
        ? `<text x="${round(x(index))}" y="${baseline}" text-anchor="middle">${escapeText(label)}</text>`
        : "",
    )
    .join("");
  return `${svgOpen(height)}${yAxis(scale, left, right, y, spec.unit)}${guides(spec, left, right, x, y)}${bars}${goals}${lines}${names}</svg>${intervals ? "" : legend(series, hasGoal ? "goal-key" : undefined)}`;
}

function horizontalBars(spec: ChatChartSpec): string {
  const { labels, series, values } = categoryLayout(spec);
  const totals = values.map((row) =>
    spec.stacked
      ? row.reduce<number>((sum, value) => sum + Math.max(value ?? 0, 0), 0)
      : Math.max(0, ...row.map((value) => value ?? 0)),
  );
  const hasGoal = spec.plot?.kind === "target";
  const max = Math.max(1, ...totals);
  const labelRoom = Math.min(MAX_HORIZONTAL_LABEL, labelWidth(labels) + 8);
  const valueRoom = labelWidth(totals.map((total) => withUnit(compactNumber.format(total), spec.unit))) + 10;
  const left = labelRoom + 4;
  const right = WIDTH - valueRoom;
  const single = spec.stacked || hasGoal || series.length === 1;
  const rowHeight = single ? HORIZONTAL_ROW : Math.max(HORIZONTAL_ROW, series.length * 10 + 8);
  const rows = values
    .map((row, index) => {
      const top = index * rowHeight + 4;
      const label = `<text x="${labelRoom}" y="${top + rowHeight / 2 - 2}" dy="0.32em" text-anchor="end">${escapeText(labels[index] ?? "")}</text>`;
      let start = left;
      const thickness = single ? rowHeight - 10 : (rowHeight - 8) / series.length;
      const bars = row
        .map((value, seriesIndex) => {
          const goal = hasGoal && seriesIndex === 1;
          if (value === null || (value <= 0 && !goal && spec.plot?.kind !== "lollipop")) return "";
          const width = ((right - left) * value) / max;
          const x = spec.stacked ? start : left;
          const y = single ? top : top + thickness * seriesIndex;
          if (spec.stacked) start += width;
          const tip = tooltip(
            `${pointName(labels[index] ?? "", series.length > 1 ? (series[seriesIndex] ?? "") : "")}: ${withUnit(fullNumber.format(value), spec.unit)}`,
          );
          if (goal) return goalTick(x + width, y - 3, x + width, y + thickness + 2, tip);
          if (spec.plot?.kind === "lollipop")
            return lollipop(seriesIndex, x, y + thickness / 2, x + width, y + thickness / 2, tip);
          return `<rect class="bar ${spec.plot?.kind === "profit-loss" ? "increase" : seriesClass(seriesIndex)}" x="${round(x)}" y="${round(y)}" width="${round(Math.max(width, 1))}" height="${round(Math.max(thickness - 1, 2))}" rx="2">${tip}</rect>`;
        })
        .join("");
      const total = totals[index] ?? 0;
      const end = left + ((right - left) * total) / max;
      const measured = hasGoal ? (row[0] ?? null) : total;
      const amount =
        measured === null
          ? ""
          : `<text class="value" x="${round(end + 6)}" y="${top + rowHeight / 2 - 2}" dy="0.32em">${escapeText(withUnit(compactNumber.format(measured), spec.unit))}</text>`;
      return `${label}${bars}${amount}`;
    })
    .join("");
  const height = values.length * rowHeight + 8;
  return `${svgOpen(height)}<line class="base" x1="${left}" x2="${left}" y1="0" y2="${height - 4}"/>${rows}</svg>${legend(series, hasGoal ? "goal-key" : undefined)}`;
}

function arcPath(cx: number, cy: number, radius: number, start: number, end: number): string {
  const sweep = end - start;
  const large = sweep > Math.PI ? 1 : 0;
  const from = { x: cx + radius * Math.cos(start), y: cy + radius * Math.sin(start) };
  const to = { x: cx + radius * Math.cos(end), y: cy + radius * Math.sin(end) };
  return `M${round(from.x)} ${round(from.y)} A${radius} ${radius} 0 ${large} 1 ${round(to.x)} ${round(to.y)}`;
}

function pieChart(spec: ChatChartSpec): string | null {
  const slices = spec.rows
    .map((row, index) => ({ label: cellText(row[0]), value: numberCell(row[1]) ?? 0, color: seriesClass(index) }))
    .filter((slice) => slice.value > 0);
  const total = slices.reduce((sum, slice) => sum + slice.value, 0);
  if (total <= 0) return null;
  const size = 200;
  const center = size / 2;
  const radius = 80;
  let angle = -Math.PI / 2;
  const paths = slices
    .map((slice) => {
      const sweep = (slice.value / total) * Math.PI * 2;
      const tip = tooltip(`${slice.label}: ${withUnit(fullNumber.format(slice.value), spec.unit)}`);
      if (slices.length === 1) {
        return `<circle class="ring ${slice.color}" cx="${center}" cy="${center}" r="${radius}">${tip}</circle>`;
      }
      const path = arcPath(center, center, radius, angle, angle + sweep);
      angle += sweep;
      return `<path class="ring ${slice.color}" d="${path}">${tip}</path>`;
    })
    .join("");
  const totalText = escapeText(compactNumber.format(total));
  const unitText =
    spec.unit === ""
      ? ""
      : `<text x="${center}" y="${center + 20}" text-anchor="middle">${escapeText(spec.unit)}</text>`;
  const svg = `<svg viewBox="0 0 ${size} ${size}" aria-hidden="true">${paths}<text class="total" x="${center}" y="${center}" dy="0.32em" text-anchor="middle">${totalText}</text>${unitText}</svg>`;
  const items = slices
    .map((slice) => {
      const share = Math.round((slice.value / total) * 1000) / 10;
      return `<li class="${slice.color}"><i></i>${escapeText(slice.label)}<b>${escapeText(withUnit(fullNumber.format(slice.value), spec.unit))} · ${share}%</b></li>`;
    })
    .join("");
  return `<div class="pie">${svg}<ul class="legend">${items}</ul></div>`;
}

function shortenLabel(label: string, room: number): string {
  if (labelWidth([label]) <= room) return label;
  const characters = [...label];
  while (characters.length > 0 && labelWidth([`${characters.join("")}…`]) > room) characters.pop();
  return characters.length > 0 ? `${characters.join("")}…` : "";
}

function cellLabel(box: TreemapBox, name: string, value: string): string {
  const room = box.width - 12;
  if (box.height < 20 || room < 4 * LABEL_CHARACTER_WIDTH) return "";
  const left = round(box.x + 7);
  const amount =
    box.height >= 36 && labelWidth([value]) <= room
      ? `<text class="cell-value" x="${left}" y="${round(box.y + 31)}">${escapeText(value)}</text>`
      : "";
  return `<text class="cell-name" x="${left}" y="${round(box.y + 16)}">${escapeText(shortenLabel(name, room))}</text>${amount}`;
}

function treemapChart(spec: ChatChartSpec): string {
  const groups = treemapGroups(spec.rows);
  const grouped = groups.some((group) => group.named);
  const boxes = treemapBoxes(
    groups.map((group) => group.value),
    { x: 0, y: 0, width: WIDTH, height: TREEMAP_HEIGHT },
  );
  const amount = (value: number) => withUnit(compactNumber.format(value), spec.unit);
  const shapes = groups.map((group, groupIndex) => {
    const box = boxes[groupIndex];
    if (!box) return "";
    const headed = group.named && box.width >= 56 && box.height >= 52;
    const heading = headed ? cellLabel({ ...box, x: box.x - 3, height: 22 }, group.label, "") : "";
    const inner = insetTreemapBox(box, grouped ? 2 : 0, headed ? 22 : 0);
    const partBoxes = treemapBoxes(
      group.parts.map((part) => part.value),
      inner,
    );
    const largest = group.parts[0]?.value ?? 1;
    const cells = group.parts.map((part, index) => {
      const cell = insetTreemapBox(partBoxes[index] ?? inner, 1, 1);
      if (cell.width <= 0 || cell.height <= 0) return "";
      const name = group.named ? `${group.label} / ${part.label}` : part.label;
      const tint = (0.2 + 0.24 * Math.sqrt(part.value / largest)).toFixed(2);
      const tip = tooltip(`${name}: ${withUnit(fullNumber.format(part.value), spec.unit)}`);
      return `<rect class="cell" fill-opacity="${tint}" x="${round(cell.x)}" y="${round(cell.y)}" width="${round(cell.width)}" height="${round(cell.height)}" rx="4">${tip}</rect>${cellLabel(cell, part.label, amount(part.value))}`;
    });
    return `<g class="${seriesClass(groupIndex)}">${heading}${cells.join("")}</g>`;
  });
  return `${svgOpen(TREEMAP_HEIGHT)}${shapes.join("")}</svg>`;
}

function sectorPath(from: number, to: number, inner: number, outer: number): string {
  const center = SUNBURST_SIZE / 2;
  if (to - from > 0.9999) {
    const circle = (radius: number) =>
      `M${center - radius} ${center}a${radius} ${radius} 0 1 1 ${radius * 2} 0a${radius} ${radius} 0 1 1 ${-radius * 2} 0Z`;
    return circle(outer) + circle(inner);
  }
  const point = (share: number, radius: number) => {
    const angle = (share - 0.25) * Math.PI * 2;
    return `${round(center + radius * Math.cos(angle))} ${round(center + radius * Math.sin(angle))}`;
  };
  const large = to - from > 0.5 ? 1 : 0;
  return `M${point(from, outer)}A${round(outer)} ${round(outer)} 0 ${large} 1 ${point(to, outer)}L${point(to, inner)}A${round(inner)} ${round(inner)} 0 ${large} 0 ${point(from, inner)}Z`;
}

function sectorLabel(node: SunburstNode, inner: number, ring: number): string {
  const middle = inner + ring / 2;
  const arc = (node.to - node.from) * Math.PI * 2 * middle;
  if (arc < SUNBURST_LABEL_HEIGHT) return "";
  const along = Math.min(arc - 10, Math.sqrt(8 * middle * Math.max(0, ring / 2 - SUNBURST_LABEL_HEIGHT / 2)));
  const isRadial = along < labelWidth([node.label]) && ring - 8 > along;
  const name = shortenLabel(node.label, isRadial ? ring - 8 : along);
  if (name === "" || (name !== node.label && Array.from(name).length < 5)) return "";
  const angle = ((node.from + node.to) / 2 - 0.25) * 360;
  const radians = (angle * Math.PI) / 180;
  const center = SUNBURST_SIZE / 2;
  const turn = isRadial ? angle : angle + 90;
  const upright = (turn + 450) % 360 >= 180 ? turn + 180 : turn;
  const place = `${round(center + middle * Math.cos(radians))} ${round(center + middle * Math.sin(radians))}`;
  return `<text class="slice-name" transform="translate(${place}) rotate(${round(upright)})" dy="0.32em" text-anchor="middle">${escapeText(name)}</text>`;
}

function sunburstChart(spec: ChatChartSpec): string | null {
  const nodes = sunburstNodes(spec.rows);
  const roots = nodes.filter((node) => node.depth === 1);
  const total = roots.reduce((sum, node) => sum + node.value, 0);
  if (total <= 0) return null;
  const center = SUNBURST_SIZE / 2;
  const levels = Math.max(...nodes.map((node) => node.depth));
  const ring = Math.min(SUNBURST_HOLE, (center - SUNBURST_HOLE - 2) / levels);
  const amount = (value: number) => {
    const share = Math.round((value / total) * 1000) / 10;
    return `${withUnit(fullNumber.format(value), spec.unit)} · ${share}%`;
  };
  const inner = (node: SunburstNode) => SUNBURST_HOLE + (node.depth - 1) * ring;
  const slices = nodes.map(
    (node) =>
      `<path class="slice ${seriesClass(node.root)}" fill-rule="evenodd" fill-opacity="${round(0.7 - (node.depth - 1) * 0.2)}" d="${sectorPath(node.from, node.to, inner(node), inner(node) + ring)}">${tooltip(`${node.path}: ${amount(node.value)}`)}</path>`,
  );
  const labels = nodes.map((node) => sectorLabel(node, inner(node), ring));
  const unit =
    spec.unit === ""
      ? ""
      : `<text x="${center}" y="${center + 20}" text-anchor="middle">${escapeText(spec.unit)}</text>`;
  const svg = `<svg viewBox="0 0 ${SUNBURST_SIZE} ${SUNBURST_SIZE}" aria-hidden="true">${slices.join("")}${labels.join("")}<text class="total" x="${center}" y="${center}" dy="0.32em" text-anchor="middle">${escapeText(compactNumber.format(total))}</text>${unit}</svg>`;
  const items = roots.map(
    (node) =>
      `<li class="${seriesClass(node.root)}"><i></i>${escapeText(node.label)}<b>${escapeText(amount(node.value))}</b></li>`,
  );
  return `<div class="pie sunburst">${svg}<ul class="legend">${items.join("")}</ul></div>`;
}

function violinChart(spec: ChatChartSpec): string {
  const groups = violinSummaries(spec.columns, spec.rows);
  const scale = valueScale(
    groups.flatMap((group) => group.outline.map((point) => point.value)),
    false,
  );
  const left = plotLeft(scale, spec.unit);
  const right = WIDTH - 12;
  const band = (right - left) / groups.length;
  const half = Math.min(VIOLIN_MAX_HALF_WIDTH, band * 0.34);
  const y = (value: number) => PAD_TOP + PLOT_HEIGHT - ((value - scale.min) / (scale.max - scale.min)) * PLOT_HEIGHT;
  const amount = (value: number) => withUnit(fullNumber.format(Number(value.toPrecision(4))), spec.unit);
  const shapes = groups.map((group, index) => {
    const x = round(left + band * (index + 0.5));
    const median = round(y(group.median));
    const side = (direction: number) =>
      group.outline.map((point) => `${round(x + direction * point.width * half)} ${round(y(point.value))}`);
    const tip = tooltip(`${group.label}: ${amount(group.median)} (${amount(group.from)} – ${amount(group.to)})`);
    const outline = `M${side(1).join("L")}L${side(-1).toReversed().join("L")}Z`;
    const name = escapeText(shortenLabel(group.label, band - 8));
    return `<g class="${seriesClass(group.column)}">${tip}<path class="violin" d="${outline}"/><path class="middle" d="M${x} ${round(y(group.from))}V${round(y(group.to))}"/><circle class="median" cx="${x}" cy="${median}" r="4.5"/><text class="value" x="${round(x + half + 5)}" y="${median}" dy="0.32em">${escapeText(compactNumber.format(group.median))}</text><text x="${x}" y="${PAD_TOP + PLOT_HEIGHT + 18}" text-anchor="middle">${name}</text></g>`;
  });
  return `${svgOpen(PAD_TOP + PLOT_HEIGHT + PAD_BOTTOM)}${yAxis(scale, left, right, y, spec.unit)}${shapes.join("")}</svg>`;
}

function mapChart(spec: ChatChartSpec, values: CountryValues): string {
  const frame = { width: WIDTH, height: MAP_HEIGHT };
  const codes = values.known.map((entry) => entry.code);
  const projection = isRegion(codes) ? regionProjection(codes, frame) : worldProjection(frame);
  projection.clipExtent([
    [0, 0],
    [WIDTH, MAP_HEIGHT],
  ]);
  const write = shapeWriter(projection, 1);
  const scale = worldScale(values.known, "var(--chart-1)");
  const diverges = scale.low < 0;
  const amount = (value: number) => withUnit(fullNumber.format(value), spec.unit);
  const paint = (value: number) => {
    const share = scale.position(value);
    const strength = diverges ? Math.sqrt(Math.abs(share * 2 - 1)) : share;
    const color = diverges ? (value < 0 ? "decrease" : "increase") : "s1";
    return `class="country ${color}" fill-opacity="${(0.24 + 0.7 * strength).toFixed(2)}"`;
  };
  const byCode = new Map(values.known.map((entry) => [entry.code, entry]));
  const empty: string[] = [];
  const shapes: string[] = [];
  for (const land of worldLands()) {
    const shape = write(land.shape);
    const entry = land.code ? byCode.get(land.code) : undefined;
    if (!entry) empty.push(shape);
    else if (shape !== "") {
      const tip = tooltip(`${entry.label}: ${amount(entry.value)}`);
      shapes.push(`<path ${paint(entry.value)} d="${shape}">${tip}</path>`);
    }
  }
  for (const entry of values.known) {
    const center = isPointCountry(entry.code) ? countryCenter(entry.code) : undefined;
    const point = center ? placePoint(projection, center) : null;
    if (point) {
      const tip = tooltip(`${entry.label}: ${amount(entry.value)}`);
      shapes.push(
        `<circle ${paint(entry.value)} cx="${round(point[0])}" cy="${round(point[1])}" r="4">${tip}</circle>`,
      );
    }
    const text = compactNumber.format(entry.value);
    const place = labelPlace(projection, entry.code, labelWidth([text]), MAP_LABEL_HEIGHT);
    if (place)
      shapes.push(
        `<text class="country-value" x="${round(place[0])}" y="${round(place[1])}" dy="0.32em" text-anchor="middle">${escapeText(text)}</text>`,
      );
  }
  const missing = new Set(values.unknown);
  const unplaced = spec.rows.flatMap((row) => {
    const label = cellText(row[0]).trim();
    const value = numberCell(row[1]);
    return value !== null && missing.has(label) ? [{ label, value }] : [];
  });
  const items = [...values.known.slice(0, MAP_LISTED_COUNTRIES), ...unplaced].map(
    (entry) => `<li>${escapeText(entry.label)}<b>${escapeText(amount(entry.value))}</b></li>`,
  );
  return `${svgOpen(MAP_HEIGHT)}<path class="land" d="${empty.join("")}"/>${shapes.join("")}</svg><ul class="legend places">${items.join("")}</ul>`;
}

function funnelChart(spec: ChatChartSpec): string {
  const steps = spec.rows.map((row) => ({ label: cellText(row[0]), value: Math.max(numberCell(row[1]) ?? 0, 0) }));
  const max = Math.max(1, ...steps.map((step) => step.value));
  const first = steps[0]?.value ?? 0;
  const labelRoom = Math.min(MAX_HORIZONTAL_LABEL, labelWidth(steps.map((step) => step.label)) + 8);
  const valueRoom = 120;
  const room = WIDTH - labelRoom - valueRoom - 16;
  const middle = labelRoom + 8 + room / 2;
  const rowHeight = 34;
  const rows = steps
    .map((step, index) => {
      const width = Math.max((room * step.value) / max, 2);
      const top = index * rowHeight;
      const share = first > 0 && index > 0 ? ` · ${Math.round((step.value / first) * 1000) / 10}%` : "";
      const tip = tooltip(`${step.label}: ${withUnit(fullNumber.format(step.value), spec.unit)}`);
      return `<text x="${labelRoom}" y="${top + rowHeight / 2}" dy="0.32em" text-anchor="end">${escapeText(step.label)}</text><rect class="bar s1" x="${round(middle - width / 2)}" y="${top + 3}" width="${round(width)}" height="${rowHeight - 6}" rx="4" fill-opacity="${round(1 - index * (0.5 / Math.max(1, steps.length - 1)))}">${tip}</rect><text class="value" x="${WIDTH - valueRoom + 4}" y="${top + rowHeight / 2}" dy="0.32em">${escapeText(withUnit(compactNumber.format(step.value), spec.unit) + share)}</text>`;
    })
    .join("");
  return `${svgOpen(steps.length * rowHeight)}${rows}</svg>`;
}

function gaugeChart(spec: ChatChartSpec): string {
  const row = spec.rows[0] ?? [];
  const value = numberCell(row[0]) ?? 0;
  const max = numberCell(row[1]) ?? 100;
  const share = max > 0 ? Math.min(Math.max(value / max, 0), 1) : 0;
  const cx = WIDTH / 2;
  const cy = 130;
  const radius = 110;
  const track = arcPath(cx, cy, radius, Math.PI, Math.PI * 2);
  const meter =
    share > 0
      ? `<path class="meter s1" d="${arcPath(cx, cy, radius, Math.PI, Math.PI + Math.PI * Math.max(share, 0.005))}"/>`
      : "";
  const text = escapeText(withUnit(fullNumber.format(value), spec.unit));
  const limit = escapeText(`${fullNumber.format(0)} – ${fullNumber.format(max)}`);
  return `${svgOpen(160)}<path class="track" d="${track}"/>${meter}<text class="total" x="${cx}" y="${cy - 14}" text-anchor="middle">${text}</text><text x="${cx}" y="${cy + 18}" text-anchor="middle">${limit}</text></svg>`;
}

function scatterChart(spec: ChatChartSpec): string {
  const points = spec.rows
    .map((row) => ({ x: numberCell(row[0]), y: numberCell(row[1]), label: cellText(row[2]) }))
    .filter((point): point is { x: number; y: number; label: string } => point.x !== null && point.y !== null);
  const xs = valueScale(
    points.map((point) => point.x),
    false,
  );
  const ys = valueScale(
    points.map((point) => point.y),
    false,
  );
  const left = plotLeft(ys, spec.unit);
  const right = WIDTH - 12;
  const x = (value: number) => left + ((value - xs.min) / (xs.max - xs.min)) * (right - left);
  const y = (value: number) => PAD_TOP + PLOT_HEIGHT - ((value - ys.min) / (ys.max - ys.min)) * PLOT_HEIGHT;
  const dots = points
    .map((point) => {
      const name = point.label === "" ? "" : `${point.label}: `;
      return `<circle class="dot s1" cx="${round(x(point.x))}" cy="${round(y(point.y))}" r="4">${tooltip(`${name}${fullNumber.format(point.x)}, ${withUnit(fullNumber.format(point.y), spec.unit)}`)}</circle>`;
    })
    .join("");
  const baseline = PAD_TOP + PLOT_HEIGHT + 18;
  const xTicks = xs.ticks
    .map(
      (tick) =>
        `<text x="${round(x(tick))}" y="${baseline}" text-anchor="middle">${escapeText(compactNumber.format(tick))}</text>`,
    )
    .join("");
  const names = spec.columns.filter((name) => name !== "");
  const axisNames =
    names.length >= 2
      ? `<ul class="legend"><li>${escapeText(names[0] ?? "")} → ${escapeText(names[1] ?? "")}</li></ul>`
      : "";
  return `${svgOpen(PAD_TOP + PLOT_HEIGHT + PAD_BOTTOM)}${yAxis(ys, left, right, y, spec.unit)}${dots}${xTicks}</svg>${axisNames}`;
}

function dataTable(spec: ChatChartSpec, forecastLabel: string): string {
  const hasHeader = spec.columns.some((name) => name !== "");
  const header = hasHeader
    ? `<thead><tr>${spec.columns.map((name) => `<th>${escapeText(name)}</th>`).join("")}</tr></thead>`
    : "";
  const body = spec.rows
    .map((row, rowIndex) => {
      const note = chatChartRowNote(spec, rowIndex, forecastLabel);
      const cells = row.map((cell, index) => {
        const value = cellText(cell);
        return `<td>${escapeText(index === 0 && note ? `${value} · ${note}` : value)}</td>`;
      });
      return `<tr>${cells.join("")}</tr>`;
    })
    .join("");
  return `<table>${header}<tbody>${body}</tbody></table>`;
}

function chartArt(spec: ChatChartSpec): string | null {
  if (spec.plot?.kind === "rings" || spec.plot?.kind === "radial") return null;
  const numbers = spec.rows.flat().filter((cell): cell is number => typeof cell === "number");
  numbers.push(...referenceValues(spec));
  if (numbers.some((value) => Math.abs(value) > Number.MAX_SAFE_INTEGER || (value !== 0 && Math.abs(value) < 0.001)))
    return null;
  if (spec.unit.length > 16 || (spec.type === "pie" && spec.unit.length > 10)) return null;
  if ((spec.type === "pie" || spec.type === "funnel") && numbers.some((value) => value < 0)) return null;
  if (spec.plot?.kind === "violin") return violinChart(spec);
  const countries = spec.plot?.kind === "map" || spec.plot?.kind === "globe" ? countryValues(spec.rows) : undefined;
  if (countries) return mapChart(spec, countries);
  if (spec.type === "bar" || spec.type === "line" || spec.type === "area" || spec.type === "funnel") {
    const widest = labelWidth(spec.rows.map((row) => cellText(row[0])));
    if (widest > MAX_HORIZONTAL_LABEL - 8) return null;
  }
  switch (spec.type) {
    case "line":
      return lineChart(spec, false);
    case "area":
      return lineChart(spec, true);
    case "bar":
      return spec.horizontal &&
        !spec.target &&
        !spec.range &&
        !intervalPlot(spec) &&
        numbers.every((value) => value >= 0)
        ? horizontalBars(spec)
        : verticalBars(spec);
    case "pie":
      if (spec.plot?.kind === "sunburst") return sunburstChart(spec);
      return spec.plot?.kind === "treemap" ? treemapChart(spec) : pieChart(spec);
    case "funnel":
      return funnelChart(spec);
    case "gauge":
      return gaugeChart(spec);
    case "scatter":
      return scatterChart(spec);
    default:
      return null;
  }
}

function chartBody(spec: ChatChartSpec, forecastLabel: string): string {
  const art = chartArt(spec);
  if (art === null) return dataTable(spec, forecastLabel);
  const keepsSize =
    spec.plot?.kind === "violin" ||
    (spec.type === "pie" && spec.plot?.kind !== "treemap" && spec.plot?.kind !== "sunburst");
  const scaled = keepsSize ? "" : " scaled";
  return `<div class="chart-art${scaled}">${art}</div><div class="chart-data">${dataTable(spec, forecastLabel)}</div>`;
}

function chartNotes(spec: ChatChartSpec, forecastLabel: string): string {
  const values = chatChartReferences(spec, (value) => withUnit(fullNumber.format(value), spec.unit));
  const notes = [values.target, values.range].filter(Boolean);
  for (const marker of spec.markers ?? []) notes.push(`${cellText(spec.rows[marker.row]?.[0])} · ${marker.label}`);
  if (spec.forecastAfter !== undefined) {
    const first = cellText(spec.rows[spec.forecastAfter + 1]?.[0]);
    const last = cellText(spec.rows.at(-1)?.[0]);
    notes.push(`${forecastLabel} · ${first === last ? first : `${first}–${last}`}`);
  }
  if (notes.length === 0) return "";
  return `<ul class="legend">${notes.map((note) => `<li>${escapeText(note)}</li>`).join("")}</ul>`;
}

export function staticChartHtml(source: string, language: string | undefined, forecastLabel: string): string | null {
  const spec = parseChatChart(source, language);
  if (spec === null) return null;
  const title = chatChartHeading(spec);
  const caption = title ? `<figcaption>${escapeText(title)}</figcaption>` : "";
  if (spec.views && spec.views.length > 1) {
    const sections = spec.views
      .map((view, index) => {
        const viewSpec = chatChartViewSpec(spec, index);
        return `<section class="chart-view"><h4 class="chart-view-title">${escapeText(view.label)}</h4>${chartBody(viewSpec, forecastLabel)}${chartNotes(viewSpec, forecastLabel)}</section>`;
      })
      .join("");
    return `<figure class="figure">${caption}${sections}</figure>`;
  }
  return `<figure class="figure">${caption}${chartBody(spec, forecastLabel)}${chartNotes(spec, forecastLabel)}</figure>`;
}
