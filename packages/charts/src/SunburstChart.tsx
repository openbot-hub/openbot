import { type SunburstNode, sunburstNodes } from "@openbot/contracts/chart-sunburst";
import type { ChatChartRow } from "@openbot/contracts/chat-chart";
import { Button } from "@openbot/ui/button";
import { useText } from "@openbot/ui/text";
import { createMemo, createSignal, createUniqueId, For, Show } from "solid-js";
import { useChartFormat } from "./chart-format";
import { ChartLegendList, type LegendListItem } from "./chart-legend-list";
import { createEnterClock, createMorph, lerp, REVEAL_EASE, tweenAt } from "./chart-motion";
import { ChartTableFallback, ChartTooltip, plotStyle } from "./chart-parts";
import { labelWidth } from "./chart-scales";
import { createElementSize } from "./chart-size";
import type { ChartValueFormat } from "./chart-types";
import { RadialCenter } from "./radial-center";
import { arcPath, clamp01, pointerAngle, polar } from "./radial-geometry";
import { createRadialHover, createRadialTooltip, type RadialTooltipTarget } from "./radial-hover";
import { entityColor } from "./radial-rows";
import "./radial-charts.css";
import "./sunburst-chart.css";

const DEFAULT_HEIGHT = 340;
const TAU = Math.PI * 2;
const EDGE = 6;
const INNER_SHARE = 0.34;
const MAX_RINGS = 3;
const MAX_RING_SHARE = 0.46;
const CENTER_INSET = 20;
const MIN_CENTER = 40;
const ARC_GAP = 1.6;
const RING_GAP = 2;
const CORNER = 3;
const MIN_SWEEP = 0.004;
const LABEL_LINE = 18;
const LABEL_PADDING = 7;
const LABEL_BASELINE = 4;
const LEVEL_TINTS = [86, 60, 42, 30];
const SIBLING_STEP = 4;
const MAX_SIBLING_STEPS = 4;
const ENTER_DELAY = 80;
const ENTER_STAGGER = 160;
const ENTER_MS = 1000;
const EDGE_TOLERANCE = 1e-9;

export type SunburstChartProps = Readonly<{
  rows: readonly ChatChartRow[];
  title: string;
  labelHeader?: string;
  valueLabel?: string;
  palette?: readonly string[] | undefined;
  legend?: boolean;
  height?: number;
  animate?: boolean;
  centerUnit?: string | undefined;
  formatValue?: ChartValueFormat;
  formatShortValue?: ChartValueFormat;
}>;

type Span = Readonly<{ from: number; to: number }>;

type Sight = Readonly<{ from: number; to: number; depth: number; rings: number }>;

type Scene = Readonly<{ sight: Sight; spans: ReadonlyMap<string, Span> }>;

type SunburstArc = Readonly<{
  node: SunburstNode;
  color: string;
  start: number;
  end: number;
  inner: number;
  outer: number;
  opacity: number;
}>;

function isInside(node: SunburstNode, parent: SunburstNode): boolean {
  return (
    node.root === parent.root &&
    node.depth >= parent.depth &&
    node.from >= parent.from - EDGE_TOLERANCE &&
    node.to <= parent.to + EDGE_TOLERANCE
  );
}

function textArc(middle: number, radius: number, half: number): string {
  const isUpright = Math.cos(middle) >= 0;
  const baseline = radius + (isUpright ? -LABEL_BASELINE : LABEL_BASELINE);
  const from = polar(middle + (isUpright ? -half : half), baseline);
  const to = polar(middle + (isUpright ? half : -half), baseline);
  const isLong = half * 2 > Math.PI ? 1 : 0;
  return `M${from.x},${from.y}A${baseline},${baseline},0,${isLong},${isUpright ? 1 : 0},${to.x},${to.y}`;
}

function mixScenes(from: Scene, to: Scene, progress: number): Scene {
  return {
    sight: {
      from: lerp(from.sight.from, to.sight.from, progress),
      to: lerp(from.sight.to, to.sight.to, progress),
      depth: lerp(from.sight.depth, to.sight.depth, progress),
      rings: lerp(from.sight.rings, to.sight.rings, progress),
    },
    spans: new Map(
      [...to.spans].map(([key, span]) => {
        const before = from.spans.get(key) ?? { from: span.from, to: span.from };
        return [key, { from: lerp(before.from, span.from, progress), to: lerp(before.to, span.to, progress) }];
      }),
    ),
  };
}

