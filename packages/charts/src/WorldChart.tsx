import type { ChatChartRow } from "@openbot/contracts/chat-chart";
import { ChartViewTabs } from "@openbot/ui/chart-view-tabs";
import { useText } from "@openbot/ui/text";
import {
  createEffect,
  createMemo,
  createSignal,
  createUniqueId,
  For,
  flush,
  Show,
  untrack,
  useContext,
} from "solid-js";
import { useChartFormat } from "./chart-format";
import { createChartHover } from "./chart-hover";
import { ChartIntro, createSpring, prefersReducedMotion } from "./chart-motion";
import { ChartTableFallback, ChartTooltip, plotStyle, sidePlacement, type TooltipState } from "./chart-parts";
import { labelWidth } from "./chart-scales";
import { createElementSize } from "./chart-size";
import type { ChartValueFormat } from "./chart-types";
import { createGlobeTurn } from "./globe-motion";
import type { CountryValues } from "./world-countries";
import {
  countryCenter,
  globeProjection,
  globeRadius,
  graticulePath,
  isBehindGlobe,
  isPointCountry,
  isRegion,
  type LonLat,
  labelPlace,
  placePoint,
  regionProjection,
  shapeWriter,
  turnDegrees,
  type WorldView,
  worldLands,
  worldProjection,
} from "./world-map";
import { worldScale } from "./world-scale";
import "./chart-head.css";
import "./world-chart.css";

const HEADER_HEIGHT = 38;
const LEGEND_HEIGHT = 34;
const MIN_LEGEND_HEIGHT = 190;
const OVER_LEGEND_HEIGHT = 300;
const OVER_LEGEND_WIDTH = 380;
const MIN_LABELED_WORLD_WIDTH = 420;
const WORLD_ASPECT = 2;
const DEFAULT_ASPECT = "2 / 1";
const POINT_RADIUS = 4;
const SHAPE_DIGITS = 1;
const DRAG_FROM = 4;
const INTRO_TURN = -80;
const INTRO_MS = 1500;
const TURN_MS = 800;
const WAVE_MS = 520;
const GLOW_REACH = 1.12;
const GLOBE_LEAN = 0.6;
const VALUE_HEIGHT = 12;
const HALF_TURN = 180;
const HOME: LonLat = [10, 20];

const VIEW_TEXT = {
  region: "chart.map.region",
  world: "chart.map.world",
  globe: "chart.map.globe",
} as const;

export type WorldChartProps = Readonly<{
  values: CountryValues;
  rows: readonly ChatChartRow[];
  title: string;
  globe?: boolean;
  color?: string | undefined;
  labelHeader?: string;
  valueLabel?: string;
  height?: number;
  animate?: boolean | undefined;
  formatValue?: ChartValueFormat;
  formatShortValue?: ChartValueFormat;
}>;

type Pointer = Readonly<{ x: number; y: number }>;

type ActiveCountry = Readonly<{ code: string; index: number | null; value: number | null }>;

