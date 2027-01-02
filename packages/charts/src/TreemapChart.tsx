import {
  insetTreemapBox,
  type TreemapBox,
  type TreemapGroup,
  type TreemapPart,
  treemapBoxes,
  treemapGroups,
} from "@openbot/contracts/chart-treemap";
import type { ChatChartRow } from "@openbot/contracts/chat-chart";
import { Button } from "@openbot/ui/button";
import { RollingNumber } from "@openbot/ui/rolling-number";
import { useText } from "@openbot/ui/text";
import type { JSX } from "@solidjs/web";
import { createMemo, createSignal, For, onCleanup, Show } from "solid-js";
import { useChartFormat } from "./chart-format";
import { createChartHover } from "./chart-hover";
import { createSpring } from "./chart-motion";
import { ChartTableFallback, ChartTooltip, plotStyle, sidePlacement, type TooltipState } from "./chart-parts";
import { estimateLabelWidth } from "./chart-scales";
import { createElementSize } from "./chart-size";
import type { ChartValueFormat } from "./chart-types";
import { entityColor } from "./radial-rows";
import "./chart-head.css";
import "./treemap-chart.css";

const HEADER_HEIGHT = 32;
const GROUP_GAP = 3;
const PART_GAP = 1;
const HEADING_HEIGHT = 22;
const HEADING_MIN_WIDTH = 56;
const HEADING_MIN_HEIGHT = 52;
const HEADING_VALUE_WIDTH = 120;
const LABEL_MIN_WIDTH = 40;
const LABEL_MIN_HEIGHT = 24;
const VALUE_PADDING = 14;
const VALUE_MIN_HEIGHT = 40;
const LARGE_WIDTH = 128;
const LARGE_HEIGHT = 84;
const WEAKEST_TINT = 26;
const TINT_RANGE = 30;
const MOVE_MS = 460;
const STAGGER_MS = 28;
const MAX_STAGGER_MS = 420;
const DEFAULT_ASPECT = "2 / 1";

export type TreemapChartProps = Readonly<{
  rows: readonly ChatChartRow[];
  title: string;
  labelHeader?: string;
  valueLabel?: string;
  palette?: readonly string[] | undefined;
  height?: number;
  animate?: boolean;
  formatValue?: ChartValueFormat;
  formatShortValue?: ChartValueFormat;
}>;

type Cell = Readonly<{
  key: string;
  index: number;
  part: TreemapPart;
  group: TreemapGroup;
  box: TreemapBox;
  color: string;
  fill: string;
  hidden: boolean;
}>;

type Heading = Readonly<{ key: string; group: TreemapGroup; box: TreemapBox; color: string; hidden: boolean }>;

type Pointer = Readonly<{ x: number; y: number }>;

function boxStyle(box: TreemapBox): JSX.CSSProperties {
  return { left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` };
}

function rectStyle(box: TreemapBox): JSX.CSSProperties {
  return { x: `${box.x}px`, y: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px` };
}

function canOpen(group: TreemapGroup): boolean {
  return group.named && group.parts.length > 1;
}

