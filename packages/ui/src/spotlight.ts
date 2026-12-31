import { prefersReducedMotion } from "./utils";

export interface SpotlightOptions {
  color?: string | undefined;
}

interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

const ENTER_MS = 900;
const LEAVE_MS = 800;
const FOLLOW_MS = 3500;
const GONE_MS = 1000;
const PAINT_MS = 30;
const OUTSET = 4;
const BLEED = 6;
const EDGE_ROOM = OUTSET + BLEED;
const EDGE_PITCH = 8;
const EDGE_DOT = 2;
const EDGE_SPARK = 1.5;
const CORNER_DOT = 4;
const CORNER_PITCH = 6;
const CORNER_STEPS = 3;
const CORNER_ROOM = CORNER_PITCH * CORNER_STEPS + EDGE_PITCH / 2;
const GRID = 5;
const GRID_DOT = 2;
const BAND_SHARE = 0.34;
const BAND_MAX = 44;
const TINT = 0.03;
const OPEN_MENU = '[aria-haspopup][aria-expanded="true"]';

let endCurrent: (() => void) | undefined;

const clamp = (value: number, low: number, high: number) => Math.min(Math.max(value, low), Math.max(low, high));
const smooth = (value: number) => {
  const share = clamp(value, 0, 1);
  return share * share * (3 - 2 * share);
};