export function WorldChart(props: WorldChartProps) {
  const { t, locale } = useText();
  const id = createUniqueId();
  const [size, measure] = createElementSize();
  const { formatValue: defaultFormatValue, formatShortValue: defaultShortValue } = useChartFormat();
  const formatValue = (value: number) => (props.formatValue ?? defaultFormatValue)(value);
  const formatShortValue = (value: number) => (props.formatShortValue ?? props.formatValue ?? defaultShortValue)(value);
  const plays = useContext(ChartIntro) && !prefersReducedMotion();

  const known = () => props.values.known;
  const codes = createMemo(() => known().map((entry) => entry.code));
  const places = createMemo(() => new Map(known().map((entry, index) => [entry.code, index])));
  const scale = createMemo(() => worldScale(known(), props.color ?? "var(--chart-1)"));
  const hasRegion = createMemo(() => isRegion(codes()));
  const views = createMemo((): WorldView[] => (hasRegion() ? ["region", "world", "globe"] : ["world", "globe"]));
  const [chosen, setChosen] = createSignal<WorldView | null>(null);
  const view = createMemo((): WorldView => {
    const wanted = chosen() ?? (props.globe ? "globe" : "region");
    return views().includes(wanted) ? wanted : "world";
  });
  const names = createMemo(() => new Intl.DisplayNames([locale()], { type: "region" }));
  const countryName = (code: string) => names().of(code) ?? code;

  const topCode = createMemo(() => codes()[0] ?? "");
  const home = (): LonLat => {
    const center = countryCenter(topCode());
    return center ? [center[0], center[1] * GLOBE_LEAN] : HOME;
  };
  const turn = createGlobeTurn(untrack(home));
  const ready = () => size().width > 0 && size().height > 0;
  const animates = () => plays && props.animate !== false;
  const showsGlobe = createMemo(() => ready() && view() === "globe");
  let began = false;
  createEffect(
    () => ({ shown: showsGlobe(), target: home() }),
    ({ shown, target }) => {
      if (!shown) return;
      if (began || !animates()) turn.turnTo(target, began && animates() ? TURN_MS : 0);
      else {
        turn.moveTo([target[0] + INTRO_TURN, target[1]]);
        turn.turnTo(target, INTRO_MS);
      }
      began = true;
    },
  );

  const projection = createMemo(() => {
    const frame = size();
    if (view() === "globe") return globeProjection(turn.center(), frame);
    return view() === "region" ? regionProjection(codes(), frame) : worldProjection(frame);
  });
  const paths = createMemo(() => {
    const write = shapeWriter(projection(), SHAPE_DIGITS);
    const center = view() === "globe" ? turn.center() : null;
    return worldLands().map((land) => (center && isBehindGlobe(land, center) ? "" : write(land.shape)));
  });
  const pointOf = (code: string) => {
    const center = countryCenter(code);
    if (!center) return null;
    return placePoint(projection(), center, view() === "globe" ? turn.center() : undefined);
  };
  const points = createMemo(() =>
    known().flatMap((entry) => {
      const place = isPointCountry(entry.code) ? pointOf(entry.code) : null;
      return place ? [{ code: entry.code, x: place[0], y: place[1], fill: scale().fill(entry.value) }] : [];
    }),
  );
  const valueLabels = createMemo(() => {
    if (view() === "globe") return [];
    const frame = size();
    if (view() === "world" && Math.min(frame.width, frame.height * WORLD_ASPECT) < MIN_LABELED_WORLD_WIDTH) return [];
    return known().flatMap((entry) => {
      const text = formatShortValue(entry.value);
      const place = labelPlace(projection(), entry.code, labelWidth(text), VALUE_HEIGHT);
      return place ? [{ key: entry.code, text, x: place[0], y: place[1], fill: scale().fill(entry.value) }] : [];
    });
  });
  const fillOf = (code: string | null) => {
    const index = code === null ? undefined : places().get(code);
    const entry = index === undefined ? undefined : known()[index];
    return entry ? scale().fill(entry.value) : undefined;
  };
  const waveDelay = (center: LonLat) => Math.round(((center[0] + HALF_TURN) / (HALF_TURN * 2)) * WAVE_MS);

  const hover = createChartHover(() => ({ start: 0, end: known().length - 1 }));
  const [blank, setBlank] = createSignal<string | null>(null);
  const [pointer, setPointer] = createSignal<Pointer | null>(null);
  const clear = () => {
    setPointer(null);
    setBlank(null);
    hover.clear();
  };
  const active = createMemo((): ActiveCountry | undefined => {
    const index = hover.hover.index;
    const entry = index === null ? undefined : known()[index];
    if (entry) return { code: entry.code, index, value: entry.value };
    const code = blank();
    return code === null ? undefined : { code, index: null, value: null };
  });
  const isActive = () => active() !== undefined;
  const pointAt = (target: EventTarget | null, at: Pointer) => {
    const code = target instanceof Element ? target.getAttribute("data-country") : null;
    const index = code === null ? undefined : places().get(code);
    setPointer(code === null ? null : at);
    setBlank(index === undefined ? code : null);
    if (hover.hover.index !== (index ?? null)) hover.select(index ?? null, null);
  };
  const activeShape = createMemo(() => {
    const code = active()?.code;
    if (code === undefined) return "";
    const index = worldLands().findIndex((land) => land.code === code);
    return paths()[index] ?? "";
  });
  const activePoint = () => points().find((point) => point.code === active()?.code);

  const anchor = createMemo((): Pointer | null => {
    const country = active();
    if (!country) return null;
    const at = pointer();
    if (at) return at;
    const place = pointOf(country.code);
    return place ? { x: place[0], y: place[1] } : { x: size().width / 2, y: size().height / 2 };
  });
  const shownAnchor = createMemo<Pointer | null>((previous) => anchor() ?? previous ?? null);
  const shownCountry = createMemo<ActiveCountry | undefined>((previous) => active() ?? previous);
  const tooltipX = createSpring(() => shownAnchor()?.x ?? 0, isActive);
  const tooltipY = createSpring(() => shownAnchor()?.y ?? 0, isActive);
  const tooltip = createMemo((): TooltipState => {
    const country = shownCountry();
    const label = props.valueLabel || t("chart.flow.value");
    const value = country?.value ?? null;
    return {
      visible: isActive(),
      x: tooltipX(),
      y: tooltipY(),
      width: size().width,
      placement: sidePlacement(tooltipX(), size().width),
      title: country ? countryName(country.code) : "",
      rows:
        value === null
          ? [{ key: "value", label, value: t("chart.map.noData") }]
          : [
              { key: "value", label, color: scale().fill(value), value: formatValue(value) },
              {
                key: "rank",
                label: t("chart.map.rank"),
                value: `${(country?.index ?? 0) + 1} / ${known().length}`,
              },
            ],
    };
  });

  const [dragging, setDragging] = createSignal(false);
  let held: Pointer | null = null;
  const at = (event: PointerEvent & { currentTarget: HTMLElement }): Pointer => {
    const bounds = event.currentTarget.getBoundingClientRect();
    return { x: event.clientX - bounds.left, y: event.clientY - bounds.top };
  };
  const letGo = () => {
    held = null;
    if (!dragging()) return;
    setDragging(false);
    turn.release();
  };

  const showsLegend = () => props.height === undefined || props.height >= MIN_LEGEND_HEIGHT;
  const legendIsOver = () =>
    props.height !== undefined &&
    props.height < OVER_LEGEND_HEIGHT &&
    size().width >= OVER_LEGEND_WIDTH &&
    view() !== "region" &&
    props.values.unknown.length === 0;
  const plotHeight = () =>
    props.height === undefined
      ? {}
      : { height: Math.max(0, props.height - HEADER_HEIGHT - (showsLegend() && !legendIsOver() ? LEGEND_HEIGHT : 0)) };
  const markerPosition = () => {
    const value = active()?.value ?? null;
    return value === null ? null : scale().position(value);
  };
  const shownMarker = createMemo<number>((previous) => markerPosition() ?? previous ?? 0);
  const globeBox = () => ({ x: size().width / 2, y: size().height / 2, radius: globeRadius(size()) });

  return (
    <figure class="openbot-chart openbot-chart-world">
      <div class="openbot-chart-head">
        <div class="openbot-chart-head-path">
          <span class="openbot-chart-world-measure">{props.valueLabel}</span>
        </div>
        <ChartViewTabs
          views={views().map((entry) => ({ label: t(VIEW_TEXT[entry]) }))}
          selected={views().indexOf(view())}
          label={t("chart.map.view")}
          onSelect={(index) => {
            clear();
            setChosen(views()[index] ?? null);
          }}
        />
      </div>
      <div
        ref={measure}
        class={[
          "openbot-chart-plot openbot-chart-world-plot",
          { "is-globe": view() === "globe", "is-held": dragging() },
        ]}
        style={plotStyle({ ...plotHeight(), aspectRatio: DEFAULT_ASPECT })}
        role="application"
        aria-label={props.title}
        tabindex="0"
        onPointerDown={(event) => {
          const place = at(event);
          pointAt(event.target, place);
          if (view() !== "globe") return;
          turn.stop();
          held = place;
        }}
        onPointerMove={(event) => {
          const place = at(event);
          if (!held) {
            pointAt(event.target, place);
            return;
          }
          const moved = { x: place.x - held.x, y: place.y - held.y };
          if (!dragging()) {
            if (Math.hypot(moved.x, moved.y) < DRAG_FROM) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            clear();
            setDragging(true);
          }
          held = place;
          const radius = globeBox().radius;
          turn.dragBy(-turnDegrees(moved.x, radius), turnDegrees(moved.y, radius));
        }}
        onPointerUp={letGo}
        onPointerCancel={letGo}
        onPointerLeave={(event) => {
          if (!dragging()) held = null;
          if (event.pointerType !== "touch") clear();
        }}
        onBlur={clear}
        onKeyDown={(event) => {
          setPointer(null);
          setBlank(null);
          hover.onKeyDown(event);
          if (!event.defaultPrevented) return;
          flush();
          const center = countryCenter(active()?.code ?? "");
          if (center && view() === "globe") turn.turnTo(center, TURN_MS);
        }}
      >
        <Show when={ready()}>
          <For each={[view()]}>
            {(shown) => (
              <svg
                class="openbot-chart-svg openbot-chart-world-svg"
                width={size().width}
                height={size().height}
                aria-hidden="true"
              >
                <Show when={shown === "globe"}>
                  <defs>
                    <radialGradient id={`${id}-glow`}>
                      <stop offset={1 / GLOW_REACH} class="openbot-chart-world-glow-near" />
                      <stop offset="1" class="openbot-chart-world-glow-far" />
                    </radialGradient>
                    <radialGradient id={`${id}-sea`} cx="0.36" cy="0.3" r="0.8">
                      <stop offset="0" class="openbot-chart-world-sea-lit" />
                      <stop offset="1" class="openbot-chart-world-sea-deep" />
                    </radialGradient>
                  </defs>
                  <circle
                    class="openbot-chart-world-sea"
                    cx={globeBox().x}
                    cy={globeBox().y}
                    r={globeBox().radius * GLOW_REACH}
                    fill={`url(#${id}-glow)`}
                  />
                  <circle
                    class="openbot-chart-world-sea"
                    cx={globeBox().x}
                    cy={globeBox().y}
                    r={globeBox().radius}
                    fill={`url(#${id}-sea)`}
                  />
                  <path class="openbot-chart-world-lines" d={graticulePath(projection())} />
                </Show>
                <g class={["openbot-chart-world-lands", { "is-near": shown === "region" }]}>
                  <For each={worldLands()} keyed={false}>
                    {(land, index) => (
                      <path
                        class={[
                          "openbot-chart-world-land",
                          {
                            "has-value": fillOf(land().code) !== undefined,
                            "is-intro": shown !== "globe" && animates(),
                          },
                        ]}
                        d={paths()[index] ?? ""}
                        data-country={land().code ?? undefined}
                        style={{
                          fill: fillOf(land().code),
                          "animation-delay": `${waveDelay(land().center)}ms`,
                        }}
                      />
                    )}
                  </For>
                  <For each={points()} keyed={false}>
                    {(point) => (
                      <circle
                        class="openbot-chart-world-land has-value"
                        cx={point().x}
                        cy={point().y}
                        r={POINT_RADIUS}
                        data-country={point().code}
                        style={{ fill: point().fill }}
                      />
                    )}
                  </For>
                </g>
                <g class={["openbot-chart-hover", { "is-visible": isActive() }]}>
                  <Show when={activePoint()} fallback={<path class="openbot-chart-world-active" d={activeShape()} />}>
                    {(point) => (
                      <circle class="openbot-chart-world-active" cx={point().x} cy={point().y} r={POINT_RADIUS + 1} />
                    )}
                  </Show>
                </g>
              </svg>
            )}
          </For>
          <div class="openbot-chart-labels" aria-hidden="true">
            <For each={valueLabels()} keyed={(label) => `${view()}-${label.key}`}>
              {(label) => (
                <span
                  class="openbot-chart-on-fill openbot-chart-world-value"
                  style={{ "--chart-fill": label().fill, left: `${label().x}px`, top: `${label().y}px` }}
                >
                  {label().text}
                </span>
              )}
            </For>
          </div>
          <ChartTooltip state={tooltip()} />
        </Show>
      </div>
      <Show when={showsLegend()}>
        <div class={["openbot-chart-world-foot", { "is-over": legendIsOver() }]} aria-hidden="true">
          <div class="openbot-chart-world-scale">
            <span class="openbot-chart-world-bar" style={{ background: scale().gradient }}>
              <span
                class={["openbot-chart-world-mark", { "is-visible": markerPosition() !== null }]}
                style={{ left: `${shownMarker() * 100}%` }}
              />
            </span>
            <span>{formatShortValue(scale().low)}</span>
            <span>{formatShortValue(scale().middle)}</span>
            <span>{formatShortValue(scale().high)}</span>
          </div>
          <Show when={props.values.unknown.length > 0}>
            <span class="openbot-chart-world-missing">
              {t("chart.map.missing", { names: props.values.unknown.join(", ") })}
            </span>
          </Show>
        </div>
      </Show>
      <ChartTableFallback>
        <div class="openbot-chart-sr-only">
          <table>
            <caption>{props.title}</caption>
            <thead>
              <tr>
                <th scope="col">{props.labelHeader}</th>
                <th scope="col">{props.valueLabel || t("chart.flow.value")}</th>
              </tr>
            </thead>
            <tbody>
              <For each={props.rows} keyed={false}>
                {(row) => {
                  const value = () => row()[1];
                  const shown = () => {
                    const cell = value();
                    return typeof cell === "number" ? formatValue(cell) : t("chart.map.noData");
                  };
                  return (
                    <tr>
                      <th scope="row">{String(row()[0] ?? "")}</th>
                      <td>{shown()}</td>
                    </tr>
                  );
                }}
              </For>
            </tbody>
          </table>
        </div>
      </ChartTableFallback>
    </figure>
  );
}
