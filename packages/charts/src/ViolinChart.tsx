import { type ViolinPoint, type ViolinSummary, violinSummaries } from "@openbot/contracts/chart-violin";
import type { ChatChartRow } from "@openbot/contracts/chat-chart";
import { useText } from "@openbot/ui/text";
import { area, curveBasis } from "d3-shape";
import { createMemo, createUniqueId, For, Show } from "solid-js";
import { useChartFormat } from "./chart-format";
import { createChartHover } from "./chart-hover";
import { createIntro, createMorph, createSpring, lerp } from "./chart-motion";
import {
  barCategoryLabels,
  ChartTableFallback,
  ChartTooltip,
  GridLines,
  plotStyle,
  sidePlacement,
  type TooltipState,
} from "./chart-parts";
import { buildValueAxis, estimateLabelWidth, nearestIndex } from "./chart-scales";
import { createElementSize } from "./chart-size";
import type { ChartValueFormat } from "./chart-types";
import { entityColor } from "./radial-rows";
import "./violin-chart.css";

const MARGIN_TOP = 12;
const MARGIN_RIGHT = 16;
const MARGIN_BOTTOM = 32;
const LABEL_GAP = 12;
const BODY_SHARE = 0.4;
const MAX_HALF_WIDTH = 72;
const MIDDLE_WIDTH = 6;
const RANGE_WIDTH = 1.5;
const MEDIAN_RADIUS = 4;
const SAMPLE_RADIUS = 1.8;
const SAMPLE_REACH = 0.82;
const MAX_SAMPLES = 240;
const GOLDEN = 0.618034;
const STAGGER_MS = 90;
const INTRO_MS = 1600;

export type ViolinChartProps = Readonly<{
  columns: readonly string[];
  rows: readonly ChatChartRow[];
  title: string;
  palette?: readonly string[] | undefined;
  height?: number;
  aspectRatio?: string;
  animate?: boolean | undefined;
  formatValue?: ChartValueFormat;
}>;

type Violin = Readonly<{
  label: string;
  color: string;
  x: number;
  outline: readonly Readonly<{ y: number; width: number }>[];
  low: number;
  high: number;
  from: number;
  to: number;
  median: number;
}>;

const bodyPath = area<Readonly<{ y: number; width: number }>>()
  .y((point) => point.y)
  .x0((point) => -point.width)
  .x1((point) => point.width)
  .curve(curveBasis);

function widthAt(outline: readonly ViolinPoint[], value: number): number {
  const after = outline.findIndex((point) => point.value >= value);
  const high = outline[after];
  const low = outline[after - 1];
  if (!high) return 0;
  if (!low || high.value === low.value) return high.width;
  return lerp(low.width, high.width, (value - low.value) / (high.value - low.value));
}

function mixViolins(from: readonly Violin[], to: readonly Violin[], progress: number): Violin[] {
  if (from.length !== to.length) return [...to];
  return to.map((target, index) => {
    const source = from[index];
    if (!source) return target;
    const mix = (key: "x" | "low" | "high" | "from" | "to" | "median") => lerp(source[key], target[key], progress);
    return {
      ...target,
      x: mix("x"),
      low: mix("low"),
      high: mix("high"),
      from: mix("from"),
      to: mix("to"),
      median: mix("median"),
      outline: target.outline.map((point, step) => ({
        y: lerp(source.outline[step]?.y ?? point.y, point.y, progress),
        width: lerp(source.outline[step]?.width ?? point.width, point.width, progress),
      })),
    };
  });
}