export function SunburstChart(props: SunburstChartProps) {
  const { t } = useText();
  const id = createUniqueId();
  const [size, measure] = createElementSize();
  const [openedKey, setOpenedKey] = createSignal<string | null>(null);
  const {
    formatValue: defaultFormatValue,
    formatShortValue: defaultShortValue,
    formatShare,
    formatPreciseShare,
  } = useChartFormat();
  const formatValue = (value: number) => (props.formatValue ?? defaultFormatValue)(value);
  const formatShortValue = (value: number) => (props.formatShortValue ?? props.formatValue ?? defaultShortValue)(value);
  const animate = () => props.animate !== false;
  let plot: HTMLDivElement | undefined;

  const nodes = createMemo(() => sunburstNodes(props.rows));
  const byKey = createMemo(() => new Map(nodes().map((node) => [node.key, node])));
  const total = createMemo(() => nodes().reduce((sum, node) => sum + (node.depth === 1 ? node.value : 0), 0));
  const opened = createMemo(() => {
    const node = byKey().get(openedKey() ?? "");
    return node && !node.leaf ? node : undefined;
  });
  const openedTotal = () => opened()?.value ?? total();
  const trail = createMemo(() => {
    const steps: SunburstNode[] = [];
    let node = opened();
    while (node) {
      steps.unshift(node);
      node = node.parent === null ? undefined : byKey().get(node.parent);
    }
    return steps;
  });
  const colorOf = (node: SunburstNode) => {
    const root = node.path.split(" / ")[0] ?? node.label;
    const color = entityColor(root, node.root, props.palette);
    const tint =
      (LEVEL_TINTS[node.depth - 1] ?? 30) -
      (node.depth === 1 ? 0 : Math.min(node.order, MAX_SIBLING_STEPS) * SIBLING_STEP);
    return `color-mix(in oklab, oklch(from ${color} clamp(0.5, l, 0.72) c h) ${tint}%, var(--chart-sunburst-base))`;
  };

  const targetScene = createMemo((): Scene => {
    const open = opened();
    const depth = open?.depth ?? 0;
    const deepest = Math.max(
      depth + 1,
      ...nodes().map((node) => (open === undefined || isInside(node, open) ? node.depth : 0)),
    );
    return {
      sight: {
        from: open?.from ?? 0,
        to: open?.to ?? 1,
        depth,
        rings: Math.min(MAX_RINGS, deepest - depth),
      },
      spans: new Map(nodes().map((node) => [node.key, { from: node.from, to: node.to }])),
    };
  });
  const scene = createMorph({
    target: targetScene,
    trigger: () => [openedKey(), nodes()],
    mix: mixScenes,
    enabled: animate,
  });

  const frame = createMemo(() => {
    const { width, height } = size();
    const outer = Math.max(0, Math.min(width, height) / 2 - EDGE);
    return { width, height, cx: width / 2, cy: height / 2, inner: outer * INNER_SHARE, outer };
  });
  const elapsed = createEnterClock(
    () => frame().outer > 0,
    () => ENTER_DELAY + ENTER_STAGGER * MAX_RINGS + ENTER_MS,
    animate,
  );
  const sweep = (depth: number) => tweenAt(elapsed(), ENTER_DELAY + ENTER_STAGGER * (depth - 1), ENTER_MS, REVEAL_EASE);

  const arcs = createMemo((): SunburstArc[] => {
    const { sight, spans } = scene();
    const { inner, outer } = frame();
    const ring = Math.min((outer - inner) / Math.max(1, sight.rings), outer * MAX_RING_SHARE);
    const length = sight.to - sight.from || 1;
    return nodes().map((node) => {
      const span = spans.get(node.key) ?? node;
      const level = node.depth - sight.depth - 1;
      const turn = TAU * sweep(node.depth);
      const start = clamp01((span.from - sight.from) / length) * turn;
      const end = clamp01((span.to - sight.from) / length) * turn;
      const from = Math.max(inner, inner + level * ring);
      const to = Math.min(inner + ring * sight.rings, inner + (level + 1) * ring) - RING_GAP;
      return {
        node,
        color: colorOf(node),
        start,
        end,
        inner: from,
        outer: Math.max(from, to),
        opacity: clamp01(Math.min(1 + level, sight.rings - level)),
      };
    });
  });
  const isShown = (arc: SunburstArc) =>
    arc.opacity > 0.01 && arc.end - arc.start > MIN_SWEEP && arc.outer - arc.inner > 0.5;

  const reachable = createMemo(() => {
    const { sight } = targetScene();
    const open = opened();
    return nodes().filter(
      (node) =>
        node.depth > sight.depth &&
        node.depth <= sight.depth + sight.rings &&
        (open === undefined || isInside(node, open)),
    );
  });
  const hover = createRadialHover(() => reachable().length);
  const activeNode = () => {
    const index = hover.active();
    return index === null ? undefined : reachable()[index];
  };
  const isFaded = (node: SunburstNode) => {
    const active = activeNode();
    return active !== undefined && !isInside(node, active) && !isInside(active, node);
  };
  const hitNode = (x: number, y: number): number | null => {
    const dx = x - frame().cx;
    const dy = y - frame().cy;
    const distance = Math.hypot(dx, dy);
    const angle = pointerAngle(dx, dy);
    const hit = arcs().find(
      (arc) =>
        isShown(arc) &&
        distance >= arc.inner &&
        distance <= arc.outer + RING_GAP &&
        angle >= arc.start &&
        angle <= arc.end,
    );
    const index = hit ? reachable().indexOf(hit.node) : -1;
    return index < 0 ? null : index;
  };

  const show = (node: SunburstNode | undefined) => {
    hover.clear();
    hover.link(null);
    setOpenedKey(node?.key ?? null);
  };
  const showFromButton = (node: SunburstNode | undefined) => {
    show(node);
    plot?.focus({ preventScroll: true });
  };
  const goBack = () => show(byKey().get(opened()?.parent ?? ""));
  const canOpen = (node: SunburstNode | undefined): node is SunburstNode => node !== undefined && !node.leaf;
  const isCenter = (x: number, y: number) => Math.hypot(x - frame().cx, y - frame().cy) < frame().inner;
  const [overCenter, setOverCenter] = createSignal(false);

  const centerSize = () => frame().inner * 2 - CENTER_INSET;
  const showsCenter = () => centerSize() >= MIN_CENTER;
  const centerValue = () => {
    const value = activeNode()?.value ?? openedTotal();
    return props.centerUnit ? defaultShortValue(value) : formatShortValue(value);
  };
  const centerLabel = () => {
    const node = activeNode();
    if (node) return `${node.label} · ${formatShare(node.value / openedTotal())}`;
    return opened()?.label ?? t("chart.radial.total");
  };
  const tooltipTarget = (): RadialTooltipTarget | null => {
    const index = hover.own();
    const node = index === null ? undefined : reachable()[index];
    if (!node || showsCenter()) return null;
    const arc = arcs().find((entry) => entry.node === node);
    if (!arc) return null;
    const middle = polar((arc.start + arc.end) / 2, (arc.inner + arc.outer) / 2);
    const anchor = hover.pointer() ?? { x: frame().cx + middle.x, y: frame().cy + middle.y };
    const parent = byKey().get(node.parent ?? "");
    return {
      title: node.path,
      x: anchor.x,
      y: anchor.y,
      rows: [
        {
          key: "value",
          label: props.valueLabel || t("chart.flow.value"),
          color: arc.color,
          value: formatValue(node.value),
        },
        { key: "share", label: t("chart.radial.share"), value: formatPreciseShare(node.value / total()) },
        ...(parent
          ? [
              {
                key: "group",
                label: t("chart.treemap.shareOfGroup"),
                value: formatPreciseShare(node.value / parent.value),
              },
            ]
          : []),
      ],
    };
  };
  const tooltip = createRadialTooltip(tooltipTarget, frame, animate);

  const labels = createMemo(() =>
    arcs().flatMap((arc) => {
      if (!isShown(arc) || arc.opacity < 0.99 || arc.outer - arc.inner < LABEL_LINE) return [];
      const radius = (arc.inner + arc.outer) / 2;
      const length = labelWidth(arc.node.label);
      if ((arc.end - arc.start) * radius < length + LABEL_PADDING * 2) return [];
      return [
        {
          key: arc.node.key,
          node: arc.node,
          color: arc.color,
          path: textArc((arc.start + arc.end) / 2, radius, (length / 2 + LABEL_PADDING) / radius),
        },
      ];
    }),
  );

  const legendNodes = createMemo(() => {
    const depth = (opened()?.depth ?? 0) + 1;
    return reachable().filter((node) => node.depth === depth);
  });
  const legendItems = createMemo((): LegendListItem[] =>
    legendNodes().map((node) => ({
      key: node.key,
      label: node.label,
      color: colorOf(node),
      value: formatValue(node.value),
      share: formatShare(node.value / openedTotal()),
      progress: node.value / openedTotal(),
    })),
  );
  const activeLegend = () => {
    const active = activeNode();
    const index = active ? legendNodes().findIndex((node) => isInside(active, node)) : -1;
    return index < 0 ? null : index;
  };

  return (
    <figure class="openbot-chart openbot-chart-radial openbot-chart-sunburst">
      <div class="openbot-chart-radial-body">
        <div
          ref={(element) => {
            plot = element;
            measure(element);
          }}
          class={[
            "openbot-chart-plot",
            { "can-open": canOpen(activeNode()), "can-close": overCenter() && opened() !== undefined },
          ]}
          style={plotStyle({ height: props.height ?? DEFAULT_HEIGHT })}
          role="application"
          aria-label={props.title}
          tabindex="0"
          onPointerMove={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const x = event.clientX - bounds.left;
            const y = event.clientY - bounds.top;
            setOverCenter(isCenter(x, y));
            hover.point(hitNode(x, y), { x, y });
          }}
          onPointerLeave={() => {
            setOverCenter(false);
            hover.clear();
          }}
          onBlur={() => hover.clear()}
          onClick={(event) => {
            const bounds = event.currentTarget.getBoundingClientRect();
            const x = event.clientX - bounds.left;
            const y = event.clientY - bounds.top;
            if (isCenter(x, y)) {
              if (opened()) goBack();
              return;
            }
            const node = reachable()[hitNode(x, y) ?? -1];
            if (canOpen(node)) show(node);
          }}
          onKeyDown={(event) => {
            if (event.target !== event.currentTarget) return;
            const node = activeNode();
            if (event.key === "Enter" && canOpen(node)) {
              event.preventDefault();
              show(node);
            } else if (event.key === "Escape" && opened()) {
              event.preventDefault();
              event.stopPropagation();
              goBack();
            } else hover.keyDown(event);
          }}
        >
          <Show when={frame().outer > 0}>
            <svg class="openbot-chart-svg" width={frame().width} height={frame().height} aria-hidden="true">
              <g transform={`translate(${frame().cx},${frame().cy})`}>
                <For each={arcs()} keyed={(arc) => arc.node.key}>
                  {(arc) => (
                    <path
                      class={["openbot-chart-sunburst-arc", { "is-faded": isFaded(arc().node) }]}
                      d={
                        isShown(arc())
                          ? arcPath({
                              inner: arc().inner,
                              outer: arc().outer,
                              start: arc().start,
                              end: arc().end,
                              corner: CORNER,
                              pad: ARC_GAP / frame().outer,
                              padRadius: frame().outer,
                            })
                          : ""
                      }
                      fill={arc().color}
                      fill-opacity={arc().opacity}
                    />
                  )}
                </For>
                <For each={labels()} keyed={(label) => label.key}>
                  {(label, index) => (
                    <g
                      class={[
                        "openbot-chart-on-fill openbot-chart-sunburst-label",
                        { "is-faded": isFaded(label().node) },
                      ]}
                      style={{ "--chart-fill": label().color }}
                    >
                      <defs>
                        <path id={`${id}-${index()}`} d={label().path} />
                      </defs>
                      <text>
                        <textPath href={`#${id}-${index()}`} startOffset="50%">
                          {label().node.label}
                        </textPath>
                      </text>
                    </g>
                  )}
                </For>
              </g>
            </svg>
            <div class="openbot-chart-labels" aria-hidden="true">
              <Show when={showsCenter()}>
                <RadialCenter
                  x={frame().cx}
                  y={frame().cy}
                  width={centerSize()}
                  value={centerValue()}
                  unit={props.centerUnit}
                  label={centerLabel()}
                />
              </Show>
            </div>
            <Show when={trail().length > 0}>
              <div class="openbot-chart-sunburst-trail">
                <Button variant="ghost" size="xs" onClick={() => showFromButton(undefined)}>
                  {t("chart.treemap.all")}
                </Button>
                <For each={trail()} keyed={false}>
                  {(node, index) => (
                    <>
                      <span aria-hidden="true">/</span>
                      <Show
                        when={index < trail().length - 1}
                        fallback={<span class="openbot-chart-sunburst-place">{node().label}</span>}
                      >
                        <Button variant="ghost" size="xs" onClick={() => showFromButton(node())}>
                          {node().label}
                        </Button>
                      </Show>
                    </>
                  )}
                </For>
              </div>
            </Show>
            <ChartTooltip state={tooltip()} />
          </Show>
        </div>
        <Show when={props.legend ?? true}>
          <ChartLegendList
            items={legendItems()}
            active={activeLegend()}
            onActive={(index) => {
              const node = index === null ? undefined : legendNodes()[index];
              hover.link(node ? reachable().indexOf(node) : null);
            }}
            maxHeight={props.height}
          />
        </Show>
      </div>
      <ChartTableFallback>
        <div class="openbot-chart-sr-only">
          <table>
            <caption>{props.title}</caption>
            <thead>
              <tr>
                <th scope="col">{props.labelHeader}</th>
                <th scope="col">{props.valueLabel || t("chart.flow.value")}</th>
                <th scope="col">{t("chart.radial.share")}</th>
              </tr>
            </thead>
            <tbody>
              <For each={nodes()} keyed={false}>
                {(node) => (
                  <tr>
                    <th scope="row">{node().path}</th>
                    <td>{formatValue(node().value)}</td>
                    <td>{formatPreciseShare(node().value / total())}</td>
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