function noise(x: number, y: number): number {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function scrollParent(target: HTMLElement): HTMLElement | null {
  for (let element = target.parentElement; element; element = element.parentElement) {
    if (/auto|scroll/u.test(getComputedStyle(element).overflowY)) return element;
  }
  return null;
}

function placeIn(target: HTMLElement | null, scroller: HTMLElement | null): number {
  if (!target || !scroller) return 0;
  return target.getBoundingClientRect().top - scroller.getBoundingClientRect().top + scroller.scrollTop;
}

function visibleArea(scroller: HTMLElement | null): Box {
  const view = { x: 0, y: 0, width: window.innerWidth, height: window.innerHeight };
  if (!scroller) return view;
  const rect = scroller.getBoundingClientRect();
  const x = Math.max(0, rect.left - EDGE_ROOM);
  const y = Math.max(0, rect.top - EDGE_ROOM);
  return {
    x,
    y,
    width: Math.max(0, Math.min(view.width, rect.right + EDGE_ROOM) - x),
    height: Math.max(0, Math.min(view.height, rect.bottom + EDGE_ROOM) - y),
  };
}

function covered(target: HTMLElement, rect: DOMRect, area: Box): boolean {
  if (target.matches(OPEN_MENU) || target.querySelector(OPEN_MENU)) return true;
  const middle = (Math.max(rect.top, area.y) + Math.min(rect.bottom, area.y + area.height)) / 2;
  const hits = [0.1, 0.5, 0.9]
    .map((share) => document.elementFromPoint(rect.left + rect.width * share, middle))
    .filter((hit) => hit !== null);
  return hits.length > 0 && !hits.some((hit) => target.contains(hit) || hit.contains(target));
}

function drawSquare(context: CanvasRenderingContext2D, x: number, y: number, size: number, alpha: number): void {
  context.globalAlpha = clamp(alpha, 0, 1);
  context.fillRect(x - size / 2, y - size / 2, size, size);
}

function edgePoint(distance: number, width: number, height: number): { x: number; y: number } {
  let rest = distance;
  if (rest < width / 2) return { x: width / 2 + rest, y: 0 };
  rest -= width / 2;
  if (rest < height) return { x: width, y: rest };
  rest -= height;
  if (rest < width) return { x: width - rest, y: height };
  rest -= width;
  if (rest < height) return { x: 0, y: height - rest };
  return { x: rest - height, y: 0 };
}

function drawEdge(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  shown: number,
  seconds: number,
): void {
  const length = 2 * (width + height);
  const count = Math.max(8, Math.round(length / EDGE_PITCH));
  for (let index = 0; index < count; index += 1) {
    const distance = (index / count) * length;
    const reach = Math.min(distance, length - distance) / (length / 2);
    const presence = smooth((shown * 1.3 - reach) * 3.4);
    if (presence === 0) continue;
    const { x, y } = edgePoint(distance, width, height);
    if (Math.min(x, width - x) + Math.min(y, height - y) < CORNER_ROOM) continue;
    const wave = 0.5 + 0.5 * Math.sin(index * 0.3 - seconds * 2 + noise(index, 3) * 2.4);
    const spark = smooth((Math.sin(seconds * 1.5 + noise(index, 7) * 40) - 0.9) * 10);
    drawSquare(context, x, y, EDGE_DOT + EDGE_SPARK * spark, presence * (0.3 + 0.35 * wave + 0.25 * spark));
  }
}

function drawHalftone(
  context: CanvasRenderingContext2D,
  width: number,
  height: number,
  colors: readonly string[],
  shown: number,
  seconds: number,
): void {
  const band = Math.min(Math.min(width, height) * BAND_SHARE, BAND_MAX);
  const rows = Math.floor((height - GRID) / GRID);
  const columns = Math.floor((width - GRID) / GRID);
  const left = (width - (columns - 0.5) * GRID) / 2;
  const top = (height - (rows - 1) * GRID) / 2;
  colors.forEach((color, tone) => {
    context.fillStyle = color;
    for (let row = 0; row < rows; row += 1) {
      const y = top + row * GRID;
      for (let column = 0; column < columns; column += 1) {
        const x = left + column * GRID + (row % 2) * (GRID / 2);
        const depth = Math.min(x, y, width - x, height - y) / band;
        if (depth >= 1) continue;
        const pick = noise(column, row);
        if ((pick < 0.6 ? 0 : pick < 0.8 ? 1 : 2) !== tone) continue;
        const wave =
          0.5 +
          0.5 * Math.sin(x * 0.021 + seconds * 1.1 + Math.sin(y * 0.05 - seconds * 0.7) * 1.8) +
          0.2 * Math.sin(seconds * 1.6 + pick * 50);
        const alpha = (1 - depth) ** 1.5 * (0.08 + 0.36 * clamp(wave, 0, 1) ** 2) * shown;
        if (alpha > 0.02) drawSquare(context, x, y, GRID_DOT, alpha);
      }
    }
  });
}

function drawCorners(context: CanvasRenderingContext2D, width: number, height: number, shown: number): void {
  const reached = [
    { x: 0, y: 0, inX: 1, inY: 1, at: width / 2 },
    { x: width, y: 0, inX: -1, inY: 1, at: width / 2 },
    { x: 0, y: height, inX: 1, inY: -1, at: width / 2 + height },
    { x: width, y: height, inX: -1, inY: -1, at: width / 2 + height },
  ];
  for (const { x, y, inX, inY, at } of reached) {
    const presence = smooth((shown * 1.3 - at / (width + height)) * 3.4);
    if (presence === 0) continue;
    drawSquare(context, x, y, CORNER_DOT, 0.85 * presence);
    for (let step = 1; step <= CORNER_STEPS; step += 1) {
      const fade = step / (CORNER_STEPS + 1);
      const size = CORNER_DOT - (CORNER_DOT - EDGE_DOT) * fade;
      const alpha = (0.85 - 0.4 * fade) * presence;
      drawSquare(context, x + inX * step * CORNER_PITCH, y, size, alpha);
      drawSquare(context, x, y + inY * step * CORNER_PITCH, size, alpha);
    }
  }
}

export function spotlight(find: HTMLElement | (() => HTMLElement | null), options: SpotlightOptions = {}): () => void {
  endCurrent?.();
  const root = document.createElement("div");
  root.className = "ui-spotlight";
  root.setAttribute("aria-hidden", "true");
  if (options.color) root.style.setProperty("--ui-spotlight-color", options.color);
  const canvas = document.createElement("canvas");
  root.append(canvas);
  document.body.append(root);

  const context = canvas.getContext("2d");
  let target = typeof find === "function" ? find() : find;
  let scroller = target && scrollParent(target);
  let offset = placeIn(target, scroller);
  let following = true;
  const still = prefersReducedMotion();
  let color = "#000000";
  if (context) {
    context.fillStyle = getComputedStyle(root).color;
    if (typeof context.fillStyle === "string" && context.fillStyle.startsWith("#")) color = context.fillStyle;
  }
  const colors = [color, `hsl(from ${color} calc(h + 42) s l)`, `hsl(from ${color} calc(h - 38) s l)`];
  const events = new AbortController();
  let frame = 0;
  let startedAt: number | undefined;
  let leavingAt: number | undefined;
  let leave = false;
  let goneAt: number | undefined;
  let paintedAt = 0;

  const end = () => {
    cancelAnimationFrame(frame);
    events.abort();
    root.remove();
    if (endCurrent === end) endCurrent = undefined;
  };

  const draw = (now: number) => {
    startedAt ??= now;
    const elapsed = now - startedAt;
    if (leavingAt === undefined && leave) leavingAt = now;
    const left = leavingAt === undefined ? 0 : (now - leavingAt) / LEAVE_MS;
    if (!context || left >= 1 || (still && leavingAt !== undefined)) {
      end();
      return;
    }
    if (!target?.isConnected) {
      if (typeof find !== "function") {
        end();
        return;
      }
      target = find();
      scroller = target && scrollParent(target);
    }
    const rect = target?.getBoundingClientRect();
    if (!target || !rect || rect.width === 0 || rect.height === 0) {
      goneAt ??= now;
      if (now - goneAt > GONE_MS) {
        end();
        return;
      }
      root.toggleAttribute("data-empty", true);
      frame = requestAnimationFrame(draw);
      return;
    }
    goneAt = undefined;
    frame = requestAnimationFrame(draw);
    if (scroller && following && elapsed < FOLLOW_MS) {
      const place = placeIn(target, scroller);
      const moved = Math.abs(place - offset) > 1;
      offset = place;
      if (moved) {
        target.scrollIntoView({ block: "center" });
        return;
      }
    }
    const area = visibleArea(scroller);
    const width = rect.width + OUTSET * 2;
    const height = rect.height + OUTSET * 2;
    const x = rect.left - OUTSET - area.x;
    const y = rect.top - OUTSET - area.y;
    root.style.left = `${area.x}px`;
    root.style.top = `${area.y}px`;
    root.style.width = `${area.width}px`;
    root.style.height = `${area.height}px`;
    root.toggleAttribute("data-empty", covered(target, rect, area));
    const ratio = window.devicePixelRatio || 1;
    const pixelWidth = Math.ceil((width + BLEED * 2) * ratio);
    const pixelHeight = Math.ceil((height + BLEED * 2) * ratio);
    const resized = canvas.width !== pixelWidth || canvas.height !== pixelHeight;
    if (resized) {
      canvas.width = pixelWidth;
      canvas.height = pixelHeight;
      canvas.style.width = `${pixelWidth / ratio}px`;
      canvas.style.height = `${pixelHeight / ratio}px`;
    }
    canvas.style.translate = `${x - BLEED}px ${y - BLEED}px`;
    if (!resized && paintedAt && (still || now - paintedAt < PAINT_MS)) return;
    paintedAt = now;

    const shown = still ? 1 : smooth(elapsed / ENTER_MS) * (1 - smooth(left));
    const seconds = still ? 0 : elapsed / 1000;
    context.setTransform(ratio, 0, 0, ratio, BLEED * ratio, BLEED * ratio);
    context.clearRect(-BLEED, -BLEED, width + BLEED * 2, height + BLEED * 2);
    context.fillStyle = color;
    context.globalAlpha = TINT * shown;
    context.fillRect(0, 0, width, height);
    drawHalftone(context, width, height, colors, shown ** 2, seconds);
    context.fillStyle = color;
    drawEdge(context, width, height, shown, seconds);
    drawCorners(context, width, height, shown);
  };

  const stopFollowing = () => {
    following = false;
  };
  const leaveOnOutsidePress = (event: PointerEvent) => {
    stopFollowing();
    if (!(event.target instanceof Node && target?.contains(event.target))) leave = true;
  };
  const leaveOnEscape = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    stopFollowing();
    leave = true;
  };
  window.addEventListener("wheel", stopFollowing, { capture: true, passive: true, signal: events.signal });
  window.addEventListener("touchmove", stopFollowing, { capture: true, passive: true, signal: events.signal });
  window.addEventListener("pointerdown", leaveOnOutsidePress, { capture: true, signal: events.signal });
  window.addEventListener("keydown", leaveOnEscape, { capture: true, signal: events.signal });
  endCurrent = end;
  frame = requestAnimationFrame(draw);
  return end;
}