export function ViolinChart(props: ViolinChartProps) {
  const { t, format } = useText();
  const id = createUniqueId();
  const [size, measure] = createElementSize();
  const { axisValueFormat, formatValue: defaultFormatValue } = useChartFormat();
  const formatValue = (value: number) => (props.formatValue ?? defaultFormatValue)(value);
  const groups = createMemo(() => violinSummaries(props.columns, props.rows));

  const layout = createMemo(() => {
    const { width, height } = size();
    const bottom = MARGIN_TOP + Math.max(0, height - MARGIN_TOP - MARGIN_BOTTOM);
    const ends = groups().flatMap((group) => [group.outline[0]?.value ?? 0, group.outline.at(-1)?.value ?? 0]);
    const axis = buildValueAxis(ends, [bottom, MARGIN_TOP], false);
    const tickLabel = axisValueFormat(axis.ticks);
    const ticks = axis.ticks.map((value) => ({ position: axis.scale(value), label: tickLabel(value) }));
    const left = Math.ceil(estimateLabelWidth(ticks.map((tick) => tick.label))) + LABEL_GAP;
    const plotWidth = Math.max(0, width - left - MARGIN_RIGHT);
    const band = plotWidth / Math.max(1, groups().length);
    return {
      width,
      height,
      left,
      bottom,
      plotWidth,
      ticks,
      y: axis.scale,
      centers: groups().map((_, index) => left + band * (index + 0.5)),
      half: Math.min(MAX_HALF_WIDTH, band * BODY_SHARE),
    };
  });

  const target = createMemo((): Violin[] => {
    const frame = layout();
    return groups().map((group, index) => ({
      label: group.label,
      color: entityColor(group.label, group.column, props.palette),
      x: frame.centers[index] ?? 0,
      outline: group.outline.map((point) => ({ y: frame.y(point.value), width: point.width * frame.half })),
      low: frame.y(group.low),
      high: frame.y(group.high),
      from: frame.y(group.from),
      to: frame.y(group.to),
      median: frame.y(group.median),
    }));
  });
  const violins = createMorph({
    target,
    trigger: () => [props.rows],
    mix: mixViolins,
    enabled: () => props.animate !== false,
  });

  const hover = createChartHover(() => ({ start: 0, end: groups().length - 1 }));
  const activeIndex = () => hover.hover.index;
  const isActive = () => activeIndex() !== null;
  const isDimmed = (index: number) => isActive() && activeIndex() !== index;
  const shownIndex = createMemo<number>((previous) => activeIndex() ?? previous ?? 0);
  const shownGroup = (): ViolinSummary | undefined => groups()[shownIndex()];
  const samples = createMemo(() => {
    const group = groups()[activeIndex() ?? -1];
    const violin = target()[activeIndex() ?? -1];
    if (!group || !violin) return [];
    const step = Math.max(1, Math.ceil(group.samples.length / MAX_SAMPLES));
    return group.samples
      .filter((_, index) => index % step === 0)
      .map((value, index) => {
        const side = ((index + 1) * GOLDEN) % 1;
        const reach = widthAt(group.outline, value) * layout().half * SAMPLE_REACH;
        return { x: violin.x + (side * 2 - 1) * reach, y: layout().y(value), color: violin.color };
      });
  });

  const intro = createIntro(() => layout().plotWidth > 0, INTRO_MS);
  const entering = () => props.animate !== false && intro();
  const side = () => sidePlacement(layout().centers[shownIndex()] ?? 0, layout().width);
  const tooltipX = createSpring(
    () => (layout().centers[shownIndex()] ?? 0) + layout().half * (side() === "left" ? -1 : 1),
    isActive,
  );
  const tooltipY = createSpring(() => hover.hover.offset ?? target()[shownIndex()]?.median ?? 0, isActive);
  const rows = (group: ViolinSummary, color?: string) => [
    {
      key: "median",
      label: t("chart.violin.median"),
      ...(color ? { color } : {}),
      value: formatValue(group.median),
    },
    {
      key: "middle",
      label: t("chart.violin.middle"),
      value: `${formatValue(group.from)} – ${formatValue(group.to)}`,
    },
    { key: "range", label: t("chart.violin.range"), value: `${formatValue(group.low)} – ${formatValue(group.high)}` },
    { key: "samples", label: t("chart.violin.samples"), value: format.number(group.samples.length) },
  ];
  const tooltip = createMemo((): TooltipState => {
    const group = shownGroup();
    return {
      visible: isActive(),
      x: tooltipX(),
      y: Math.min(Math.max(tooltipY(), MARGIN_TOP), layout().bottom),
      width: layout().width,
      placement: side(),
      title: group?.label ?? "",
      rows: group ? rows(group, target()[shownIndex()]?.color) : [],
    };
  });
  const labels = createMemo(() =>
    barCategoryLabels({
      categories: groups().map((group) => group.label),
      centers: layout().centers,
      width: layout().width,
      bottom: layout().bottom,
    }),
  );

  return (
    <figure class="openbot-chart openbot-chart-violin">
      <div
        ref={measure}
        class="openbot-chart-plot"
        style={plotStyle(props)}
        role="img"
        aria-label={props.title}
        tabindex="0"
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          hover.select(nearestIndex(layout().centers, event.clientX - bounds.left), event.clientY - bounds.top);
        }}
        onPointerLeave={() => hover.clear()}
        onBlur={() => hover.clear()}
        onKeyDown={(event) => hover.onKeyDown(event)}
      >
        <Show when={layout().plotWidth > 0}>
          <svg class="openbot-chart-svg" width={layout().width} height={layout().height} aria-hidden="true">
            <GridLines
              id={`${id}-grid`}
              lines={layout().ticks.map((tick) => ({
                x1: layout().left,
                x2: layout().left + layout().plotWidth,
                y1: tick.position,
                y2: tick.position,
              }))}
              x={layout().left}
              width={layout().plotWidth}
              height={layout().height}
              fades
            />
            <For each={violins()} keyed={false}>
              {(violin, index) => (
                <g
                  class={["openbot-chart-violin-group", { "is-dimmed": isDimmed(index) }]}
                  transform={`translate(${violin().x},0)`}
                >
                  <g
                    class={["openbot-chart-violin-shape", { "is-intro": entering() }]}
                    style={{ "animation-delay": `${index * STAGGER_MS}ms` }}
                  >
                    <path
                      class={["openbot-chart-violin-body", { "is-active": activeIndex() === index }]}
                      d={bodyPath(violin().outline) ?? ""}
                      fill={violin().color}
                      stroke={violin().color}
                    />
                  </g>
                  <g
                    class={["openbot-chart-violin-middle", { "is-intro": entering() }]}
                    style={{ "animation-delay": `${index * STAGGER_MS + 420}ms` }}
                  >
                    <line
                      x1="0"
                      x2="0"
                      y1={violin().high}
                      y2={violin().low}
                      stroke={violin().color}
                      stroke-width={RANGE_WIDTH}
                      stroke-linecap="round"
                    />
                    <line
                      x1="0"
                      x2="0"
                      y1={violin().to}
                      y2={violin().from}
                      stroke={violin().color}
                      stroke-width={MIDDLE_WIDTH}
                      stroke-linecap="round"
                    />
                    <circle class="openbot-chart-violin-median" cx="0" cy={violin().median} r={MEDIAN_RADIUS} />
                  </g>
                </g>
              )}
            </For>
            <g class={["openbot-chart-hover", { "is-visible": isActive() }]}>
              <For each={samples()} keyed={false}>
                {(sample) => (
                  <circle
                    class="openbot-chart-violin-sample"
                    cx={sample().x}
                    cy={sample().y}
                    r={SAMPLE_RADIUS}
                    fill={sample().color}
                  />
                )}
              </For>
            </g>
          </svg>
          <div class="openbot-chart-labels" aria-hidden="true">
            <For each={layout().ticks} keyed={false}>
              {(tick) => (
                <span
                  class="openbot-chart-tick openbot-chart-tick-y"
                  style={{ left: `${layout().left - LABEL_GAP}px`, top: `${tick().position}px` }}
                >
                  {tick().label}
                </span>
              )}
            </For>
            <For each={labels()} keyed={false}>
              {(label) => (
                <span
                  class={[
                    "openbot-chart-tick openbot-chart-violin-label",
                    { "is-active": activeIndex() === label().band },
                  ]}
                  style={label().style}
                >
                  {label().text}
                </span>
              )}
            </For>
          </div>
          <ChartTooltip state={tooltip()} />
        </Show>
      </div>
      <ChartTableFallback>
        <div class="openbot-chart-sr-only">
          <table>
            <caption>{props.title}</caption>
            <tbody>
              <For each={groups()} keyed={false}>
                {(group) => (
                  <tr>
                    <th scope="row">{group().label}</th>
                    <For each={rows(group())} keyed={false}>
                      {(row) => <td>{`${row().label}: ${row().value}`}</td>}
                    </For>
                  </tr>
                )}
              </For>
            </tbody>
          </table>
        </div>
      </ChartTableFallback>
    </figure>
  );
}
