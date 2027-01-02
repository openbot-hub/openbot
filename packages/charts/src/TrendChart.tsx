import { Button } from "@openbot/ui/button";
import { RollingNumber } from "@openbot/ui/rolling-number";
import { useText } from "@openbot/ui/text";
import { area, type CurveFactory, curveLinear, curveMonotoneX, curveStepAfter, line } from "d3-shape";
import { createEffect, createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import { type BrushLine, ChartBrush } from "./chart-brush";
import { NEGATIVE_COLOR, POSITIVE_COLOR, signColor, useChangeText, valueChange } from "./chart-change";
import { numericCell, useChartFormat } from "./chart-format";
import { createChartHover } from "./chart-hover";
import { createIntro, createMorph, createSpring, lerp, mixPoints, SOFT_SPRING, uniqueRowIds } from "./chart-motion";
import {
  ariaFlag,
  ChartDataTable,
  ChartHeader,
  ChartSkeleton,
  ChartTooltip,
  createRowTitle,
  FadeMask,
  GRID_FADE,
  type LegendKeys,
  plotStyle,
  showLegend,
  sidePlacement,
  type TooltipNote,
  type TooltipPlacement,
  type TooltipRow,
  type TooltipState,
  xLabelTransform,
} from "./chart-parts";
import {
  buildValueAxis,
  buildXAxis,
  estimateLabelWidth,
  nearestIndex,
  nearestRow,
  referenceValues,
  seriesValues,
  xCell,
  xPosition,
} from "./chart-scales";
import { createSeriesState, type ShownSeries } from "./chart-series";
import { createElementSize } from "./chart-size";
import { createChartSync, xKey } from "./chart-sync";
import { DateTicker } from "./chart-ticker";
import type {
  ChartCurve,
  ChartEndMarker,
  ChartForecast,
  ChartFrameProps,
  ChartMarker,
  ChartReferenceArea,
  ChartReferenceLine,
  ChartRow,
  ChartTrendLine,
  RowWindow,
} from "./chart-types";
import {
  MARKER_LIFT,
  MARKER_ROOM,
  MarkerLabels,
  MarkerMarks,
  markerGlyphs,
  markerNotes,
  OverlayList,
  ReferenceLabels,
  ReferenceMarks,
  referenceShapes,
  TrendMarks,
  type TrendSegment,
  trendKeys,
  trendSegment,
} from "./trend-overlays";

const MARGIN_TOP = 12;
const MARGIN_RIGHT = 16;
const MARGIN_BOTTOM = 32;
const BARE_MARGIN = 8;
const LABEL_GAP = 12;
const X_LABEL_OFFSET = 10;
const LABEL_CLEAR_GAP = 16;
const LINE_FADE = 0.12;
const DOT_RADIUS = 4;
const HALO_RADIUS = DOT_RADIUS * 2.6;
const LIVE_LABEL_PADDING = 7;
const END_LABEL_GAP = 8;
const END_LABEL_SPACING = 18;
const LIVE_LABEL_SPACING = 24;
const CLIP_BLEED = 6;
const HIGHLIGHT_REACH = 1;
const BRUSH_HEIGHT = 40;
const BRUSH_PAD = 4;
const DRAG_ZOOM_THRESHOLD = 6;
const INTRO_MS = 1200;
const ZOOM_BUTTON_OFFSET = 4;
const ZOOM_BUTTON_ROOM = 44;
const DRAG_TIP_ROOM = 220;

const CURVES: Record<ChartCurve, CurveFactory> = {
  monotone: curveMonotoneX,
  linear: curveLinear,
  step: curveStepAfter,
};

export type TrendChartProps = ChartFrameProps &
  Readonly<{
    curve?: ChartCurve | undefined;
    band?: Readonly<{ lower: string; upper: string }> | undefined;
    fadeEdges?: boolean;
    endMarker?: ChartEndMarker | undefined;
    brush?: boolean | undefined;
    referenceLines?: readonly ChartReferenceLine[];
    referenceAreas?: readonly ChartReferenceArea[];
    markers?: readonly ChartMarker[] | undefined;
    forecast?: ChartForecast | undefined;
    trendLine?: ChartTrendLine | undefined;
    profitLoss?: boolean | undefined;
    gap?: Readonly<{ value: string; reference: string; lowerIsBetter: boolean }> | undefined;
    syncId?: string | undefined;
    onSelectPoint?: ((index: number) => void) | undefined;
  }>;

type TrendPoint = Readonly<{ id?: string | undefined; x: number; y: number | null }>;

type TrendLine = Readonly<{ key: string; label: string; color: string; points: readonly TrendPoint[] }>;

type GapSide = Readonly<{ side: "positive" | "negative"; id: string; clip: string }>;

type DragRange = Readonly<{
  anchor: number;
  current: number;
  startX: number;
  plotTop: number;
  active: boolean;
  pinned: boolean;
}>;

type TrendShape = Readonly<{ baseline: number; lines: readonly TrendLine[] }>;

type ActivePoint = Readonly<{ key: string; label: string; color: string; value: number; y: number }>;

type ActiveState = Readonly<{
  index: number;
  x: number;
  y: number;
  placement: TooltipPlacement;
  title: string;
  points: readonly ActivePoint[];
}>;

type EndValue = Readonly<{ key: string; color: string; index: number; value: number }>;

type EndMarker = Readonly<{ key: string; color: string; x: number; y: number; labelY: number; label: string }>;

type Side = "all" | "positive" | "negative";

type Part = "all" | "actual" | "forecast";

type Layer = Readonly<{
  side: Side;
  part: Part;
  clip: string | undefined;
  cut: Readonly<{ id: string; x: number; y: number; width: number; height: number }> | undefined;
}>;

type Stroke = Readonly<{
  key: string;
  d: string;
  color: string;
  fill: string;
  clip: string | undefined;
  side: Side;
  forecast: boolean;
}>;

export function TrendChart(props: TrendChartProps & Readonly<{ variant: "line" | "area" }>) {
  const id = createUniqueId();
  const { t } = useText();
  const changeText = useChangeText();
  const [size, measure] = createElementSize();
  const series = createSeriesState(() => props.series);
  const [selection, setSelection] = createSignal<RowWindow | null>(null);
  const [dragRange, setDragRange] = createSignal<DragRange | null>(null);
  let suppressClick = false;
  createEffect(
    () => props.data,
    () => {
      setSelection(null);
      setDragRange(null);
    },
  );
  const range = createMemo(() => clampRange(selection(), props.data.length));
  const rowKeys = createMemo(() => props.data.map((row) => xKey(xCell(row, props.x))));
  const rowIds = createMemo(() => uniqueRowIds(rowKeys()));
  const hover = createChartHover(range);
  const chartFormat = useChartFormat();
  const { axisValueFormat, formatValue: defaultFormatValue, formatX: defaultFormatX } = chartFormat;
  const formatValue = (value: number) => (props.formatValue ?? defaultFormatValue)(value);
  const formatRowX = createRowTitle(props);
  const showValueAxis = () => props.valueAxis !== false;
  const profitLoss = () => props.profitLoss === true;
  const includeZero = () => profitLoss() || props.variant === "area";
  const hasBrush = () => props.brush === true && props.data.length > 2;
  const hasMarkers = () => (props.markers?.length ?? 0) > 0;
  const endMarkerKind = (): ChartEndMarker | undefined => props.endMarker ?? (props.forecast ? "dot" : undefined);
  const forecastLabel = () => props.forecast?.label ?? t("chart.forecast.label");
  const toneColor = (color: string, value: number) => (profitLoss() ? signColor(value) : color);
  const [toneFocus, setToneFocus] = createSignal<string | null>(null);
  const values = createMemo(() => [
    ...seriesValues(props.data.slice(range().start, range().end + 1), series.visible()),
    ...referenceValues(props.referenceLines, props.referenceAreas),
  ]);
  const endValues = createMemo(() =>
    endMarkerKind() === undefined ? [] : lastValues(props.data, series.visible(), range()),
  );
  const isLive = () => endMarkerKind() === "live";
  const endLabelRoom = () =>
    endMarkerKind() === "value" || isLive()
      ? estimateLabelWidth(endValues().map((end) => formatValue(end.value))) +
        END_LABEL_GAP +
        DOT_RADIUS +
        (isLive() ? LIVE_LABEL_PADDING * 2 : 0)
      : 0;

  const layout = createMemo(() => {
    const { width, height } = size();
    const top = MARGIN_TOP + (hasMarkers() ? MARKER_ROOM : 0);
    const plotHeight = Math.max(0, height - top - MARGIN_BOTTOM);
    const bottom = top + plotHeight;
    const valueAxis = buildValueAxis(values(), [bottom, top], includeZero());
    const tickLabel = axisValueFormat(valueAxis.ticks);
    const yTicks = showValueAxis()
      ? valueAxis.ticks.map((value) => ({ position: valueAxis.scale(value), label: tickLabel(value) }))
      : [];
    const left = showValueAxis()
      ? Math.ceil(estimateLabelWidth(yTicks.map((tick) => tick.label))) + LABEL_GAP
      : BARE_MARGIN;
    const plotWidth = Math.max(0, width - left - MARGIN_RIGHT - endLabelRoom());
    const xAxis = buildXAxis(chartFormat, props.data, props.x, plotWidth, props.formatX, range());
    const fullAxis = hasBrush() ? buildXAxis(chartFormat, props.data, props.x, plotWidth, props.formatX) : xAxis;
    return {
      width,
      height,
      left,
      plotWidth,
      top,
      bottom,
      value: valueAxis.scale,
      yTicks,
      xs: xAxis.positions.map((position) => position + left),
      xTicks: xAxis.ticks.map((tick) => ({ position: tick.position + left, label: tick.label })),
      brushXs: fullAxis.positions.map((position) => position + left),
    };
  });

  const targetShape = createMemo((): TrendShape => {
    const frame = layout();
    const ids = rowIds();
    const [low = 0, high = 0] = frame.value.domain();
    return {
      baseline: frame.value(Math.min(Math.max(0, low), high)),
      lines: series.visible().map((entry) => ({
        key: entry.key,
        label: entry.label,
        color: entry.color,
        points: props.data.map((row, index) => {
          const value = numericCell(row[entry.key]);
          return { id: ids[index], x: frame.xs[index] ?? 0, y: value === null ? null : frame.value(value) };
        }),
      })),
    };
  });

  const shape = createMorph({
    target: targetShape,
    trigger: () => [props.data, series.visible(), range()],
    mix: mixShape,
    enabled: () => props.animate !== false,
  });

  const paths = createMemo(() => {
    const current = shape();
    const curve = CURVES[props.curve ?? "monotone"];
    const defined = (point: TrendPoint) => point.y !== null;
    const y = (point: TrendPoint) => point.y ?? current.baseline;
    return current.lines.map((entry) => ({
      key: entry.key,
      color: entry.color,
      line:
        line<TrendPoint>()
          .defined(defined)
          .x((point) => point.x)
          .y(y)
          .curve(curve)(entry.points) ?? "",
      area:
        area<TrendPoint>()
          .defined(defined)
          .x((point) => point.x)
          .y0(current.baseline)
          .y1(y)
          .curve(curve)(entry.points) ?? "",
    }));
  });

  const isBandEdge = (key: string) => key === props.band?.lower || key === props.band?.upper;
  const pathBetween = (from: string, to: string) => {
    const lower = shape().lines.find((entry) => entry.key === from);
    const upper = shape().lines.find((entry) => entry.key === to);
    if (!lower || !upper) return "";
    return (
      area<TrendPoint>()
        .defined((point, index) => point.y !== null && upper.points[index]?.y != null)
        .x((point) => point.x)
        .y0((point) => point.y ?? 0)
        .y1((_, index) => upper.points[index]?.y ?? 0)
        .curve(CURVES[props.curve ?? "monotone"])(lower.points) ?? ""
    );
  };
  const bandPath = createMemo(() => (props.band ? pathBetween(props.band.lower, props.band.upper) : ""));
  const gapPath = createMemo(() => (props.gap ? pathBetween(props.gap.reference, props.gap.value) : ""));
  const gapSides = createMemo((): GapSide[] => {
    const gap = props.gap;
    const reference = gap && shape().lines.find((entry) => entry.key === gap.reference);
    if (!gap || !reference) return [];
    const frame = layout();
    const far = frame.width + frame.height;
    const clip = (edge: number) =>
      area<TrendPoint>()
        .defined((point) => point.y !== null)
        .x((point) => point.x)
        .y0(edge)
        .y1((point) => point.y ?? 0)
        .curve(CURVES[props.curve ?? "monotone"])(reference.points) ?? "";
    return [
      { side: gap.lowerIsBetter ? "negative" : "positive", id: `${id}-gap-above`, clip: clip(-far) },
      { side: gap.lowerIsBetter ? "positive" : "negative", id: `${id}-gap-below`, clip: clip(far * 2) },
    ];
  });
  const gapTone = (value: number, reference: number) => {
    const change = valueChange(reference, value);
    return signColor(props.gap?.lowerIsBetter ? -change : change);
  };

  const endMarkers = createMemo((): EndMarker[] => {
    const current = shape();
    const markers = endValues().flatMap((end) => {
      const point = current.lines.find((entry) => entry.key === end.key)?.points[end.index];
      if (!point || point.y === null) return [];
      return [
        {
          key: end.key,
          color: toneColor(end.color, end.value),
          x: point.x,
          y: point.y,
          label: formatValue(end.value),
        },
      ];
    });
    return spreadLabels(markers, layout().top, layout().bottom, isLive() ? LIVE_LABEL_SPACING : END_LABEL_SPACING);
  });

  const rowValues = createMemo(() => props.data.map((row) => xCell(row, props.x)));
  const plotBox = () => {
    const frame = layout();
    return { left: frame.left, right: frame.left + frame.plotWidth, top: frame.top, bottom: frame.bottom };
  };
  const forecastX = createMemo(() =>
    props.forecast ? xPosition(rowValues(), layout().xs, props.forecast.from) : null,
  );
  const forecastRow = createMemo(() => (props.forecast ? nearestRow(rowValues(), props.forecast.from) : null));
  const isForecastRow = (index: number) => {
    if (props.forecast?.all) return true;
    const start = forecastRow();
    return start !== null && forecastX() !== null && index > start;
  };

  const layers = createMemo((): Layer[] => {
    const frame = layout();
    const split = forecastX();
    const allForecast = props.forecast?.all === true;
    const sides: Side[] = profitLoss() ? ["positive", "negative"] : ["all"];
    const parts: Part[] = allForecast ? ["forecast"] : split === null ? ["all"] : ["actual", "forecast"];
    const zero = frame.value(0);
    const far = frame.width + frame.height;
    return sides.flatMap((side) =>
      parts.map((part) => {
        if (side === "all" && (part === "all" || allForecast)) return { side, part, clip: undefined, cut: undefined };
        const cutId = `${id}-cut-${side}-${part}`;
        const x0 = allForecast ? -far : part === "forecast" ? (split ?? 0) : -far;
        const x1 = allForecast ? far * 2 : part === "actual" ? (split ?? 0) : far * 2;
        const y0 = side === "negative" ? zero : -far;
        const y1 = side === "positive" ? zero : far * 2;
        return {
          side,
          part,
          clip: `url(#${cutId})`,
          cut: { id: cutId, x: x0, y: y0, width: Math.max(0, x1 - x0), height: Math.max(0, y1 - y0) },
        };
      }),
    );
  });
  const cuts = createMemo(() => layers().flatMap((layer) => (layer.cut ? [layer.cut] : [])));
  const sideColor = (side: Side, color: string) =>
    side === "positive" ? POSITIVE_COLOR : side === "negative" ? NEGATIVE_COLOR : color;
  const strokes = createMemo((): Stroke[] =>
    paths().flatMap((path, index) =>
      layers().map((layer) => ({
        key: path.key,
        d: path.line,
        color: sideColor(layer.side, path.color),
        fill: layer.side === "all" ? `url(#${id}-area-${index})` : `url(#${id}-area-${layer.side})`,
        clip: layer.clip,
        side: layer.side,
        forecast: layer.part === "forecast",
      })),
    ),
  );
  const areas = createMemo((): Stroke[] => {
    const byKey = new Map(paths().map((path) => [path.key, path.area]));
    return strokes().map((stroke) => ({ ...stroke, d: byKey.get(stroke.key) ?? "" }));
  });
  const isStrokeDimmed = (stroke: Stroke) => {
    const focused = toneFocus();
    return series.isDimmed(stroke.key) || (focused !== null && stroke.side !== "all" && stroke.side !== focused);
  };
  const strokeClass = (stroke: Stroke) => [
    "openbot-chart-line",
    {
      "is-dimmed": isStrokeDimmed(stroke),
      "is-forecast": stroke.forecast,
      "is-band-edge": isBandEdge(stroke.key),
      "is-reference": stroke.key === props.gap?.reference,
    },
  ];
  const zeroY = () => layout().value(0);
  const toneKeys = (): LegendKeys | undefined => {
    const gap = props.gap;
    if (!profitLoss() && !gap) return undefined;
    return {
      items: [
        ...(gap
          ? series.all().map((entry) => ({
              key: entry.key,
              label: entry.label,
              color: entry.color,
              ...(entry.key === gap.reference ? { mark: "dash" as const } : {}),
            }))
          : []),
        {
          key: "positive",
          label: t(gap ? "chart.gap.better" : "chart.profitLoss.positive"),
          color: POSITIVE_COLOR,
        },
        {
          key: "negative",
          label: t(gap ? "chart.gap.worse" : "chart.profitLoss.negative"),
          color: NEGATIVE_COLOR,
        },
      ],
      isDimmed: (key) => {
        const focused = toneFocus();
        return focused === null ? series.isDimmed(key) : focused !== key;
      },
      focus: (key) => {
        const isTone = key === "positive" || key === "negative";
        setToneFocus(isTone ? key : null);
        series.focus(isTone ? null : key);
      },
    };
  };
  const legendShown = () => (profitLoss() || props.gap ? (props.legend ?? true) : showLegend(props));

  const references = createMemo(() => {
    const frame = layout();
    const forecast = props.forecast;
    const forecastLine: ChartReferenceLine[] =
      forecast && !forecast.all && forecastX() !== null
        ? [{ axis: "x", at: forecast.from, label: forecastLabel() }]
        : [];
    return referenceShapes({
      lines: [...(props.referenceLines ?? []), ...forecastLine],
      areas: props.referenceAreas,
      box: plotBox(),
      horizontal: false,
      value: (value) => frame.value(value),
      cross: (value) => xPosition(rowValues(), frame.xs, value),
      crossPad: 0,
    });
  });

  const glyphs = createMemo(() => markerGlyphs(props.markers, rowValues(), layout().xs, plotBox()));
  const markerY = () => layout().top - MARKER_LIFT;

  const trends = createMemo((): TrendSegment[] => {
    const keys = trendKeys(
      props.trendLine,
      series.visible().map((entry) => entry.key),
    );
    if (keys.length === 0) return [];
    const frame = layout();
    const { start, end } = range();
    const split = forecastX() === null ? null : forecastRow();
    const last = Math.min(end, split ?? end);
    const from = frame.xs[start] ?? frame.left;
    const to = frame.xs[end] ?? from;
    return shape().lines.flatMap((entry) => {
      if (!keys.includes(entry.key)) return [];
      const points = entry.points.flatMap((point, index) =>
        index >= start && index <= last && point.y !== null ? [{ x: point.x, y: point.y }] : [],
      );
      const segment = trendSegment(entry.key, entry.color, points, from, to);
      return segment ? [segment] : [];
    });
  });

  const brushLines = createMemo((): BrushLine[] => {
    if (!hasBrush()) return [];
    const frame = layout();
    const scale = buildValueAxis(
      seriesValues(props.data, series.visible()),
      [BRUSH_HEIGHT - BRUSH_PAD, BRUSH_PAD],
      includeZero(),
    ).scale;
    const curve = CURVES[props.curve ?? "monotone"];
    return series.visible().map((entry) => {
      const points = props.data.map((row, index) => {
        const value = numericCell(row[entry.key]);
        return { x: frame.brushXs[index] ?? 0, y: value === null ? null : scale(value) };
      });
      return {
        key: entry.key,
        color: entry.color,
        d:
          line<TrendPoint>()
            .defined((point) => point.y !== null)
            .x((point) => point.x)
            .y((point) => point.y ?? 0)
            .curve(curve)(points) ?? "",
      };
    });
  });

  const hoverable = createMemo(() => {
    const { start, end } = range();
    return props.data.flatMap((row, index) =>
      index >= start && index <= end && series.visible().some((entry) => numericCell(row[entry.key]) !== null)
        ? [index]
        : [],
    );
  });

  const followed = createChartSync(
    () => props.syncId,
    rowKeys,
    () => hover.hover.index,
  );
  const inRange = (index: number | null) => index !== null && index >= range().start && index <= range().end;
  const activeIndex = () => {
    const dragged = dragRange();
    if (dragged?.active) return dragged.current;
    const own = hover.hover.index;
    if (own !== null) return inRange(own) ? own : null;
    const other = followed() ?? props.focusRow ?? null;
    return inRange(other) ? other : null;
  };
  const ownHover = () => hover.hover.index !== null;

  const active = createMemo((): ActiveState | undefined => {
    const index = activeIndex();
    const row = index === null ? undefined : props.data[index];
    if (index === null || !row) return undefined;
    const frame = layout();
    const x = frame.xs[index] ?? frame.left;
    const points = series.visible().flatMap((entry) => {
      const value = numericCell(row[entry.key]);
      if (value === null) return [];
      return [
        { key: entry.key, label: entry.label, color: toneColor(entry.color, value), value, y: frame.value(value) },
      ];
    });
    const anchor = hover.hover.offset ?? (frame.top + frame.bottom) / 2;
    return {
      index,
      x,
      y: Math.min(Math.max(anchor, frame.top), frame.bottom),
      placement: sidePlacement(x, frame.width),
      title: formatRowX(row),
      points,
    };
  });

  const shown = createMemo<ActiveState | undefined>((previous) => active() ?? previous);
  const isActive = () => active() !== undefined;
  const hoverX = createSpring(() => shown()?.x ?? 0, isActive);
  const hoverY = createSpring(() => shown()?.y ?? 0, isActive);
  const dragBox = createMemo(() => {
    const current = dragRange();
    if (!current?.active) return null;
    const frame = layout();
    const a = frame.xs[current.anchor] ?? frame.left;
    const b = frame.xs[current.current] ?? a;
    return { x: Math.min(a, b), width: Math.abs(b - a) };
  });
  const tip = createMemo((): { x: number; placement: TooltipPlacement } => {
    const point = { x: shown()?.x ?? 0, placement: shown()?.placement ?? "right" };
    const box = dragBox();
    if (!box) return point;
    const end = box.x + box.width;
    if (layout().width - end >= DRAG_TIP_ROOM) return { x: end, placement: "right" };
    return box.x >= DRAG_TIP_ROOM ? { x: box.x, placement: "left" } : point;
  });
  const tipX = createSpring(() => tip().x, isActive);
  const segment = createMemo(() => {
    const index = shown()?.index ?? 0;
    const frame = layout();
    const box = dragBox();
    if (box) return box;
    const { start, end } = range();
    const from = frame.xs[Math.max(start, index - HIGHLIGHT_REACH)] ?? frame.left;
    const to = frame.xs[Math.min(end, index + HIGHLIGHT_REACH)] ?? frame.left;
    return { x: from, width: Math.max(0, to - from) };
  });
  const segmentX = createSpring(() => segment().x, isActive, SOFT_SPRING);
  const segmentWidth = createSpring(() => segment().width, isActive, SOFT_SPRING);
  const rowTitles = createMemo(() => props.data.map(formatRowX), { lazy: true });
  const shownPoints = () => shown()?.points ?? [];
  const shownTitle = () => shown()?.title ?? "";
  const ready = () => layout().plotWidth > 0 && props.loading !== true;
  const intro = createIntro(ready, INTRO_MS);
  const animated = () => props.animate !== false;
  const trendIntro = () => animated() && intro();
  const fadesEdges = () => props.fadeEdges ?? endMarkerKind() === undefined;
  const marksMask = () => (fadesEdges() ? `url(#${id}-marks)` : undefined);
  const nearActive = (position: number, label: string) =>
    isActive() &&
    Math.abs(position - hoverX()) <
      (estimateLabelWidth([shownTitle()]) + estimateLabelWidth([label])) / 2 + LABEL_CLEAR_GAP;
  const selectRange = (next: RowWindow) => {
    setDragRange(null);
    setSelection(next.start === 0 && next.end === props.data.length - 1 ? null : next);
  };
  const canDragZoom = () => props.data.length > 3 && layout().plotWidth > 0;
  const nearestHoverable = (clientX: number, bounds: DOMRect) => {
    const indexes = hoverable();
    const nearest = nearestIndex(
      indexes.map((index) => layout().xs[index] ?? 0),
      clientX - bounds.left,
    );
    return nearest === null ? null : (indexes[nearest] ?? null);
  };
  const zoomToDrag = () => {
    const current = dragRange();
    if (!current?.active) return;
    setDragRange(null);
    hover.clear();
    const start = Math.min(current.anchor, current.current);
    const end = Math.max(current.anchor, current.current);
    if (end > start) selectRange({ start, end });
  };
  const finishDrag = (commit: boolean) => {
    const current = dragRange();
    if (!current || current.pinned) return;
    if (current.active) suppressClick = true;
    setDragRange(commit && current.active && current.anchor !== current.current ? { ...current, pinned: true } : null);
  };
  const stepDrag = (step: number, plotTop: number) => {
    const indexes = hoverable();
    const current = dragRange();
    const anchor = current?.anchor ?? activeIndex() ?? (step < 0 ? indexes.at(-1) : indexes[0]);
    if (anchor === undefined) return;
    const from = current?.current ?? anchor;
    const next = indexes[indexes.indexOf(from) + step] ?? from;
    hover.select(next, null);
    setDragRange({ anchor, current: next, startX: 0, plotTop, active: true, pinned: true });
  };
  const onKeyDown = (event: KeyboardEvent & { currentTarget: HTMLDivElement }) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (event.shiftKey && step !== 0 && canDragZoom()) {
      event.preventDefault();
      stepDrag(step, event.currentTarget.offsetTop);
      return;
    }
    if (dragRange()?.active && event.key === "Enter") {
      event.preventDefault();
      zoomToDrag();
      return;
    }
    if (event.key === "Escape" || event.key === "Home" || event.key === "End" || event.key.startsWith("Arrow"))
      setDragRange(null);
    hover.onKeyDown(event);
  };
  const zoomButton = createMemo(() => {
    const current = dragRange();
    const box = dragBox();
    if (!current?.pinned || !box || box.width <= 0) return null;
    const frame = layout();
    const center = box.x + box.width / 2;
    return {
      left: Math.min(Math.max(center, frame.left + ZOOM_BUTTON_ROOM), frame.width - ZOOM_BUTTON_ROOM),
      top: current.plotTop + frame.top + ZOOM_BUTTON_OFFSET,
    };
  });

  const notes = (): TooltipNote[] => {
    const index = shown()?.index ?? null;
    const forecastNote = index !== null && isForecastRow(index) ? [{ key: "forecast", label: forecastLabel() }] : [];
    return [...forecastNote, ...markerNotes(glyphs(), index)];
  };

  const dragRows = createMemo((): { title: string; rows: TooltipRow[] } | undefined => {
    const current = dragRange();
    if (!current?.active || current.anchor === current.current) return undefined;
    const first = props.data[Math.min(current.anchor, current.current)];
    const last = props.data[Math.max(current.anchor, current.current)];
    if (!first || !last) return undefined;
    return {
      title: `${formatRowX(first)} – ${formatRowX(last)}`,
      rows: series.visible().flatMap((entry) => {
        const from = numericCell(first[entry.key]);
        const to = numericCell(last[entry.key]);
        if (from === null || to === null) return [];
        return [{ key: entry.key, label: entry.label, color: entry.color, value: changeText(from, to, formatValue) }];
      }),
    };
  });
  const gapRow = (): TooltipRow[] => {
    const gap = props.gap;
    const value = shownPoints().find((point) => point.key === gap?.value)?.value;
    const reference = shownPoints().find((point) => point.key === gap?.reference)?.value;
    if (value === undefined || reference === undefined) return [];
    return [
      {
        key: "difference",
        label: t("chart.difference"),
        color: gapTone(value, reference),
        value: changeText(reference, value, formatValue),
      },
    ];
  };
  const pointRows = (): TooltipRow[] => [
    ...shownPoints().map((point) => ({
      key: point.key,
      label: point.label,
      color: point.color,
      value: formatValue(point.value),
    })),
    ...gapRow(),
  ];

  const tooltip = createMemo(
    (): TooltipState => ({
      visible: (ownHover() || dragRange()?.active === true) && isActive() && shownPoints().length > 0,
      x: tipX(),
      y: hoverY(),
      width: layout().width,
      placement: tip().placement,
      title: dragRows()?.title ?? shownTitle(),
      rows: dragRows()?.rows ?? pointRows(),
      notes: dragRows() ? [] : notes(),
    }),
  );

  return (
    <figure class="openbot-chart" aria-busy={ariaFlag(props.loading === true)}>
      <ChartHeader
        legend={legendShown()}
        series={series}
        zoomed={selection() !== null}
        onResetZoom={() => setSelection(null)}
        keys={toneKeys()}
      />
      <div
        ref={measure}
        class={["openbot-chart-plot", { "is-selecting": dragRange()?.active === true }]}
        style={plotStyle(props)}
        role="img"
        aria-label={props.title}
        data-interactive={props.onSelectPoint ? "" : undefined}
        tabindex="0"
        onClick={() => {
          if (suppressClick) {
            suppressClick = false;
            return;
          }
          const index = activeIndex();
          if (index !== null) props.onSelectPoint?.(index);
        }}
        onDblClick={() => {
          if (selection() !== null) setSelection(null);
        }}
        onPointerDown={(event) => {
          suppressClick = dragRange()?.pinned === true;
          setDragRange(null);
          if (event.button !== 0 || event.pointerType === "touch" || !canDragZoom()) return;
          const index = nearestHoverable(event.clientX, event.currentTarget.getBoundingClientRect());
          if (index === null) return;
          setDragRange({
            anchor: index,
            current: index,
            startX: event.clientX,
            plotTop: event.currentTarget.offsetTop,
            active: false,
            pinned: false,
          });
        }}
        onPointerMove={(event) => {
          if (dragRange()?.pinned) return;
          const bounds = event.currentTarget.getBoundingClientRect();
          const index = nearestHoverable(event.clientX, bounds);
          hover.select(index, event.clientY - bounds.top);
          const current = dragRange();
          if (!current || index === null) return;
          if ((event.buttons & 1) === 0) {
            setDragRange(null);
            return;
          }
          const activeDrag = current.active || Math.abs(event.clientX - current.startX) >= DRAG_ZOOM_THRESHOLD;
          if (activeDrag && !current.active) event.currentTarget.setPointerCapture(event.pointerId);
          if (activeDrag) setDragRange({ ...current, current: index, active: true });
        }}
        onPointerUp={() => finishDrag(true)}
        onPointerCancel={() => finishDrag(false)}
        onPointerLeave={() => {
          if (dragRange()?.active) return;
          setDragRange(null);
          hover.clear();
        }}
        onBlur={() => hover.clear()}
        onKeyDown={onKeyDown}
      >
        <Show when={props.loading !== true} fallback={<ChartSkeleton kind="trend" />}>
          <Show when={layout().plotWidth > 0}>
            <svg class="openbot-chart-svg" width={layout().width} height={layout().height} aria-hidden="true">
              <defs>
                <FadeMask
                  id={`${id}-grid`}
                  x={layout().left}
                  width={layout().plotWidth}
                  height={layout().height}
                  fade={GRID_FADE}
                />
                <Show when={fadesEdges()}>
                  <FadeMask
                    id={`${id}-marks`}
                    x={layout().left}
                    width={layout().plotWidth}
                    height={layout().height}
                    fade={LINE_FADE}
                  />
                </Show>
                <clipPath id={`${id}-highlight`}>
                  <rect x={segmentX()} y={-layout().height} width={segmentWidth()} height={layout().height * 3} />
                </clipPath>
                <clipPath id={`${id}-clip`}>
                  <rect
                    x={layout().left - CLIP_BLEED}
                    y={-layout().height}
                    width={layout().plotWidth + CLIP_BLEED * 2}
                    height={layout().height * 3}
                  />
                </clipPath>
                <For each={paths()} keyed={false}>
                  {(path, index) => (
                    <linearGradient id={`${id}-area-${index}`} x1="0" x2="0" y1="0" y2="1">
                      <stop class="openbot-chart-area-top" offset="0" stop-color={path().color} />
                      <stop offset="1" stop-color={path().color} stop-opacity="0" />
                    </linearGradient>
                  )}
                </For>
                <For each={cuts()} keyed={false}>
                  {(cut) => (
                    <clipPath id={cut().id}>
                      <rect x={cut().x} y={cut().y} width={cut().width} height={cut().height} />
                    </clipPath>
                  )}
                </For>
                <For each={gapSides()} keyed={false}>
                  {(side) => (
                    <clipPath id={side().id}>
                      <path d={side().clip} />
                    </clipPath>
                  )}
                </For>
                <Show when={profitLoss()}>
                  <linearGradient
                    id={`${id}-area-positive`}
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    x2="0"
                    y1={layout().top}
                    y2={zeroY()}
                  >
                    <stop class="openbot-chart-area-top" offset="0" stop-color={POSITIVE_COLOR} />
                    <stop offset="1" stop-color={POSITIVE_COLOR} stop-opacity="0" />
                  </linearGradient>
                  <linearGradient
                    id={`${id}-area-negative`}
                    gradientUnits="userSpaceOnUse"
                    x1="0"
                    x2="0"
                    y1={layout().bottom}
                    y2={zeroY()}
                  >
                    <stop class="openbot-chart-area-top" offset="0" stop-color={NEGATIVE_COLOR} />
                    <stop offset="1" stop-color={NEGATIVE_COLOR} stop-opacity="0" />
                  </linearGradient>
                </Show>
              </defs>
              <g mask={`url(#${id}-grid)`}>
                <For each={layout().yTicks} keyed={false}>
                  {(tick) => (
                    <line
                      class="openbot-chart-grid-line"
                      x1={layout().left}
                      x2={layout().left + layout().plotWidth}
                      y1={tick().position}
                      y2={tick().position}
                    />
                  )}
                </For>
                <ReferenceMarks shapes={references()} />
              </g>
              <g clip-path={`url(#${id}-clip)`}>
                <g
                  class={["openbot-chart-marks", { "openbot-chart-reveal": trendIntro(), "is-hovering": isActive() }]}
                  mask={marksMask()}
                >
                  <Show when={bandPath()}>
                    <path class="openbot-chart-area openbot-chart-range-fill" d={bandPath()} />
                  </Show>
                  <For each={gapSides()} keyed={false}>
                    {(side) => (
                      <path
                        class={[
                          "openbot-chart-gap",
                          { "is-dimmed": toneFocus() !== null && toneFocus() !== side().side },
                        ]}
                        d={gapPath()}
                        fill={side().side === "positive" ? POSITIVE_COLOR : NEGATIVE_COLOR}
                        clip-path={`url(#${side().id})`}
                      />
                    )}
                  </For>
                  <Show when={props.variant === "area" && !props.gap}>
                    <For each={areas()} keyed={false}>
                      {(fill) => (
                        <path
                          class={[
                            "openbot-chart-area",
                            { "is-dimmed": isStrokeDimmed(fill()), "is-forecast": fill().forecast },
                          ]}
                          d={fill().d}
                          fill={fill().fill}
                          clip-path={fill().clip}
                        />
                      )}
                    </For>
                  </Show>
                  <For each={strokes()} keyed={false}>
                    {(stroke) => (
                      <path
                        class={strokeClass(stroke())}
                        d={stroke().d}
                        stroke={stroke().color}
                        clip-path={stroke().clip}
                      />
                    )}
                  </For>
                  <g class="openbot-chart-highlight" clip-path={`url(#${id}-highlight)`}>
                    <For each={strokes()} keyed={false}>
                      {(stroke) => (
                        <path
                          class={strokeClass(stroke())}
                          d={stroke().d}
                          stroke={stroke().color}
                          clip-path={stroke().clip}
                        />
                      )}
                    </For>
                  </g>
                </g>
                <TrendMarks segments={trends()} isDimmed={series.isDimmed} intro={trendIntro()} />
              </g>
              <Show when={hasMarkers()}>
                <MarkerMarks glyphs={glyphs()} y={markerY()} bottom={layout().bottom} activeRow={activeIndex()} />
              </Show>
              <g class={["openbot-chart-ends", { "openbot-chart-end-intro": animated() && intro() }]}>
                <Show when={isLive()}>
                  <For each={endMarkers()} keyed={false}>
                    {(marker) => (
                      <g class={["openbot-chart-live", { "is-dimmed": series.isDimmed(marker().key) }]}>
                        <line
                          class="openbot-chart-live-guide"
                          x1={layout().left}
                          x2={marker().x}
                          y1={marker().y}
                          y2={marker().y}
                          stroke={marker().color}
                        />
                      </g>
                    )}
                  </For>
                </Show>
                <For each={endMarkers()} keyed={false}>
                  {(marker) => (
                    <circle
                      class={["openbot-chart-dot", { "is-dimmed": series.isDimmed(marker().key) }]}
                      cx={marker().x}
                      cy={marker().y}
                      r={DOT_RADIUS}
                      fill={marker().color}
                    />
                  )}
                </For>
              </g>
              <Show when={dragBox()}>
                {(box) => (
                  <rect
                    class="openbot-chart-drag-range"
                    x={box().x}
                    y={layout().top}
                    width={box().width}
                    height={Math.max(0, layout().bottom - layout().top)}
                    rx="4"
                  />
                )}
              </Show>
              <g class={["openbot-chart-hover", { "is-visible": isActive() }]}>
                <line
                  class="openbot-chart-crosshair"
                  x1={hoverX()}
                  x2={hoverX()}
                  y1={layout().top}
                  y2={layout().bottom}
                />
                <For each={shownPoints()} keyed={false}>
                  {(point) => {
                    const dotY = createSpring(() => point().y, isActive);
                    return (
                      <>
                        <circle
                          class="openbot-chart-dot-halo"
                          cx={hoverX()}
                          cy={dotY()}
                          r={HALO_RADIUS}
                          fill={point().color}
                        />
                        <circle
                          class="openbot-chart-dot"
                          cx={hoverX()}
                          cy={dotY()}
                          r={DOT_RADIUS}
                          fill={point().color}
                        />
                      </>
                    );
                  }}
                </For>
              </g>
            </svg>
            <div class="openbot-chart-labels" aria-hidden="true">
              <For each={layout().yTicks} keyed={false}>
                {(tick) => (
                  <span
                    class="openbot-chart-tick openbot-chart-tick-y"
                    style={{ left: `${layout().left - LABEL_GAP}px`, top: `${tick().position}px` }}
                  >
                    {tick().label}
                  </span>
                )}
              </For>
              <For each={layout().xTicks} keyed={false}>
                {(tick) => (
                  <span
                    class={["openbot-chart-tick", { "is-hidden": nearActive(tick().position, tick().label) }]}
                    style={{
                      left: `${tick().position}px`,
                      top: `${layout().bottom + X_LABEL_OFFSET}px`,
                      transform: xLabelTransform(tick().position, layout().width - tick().position),
                    }}
                  >
                    {tick().label}
                  </span>
                )}
              </For>
              <ReferenceLabels shapes={references()} />
              <Show when={hasMarkers()}>
                <MarkerLabels glyphs={glyphs()} y={markerY()} activeRow={activeIndex()} />
              </Show>
              <Show when={isLive()}>
                <For each={endMarkers()} keyed={false}>
                  {(marker) => (
                    <span
                      class={["openbot-chart-live-pulse", { "is-dimmed": series.isDimmed(marker().key) }]}
                      style={{
                        "--chart-live": marker().color,
                        left: `${marker().x - DOT_RADIUS}px`,
                        top: `${marker().y - DOT_RADIUS}px`,
                        width: `${DOT_RADIUS * 2}px`,
                        height: `${DOT_RADIUS * 2}px`,
                      }}
                    />
                  )}
                </For>
              </Show>
              <Show when={endMarkerKind() === "value" || isLive()}>
                <For each={endMarkers()} keyed={false}>
                  {(marker) => (
                    <span
                      class={[
                        "openbot-chart-end-label",
                        {
                          "openbot-chart-end-intro": animated() && intro(),
                          "is-dimmed": series.isDimmed(marker().key),
                          "is-live": isLive(),
                        },
                      ]}
                      style={{
                        "--chart-live": marker().color,
                        left: `${marker().x + DOT_RADIUS + END_LABEL_GAP}px`,
                        top: `${marker().labelY}px`,
                      }}
                    >
                      <RollingNumber value={marker().label} />
                    </span>
                  )}
                </For>
              </Show>
              <span
                class={["openbot-chart-x-pill", { "is-visible": isActive() }]}
                style={{
                  left: `${hoverX()}px`,
                  top: `${layout().bottom + X_LABEL_OFFSET}px`,
                  transform: xLabelTransform(hoverX(), layout().width - hoverX()),
                }}
              >
                <Show when={shown()}>{(point) => <DateTicker labels={rowTitles()} index={point().index} />}</Show>
              </span>
            </div>
            <ChartTooltip state={tooltip()} />
          </Show>
        </Show>
      </div>
      <Show when={zoomButton()}>
        {(place) => (
          <Button
            class="openbot-chart-zoom"
            variant="ghost"
            size="xs"
            style={{ left: `${place().left}px`, top: `${place().top}px` }}
            onClick={zoomToDrag}
          >
            {t("chart.range.zoom")}
          </Button>
        )}
      </Show>
      <Show when={hasBrush() && ready()}>
        <ChartBrush
          lines={brushLines()}
          positions={layout().brushXs}
          titles={rowTitles()}
          left={layout().left}
          plotWidth={layout().plotWidth}
          height={BRUSH_HEIGHT}
          window={range()}
          onChange={selectRange}
        />
      </Show>
      <ChartDataTable {...props} rowNote={(index) => (isForecastRow(index) ? forecastLabel() : undefined)} />
      <OverlayList
        markers={props.markers}
        lines={props.referenceLines}
        areas={props.referenceAreas}
        formatValue={formatValue}
        formatX={(value) => (props.formatX ?? defaultFormatX)(value)}
      />
    </figure>
  );
}