export function TreemapChart(props: TreemapChartProps) {
  const { t } = useText();
  const [size, measure] = createElementSize();
  const [openedKey, setOpenedKey] = createSignal<string | null>(null);
  const [moving, setMoving] = createSignal(false);
  const [pointer, setPointer] = createSignal<Pointer | null>(null);
  const { formatValue: defaultFormatValue, formatShare, formatPreciseShare } = useChartFormat();
  const formatValue = (value: number) => (props.formatValue ?? defaultFormatValue)(value);
  const formatShortValue = (value: number) => (props.formatShortValue ?? formatValue)(value);
  let plot: HTMLDivElement | undefined;
  let moveTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(moveTimer));

  const groups = createMemo(() => treemapGroups(props.rows));
  const total = createMemo(() => groups().reduce((sum, group) => sum + group.value, 0));
  const opened = createMemo(() => groups().find((group) => group.key === openedKey() && canOpen(group)));
  const hasGroups = () => groups().some(canOpen);

  const layout = createMemo((): { cells: Cell[]; headings: Heading[] } => {
    const { width, height } = size();
    const frame = { x: 0, y: 0, width, height };
    const open = opened();
    const boxes = treemapBoxes(
      groups().map((group) => group.value),
      frame,
    );
    const openBox = open ? boxes[groups().indexOf(open)] : undefined;
    const zoomed = (box: TreemapBox): TreemapBox => {
      if (!openBox || openBox.width <= 0 || openBox.height <= 0) return box;
      const scaleX = width / openBox.width;
      const scaleY = height / openBox.height;
      return {
        x: (box.x - openBox.x) * scaleX,
        y: (box.y - openBox.y) * scaleY,
        width: box.width * scaleX,
        height: box.height * scaleY,
      };
    };
    const cells: Cell[] = [];
    const headings: Heading[] = [];
    for (const [groupIndex, group] of groups().entries()) {
      const outer = boxes[groupIndex] ?? frame;
      const isOpen = group === open;
      const color = entityColor(group.label, groupIndex, props.palette);
      const hasHeading =
        group.named && !isOpen && outer.width >= HEADING_MIN_WIDTH && outer.height >= HEADING_MIN_HEIGHT;
      const inner = isOpen
        ? frame
        : insetTreemapBox(outer, hasGroups() ? GROUP_GAP - PART_GAP : 0, hasHeading ? HEADING_HEIGHT : 0);
      if (hasHeading)
        headings.push({
          key: group.key,
          group,
          color,
          hidden: open !== undefined,
          box: zoomed({
            x: outer.x + GROUP_GAP,
            y: outer.y,
            width: outer.width - GROUP_GAP * 2,
            height: HEADING_HEIGHT,
          }),
        });
      const largest = group.parts[0]?.value ?? 1;
      const partBoxes = treemapBoxes(
        group.parts.map((part) => part.value),
        inner,
      );
      for (const [partIndex, part] of group.parts.entries()) {
        const box = partBoxes[partIndex] ?? inner;
        const tint = WEAKEST_TINT + TINT_RANGE * Math.sqrt(part.value / largest);
        cells.push({
          key: part.key,
          index: cells.length,
          part,
          group,
          color,
          fill: `color-mix(in oklab, oklch(from ${color} clamp(0.5, l, 0.7) c h) ${tint.toFixed(1)}%, var(--chart-treemap-base))`,
          hidden: open !== undefined && !isOpen,
          box: insetTreemapBox(isOpen || !open ? box : zoomed(box), PART_GAP, PART_GAP),
        });
      }
    }
    return { cells, headings };
  });

  const hover = createChartHover(() => {
    const open = opened();
    const cells = layout().cells;
    if (!open) return { start: 0, end: cells.length - 1 };
    const start = cells.findIndex((cell) => cell.group === open);
    return { start, end: start + open.parts.length - 1 };
  });
  const activeIndex = () => hover.hover.index;
  const activeCell = () => layout().cells[activeIndex() ?? -1];
  const isActive = () => activeCell() !== undefined;
  const isDimmed = (cell: Cell) => {
    const active = activeCell();
    if (!active) return false;
    return opened() || !active.group.named ? active !== cell : active.group !== cell.group;
  };

  const show = (group: TreemapGroup | null) => {
    setPointer(null);
    hover.clear();
    setMoving(true);
    clearTimeout(moveTimer);
    moveTimer = setTimeout(() => setMoving(false), MOVE_MS);
    setOpenedKey(group?.key ?? null);
  };
  const openCell = (cell: Cell | undefined) => {
    if (cell && !opened() && canOpen(cell.group)) show(cell.group);
  };
  const showFromButton = (group: TreemapGroup | null) => {
    show(group);
    plot?.focus({ preventScroll: true });
  };

  const anchor = createMemo((): Pointer | null => {
    const cell = activeCell();
    if (!cell) return null;
    return pointer() ?? { x: cell.box.x + cell.box.width / 2, y: cell.box.y + cell.box.height / 2 };
  });
  const shownAnchor = createMemo<Pointer | null>((previous) => anchor() ?? previous ?? null);
  const shownCell = createMemo<Cell | null>((previous) => activeCell() ?? previous ?? null);
  const tooltipX = createSpring(() => shownAnchor()?.x ?? 0, isActive);
  const tooltipY = createSpring(() => shownAnchor()?.y ?? 0, isActive);
  const tooltip = createMemo((): TooltipState => {
    const cell = shownCell();
    return {
      visible: isActive(),
      x: tooltipX(),
      y: tooltipY(),
      width: size().width,
      placement: sidePlacement(tooltipX(), size().width),
      title: cell ? (cell.group.named ? `${cell.group.label} / ${cell.part.label}` : cell.part.label) : "",
      rows: cell
        ? [
            {
              key: "value",
              label: props.valueLabel || t("chart.flow.value"),
              color: cell.color,
              value: formatValue(cell.part.value),
            },
            { key: "share", label: t("chart.radial.share"), value: formatPreciseShare(cell.part.value / total()) },
            ...(canOpen(cell.group)
              ? [
                  {
                    key: "group",
                    label: t("chart.treemap.shareOfGroup"),
                    value: formatPreciseShare(cell.part.value / cell.group.value),
                  },
                ]
              : []),
          ]
        : [],
    };
  });

  const grows = () => props.animate !== false;
  const introStyle = (index: number): JSX.CSSProperties => ({
    "animation-delay": `${Math.min(index * STAGGER_MS, MAX_STAGGER_MS)}ms`,
  });

  return (
    <figure class={["openbot-chart openbot-chart-treemap", { "is-moving": moving(), "is-open": !!opened() }]}>
      <div class="openbot-chart-head">
        <div class="openbot-chart-head-path">
          <Show when={opened()} fallback={<span>{props.labelHeader}</span>}>
            {(group) => (
              <>
                <Button variant="ghost" size="xs" onClick={() => showFromButton(null)}>
                  {t("chart.treemap.all")}
                </Button>
                <span aria-hidden="true">/</span>
                <span class="openbot-chart-head-place">{group().label}</span>
              </>
            )}
          </Show>
        </div>
        <div class="openbot-chart-head-total">
          <Show when={opened()}>
            {(group) => <span class="openbot-chart-head-share">{formatShare(group().value / total())}</span>}
          </Show>
          <span>{t("chart.radial.total")}</span>
          <strong>
            <RollingNumber value={formatValue(opened()?.value ?? total())} />
          </strong>
        </div>
      </div>
      <div
        ref={(element) => {
          plot = element;
          measure(element);
        }}
        class="openbot-chart-plot openbot-chart-treemap-plot"
        style={plotStyle({
          ...(props.height !== undefined ? { height: Math.max(0, props.height - HEADER_HEIGHT) } : {}),
          aspectRatio: DEFAULT_ASPECT,
        })}
        role="application"
        aria-label={props.title}
        tabindex="0"
        onPointerMove={(event) => {
          const bounds = event.currentTarget.getBoundingClientRect();
          setPointer({ x: event.clientX - bounds.left, y: event.clientY - bounds.top });
        }}
        onPointerLeave={() => {
          setPointer(null);
          hover.clear();
        }}
        onBlur={() => hover.clear()}
        onKeyDown={(event) => {
          if (event.target !== event.currentTarget) return;
          setPointer(null);
          if (event.key === "Enter" && isActive() && !opened()) {
            event.preventDefault();
            openCell(activeCell());
          } else if (event.key === "Escape" && opened()) {
            event.preventDefault();
            event.stopPropagation();
            show(null);
          } else hover.onKeyDown(event);
        }}
      >
        <Show when={size().width > 0 && size().height > 0}>
          <svg class="openbot-chart-treemap-svg" width={size().width} height={size().height} aria-hidden="true">
            <For each={layout().cells} keyed={(cell) => cell.key}>
              {(cell) => (
                <rect
                  class={[
                    "openbot-chart-treemap-cell",
                    {
                      "is-hidden": cell().hidden,
                      "is-dimmed": isDimmed(cell()),
                      "is-active": activeIndex() === cell().index,
                      "is-intro": grows(),
                    },
                  ]}
                  style={{ ...rectStyle(cell().box), ...introStyle(cell().index) }}
                  rx="4"
                  fill={cell().fill}
                />
              )}
            </For>
          </svg>
          <div class="openbot-chart-treemap-labels">
            <For each={layout().cells} keyed={(cell) => cell.key}>
              {(cell) => {
                const value = () => formatShortValue(cell().part.value);
                const fits = (width: number, height: number) =>
                  cell().box.width >= width && cell().box.height >= height;
                return (
                  <div
                    class={[
                      "openbot-chart-treemap-label",
                      {
                        "is-hidden": cell().hidden,
                        "is-dimmed": isDimmed(cell()),
                        "is-large": fits(LARGE_WIDTH, LARGE_HEIGHT),
                        "can-open": !opened() && canOpen(cell().group),
                        "is-intro": grows(),
                      },
                    ]}
                    style={{ ...boxStyle(cell().box), ...introStyle(cell().index) }}
                    aria-hidden="true"
                    onPointerEnter={() => hover.select(cell().index, null)}
                    onPointerMove={() => {
                      if (activeIndex() !== cell().index) hover.select(cell().index, null);
                    }}
                    onClick={() => openCell(cell())}
                  >
                    <Show when={fits(LABEL_MIN_WIDTH, LABEL_MIN_HEIGHT)}>
                      <span class="openbot-chart-treemap-name">{cell().part.label}</span>
                      <Show when={fits(estimateLabelWidth([value()]) + VALUE_PADDING, VALUE_MIN_HEIGHT)}>
                        <span class="openbot-chart-treemap-value">
                          <RollingNumber value={value()} />
                        </span>
                      </Show>
                    </Show>
                  </div>
                );
              }}
            </For>
            <For each={layout().headings} keyed={(heading) => heading.key}>
              {(heading) => (
                <button
                  type="button"
                  class={["openbot-chart-treemap-heading", { "is-hidden": heading().hidden }]}
                  style={boxStyle(heading().box)}
                  disabled={heading().hidden || !canOpen(heading().group)}
                  aria-label={t("chart.treemap.open", { name: heading().group.label })}
                  onPointerEnter={() => hover.clear()}
                  onClick={() => showFromButton(heading().group)}
                >
                  <span class="openbot-chart-treemap-heading-name">{heading().group.label}</span>
                  <Show when={heading().box.width >= HEADING_VALUE_WIDTH}>
                    <span class="openbot-chart-treemap-heading-value">{formatShortValue(heading().group.value)}</span>
                  </Show>
                </button>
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
            <thead>
              <tr>
                <th scope="col">{props.labelHeader}</th>
                <th scope="col">{props.valueLabel || t("chart.flow.value")}</th>
                <th scope="col">{t("chart.radial.share")}</th>
              </tr>
            </thead>
            <tbody>
              <For each={layout().cells} keyed={false}>
                {(cell) => (
                  <tr>
                    <th scope="row">
                      {cell().group.named ? `${cell().group.label} / ${cell().part.label}` : cell().part.label}
                    </th>
                    <td>{formatValue(cell().part.value)}</td>
                    <td>{formatPreciseShare(cell().part.value / total())}</td>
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