function clampRange(selection: RowWindow | null, count: number): RowWindow {
  const last = Math.max(0, count - 1);
  if (selection === null || count < 3) return { start: 0, end: last };
  const start = Math.min(Math.max(0, selection.start), last - 1);
  return { start, end: Math.min(Math.max(start + 1, selection.end), last) };
}

function lastValues(rows: readonly ChartRow[], visible: readonly ShownSeries[], range: RowWindow): EndValue[] {
  return visible.flatMap((entry) => {
    for (let index = range.end; index >= range.start; index -= 1) {
      const value = numericCell(rows[index]?.[entry.key]);
      if (value !== null) return [{ key: entry.key, color: entry.color, index, value }];
    }
    return [];
  });
}

function spreadLabels(
  markers: readonly Omit<EndMarker, "labelY">[],
  top: number,
  bottom: number,
  spacing: number,
): EndMarker[] {
  const sorted = [...markers].sort((left, right) => left.y - right.y);
  const placed: EndMarker[] = [];
  for (const marker of sorted) {
    const previous = placed.at(-1);
    const labelY = previous ? Math.max(marker.y, previous.labelY + spacing) : marker.y;
    placed.push({ ...marker, labelY });
  }
  const overflow = (placed.at(-1)?.labelY ?? bottom) - bottom;
  if (overflow <= 0) return placed;
  return placed.map((marker) => ({ ...marker, labelY: Math.max(top, marker.labelY - overflow) }));
}

function mixShape(from: TrendShape, to: TrendShape, progress: number): TrendShape {
  return {
    baseline: lerp(from.baseline, to.baseline, progress),
    lines: to.lines.map((target) => {
      const source = from.lines.find(
        (entry) => (target.label && entry.label === target.label) || entry.key === target.key,
      );
      return {
        ...target,
        points: mixPoints(source?.points, target.points, from.baseline, progress),
      };
    }),
  };
}
