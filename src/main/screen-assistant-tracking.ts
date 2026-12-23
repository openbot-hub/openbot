import type { ScreenAskImage } from "@openbot/contracts/ipc";
import type { Point } from "electron";

export interface ScreenTargetTracker {
  locate(image: ScreenAskImage): Point | null;
  dispose(): void;
}

interface Patch {
  native: boolean;
  width: number;
  height: number;
  colors: Uint32Array;
}

interface Corner {
  x: number;
  y: number;
  dx: number;
  dy: number;
}

const MAX_EDGE_DISTANCE = 72;
const MAX_CANDIDATES = 256;
const CORNER_STEP = 3;
const SCENE_SAMPLES = 64;

function color(bytes: Uint8Array, pixel: number) {
  const i = pixel * 4;
  return (bytes[i] ?? 0) | ((bytes[i + 1] ?? 0) << 8) | ((bytes[i + 2] ?? 0) << 16);
}

function distance(a: number, b: number) {
  return Math.max(
    Math.abs((a & 255) - (b & 255)),
    Math.abs(((a >> 8) & 255) - ((b >> 8) & 255)),
    Math.abs((a >> 16) - (b >> 16)),
  );
}

function sampleTarget(
  { width, height, bgra }: ScreenAskImage,
  x: number,
  y: number,
  bounds?: Pick<ScreenAskImage, "width" | "height">,
) {
  const center = y * width + x;
  const initial = color(bgra, center);
  const edge = (step: number, available: number) => {
    for (let d = 1; d <= Math.min(MAX_EDGE_DISTANCE, available - 2); d++) {
      if (distance(initial, color(bgra, center + d * step)) >= 60) return Math.max(8, d + 2);
    }
    return 0;
  };
  const radius = (size: number) => Math.max(8, Math.ceil(size / 2) + CORNER_STEP);
  const left = bounds ? radius(bounds.width) : edge(-1, x);
  const right = bounds ? left : edge(1, width - x - 1);
  const top = bounds ? radius(bounds.height) : edge(-width, y);
  const bottom = bounds ? top : edge(width, height - y - 1);
  if (
    bounds &&
    (left > MAX_EDGE_DISTANCE + CORNER_STEP ||
      top > MAX_EDGE_DISTANCE + CORNER_STEP ||
      x < left ||
      y < top ||
      x + right >= width ||
      y + bottom >= height)
  )
    return null;
  if (!left || !right || !top || !bottom) return null;
  const w = left + right + 1;
  const h = top + bottom + 1;
  const colors = new Uint32Array(w * h);
  const origin = center - top * width - left;
  for (let row = 0; row < h; row++) {
    for (let col = 0; col < w; col++) colors[row * w + col] = color(bgra, origin + row * width + col);
  }
  return { origin, width: w, height: h, colors, native: !!bounds };
}

function findCorner({ width, height, colors }: Patch): Corner | null {
  let best: Corner | null = null;
  let contrast = 59;
  const offsets = [0, 1, width, width + 1];
  for (let y = CORNER_STEP; y < height - CORNER_STEP - 1; y++) {
    for (let x = CORNER_STEP; x < width - CORNER_STEP - 1; x++) {
      const start = y * width + x;
      const base = colors[start] ?? 0;
      let left = 255;
      let right = 255;
      let up = 255;
      let down = 255;
      for (const offset of offsets) {
        const i = start + offset;
        const value = colors[i] ?? 0;
        if (distance(value, base) > 20) {
          left = 0;
          right = 0;
          break;
        }
        left = Math.min(left, distance(value, colors[i - CORNER_STEP] ?? 0));
        right = Math.min(right, distance(value, colors[i + CORNER_STEP] ?? 0));
        up = Math.min(up, distance(value, colors[i - CORNER_STEP * width] ?? 0));
        down = Math.min(down, distance(value, colors[i + CORNER_STEP * width] ?? 0));
      }
      const score = Math.min(Math.max(left, right), Math.max(up, down));
      if (score <= contrast) continue;
      contrast = score;
      best = { x, y, dx: left > right ? -CORNER_STEP : CORNER_STEP, dy: up > down ? -CORNER_STEP : CORNER_STEP };
      if (score === 255) return best;
    }
  }
  return best;
}

function matches({ bgra, width }: ScreenAskImage, patch: Patch, origin: number, inset: number) {
  let change = 0;
  let differences = 0;
  const tolerance = patch.native ? Math.floor(patch.colors.length * 0.03) : 0;
  for (let y = inset; y < patch.height - inset; y++) {
    for (let x = inset; x < patch.width - inset; x++) {
      const delta = distance(patch.colors[y * patch.width + x] ?? 0, color(bgra, origin + y * width + x));
      if (delta > 44 && (delta > 80 || ++differences > tolerance)) return false;
      change += delta;
    }
  }
  return change <= (patch.width - inset * 2) * (patch.height - inset * 2) * 10;
}

function findUnique(image: ScreenAskImage, patch: Patch, corner: Corner) {
  const { width, height, bgra } = image;
  const anchor = patch.colors[corner.y * patch.width + corner.x] ?? 0;
  const limit = Math.min(MAX_CANDIDATES, Math.floor(1_000_000 / patch.colors.length));
  let candidates = 0;
  let found: number | null = null;
  for (let y = CORNER_STEP; y < height - CORNER_STEP; y += 2) {
    for (let x = CORNER_STEP; x < width - CORNER_STEP; x += 2) {
      const at = y * width + x;
      const value = color(bgra, at);
      if (
        distance(value, anchor) > 44 ||
        distance(value, color(bgra, at + corner.dx)) < 36 ||
        distance(value, color(bgra, at + corner.dy * width)) < 36
      )
        continue;
      if (++candidates > limit) return null;
      for (let top = y - corner.y - 1; top <= y - corner.y; top++) {
        if (top < 0 || top + patch.height > height) continue;
        for (let left = x - corner.x - 1; left <= x - corner.x; left++) {
          if (left < 0 || left + patch.width > width) continue;
          const origin = top * width + left;
          if (!matches(image, patch, origin, CORNER_STEP)) continue;
          if ((found !== null && found !== origin) || !matches(image, patch, origin, 0)) return null;
          found = origin;
        }
      }
    }
  }
  return found;
}

function sceneSample({ width, height, bgra }: ScreenAskImage) {
  const stride = Math.max(1, Math.ceil(Math.max(width, height) / SCENE_SAMPLES));
  const samples = new Uint32Array(Math.ceil(width / stride) * Math.ceil(height / stride));
  let index = 0;
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) samples[index++] = color(bgra, y * width + x);
  }
  return { stride, samples };
}

function sameScene(
  { width, height, bgra }: ScreenAskImage,
  { stride, samples }: ReturnType<typeof sceneSample>,
  patch: Patch,
  initial: number,
  current: number,
) {
  const inside = (delta: number) => delta >= 0 && delta < width * patch.height && delta % width < patch.width;
  let index = 0;
  let changes = 0;
  for (let y = 0; y < height; y += stride) {
    for (let x = 0; x < width; x += stride) {
      const pixel = y * width + x;
      const previous = samples[index++] ?? 0;
      if (inside(pixel - initial) || inside(pixel - current)) continue;
      if (distance(color(bgra, pixel), previous) > 36 && ++changes > samples.length * 0.02) return false;
    }
  }
  return true;
}

export function trackScreenTarget(
  image: ScreenAskImage,
  point: Point,
  bounds?: Pick<ScreenAskImage, "width" | "height">,
): ScreenTargetTracker | null {
  const { width, height } = image;
  const x = Math.floor((point.x * width) / 1000);
  const y = Math.floor((point.y * height) / 1000);
  if (!(x >= 8 && y >= 8 && x < width - 8 && y < height - 8)) return null;
  const patch = sampleTarget(image, x, y, bounds);
  if (!patch) return null;
  const corner = findCorner(patch);
  if (!corner || findUnique(image, patch, corner) !== patch.origin) {
    patch.colors.fill(0);
    return null;
  }
  const scene = sceneSample(image);
  const startX = point.x;
  const startY = point.y;
  let active = true;
  const dispose = () => {
    active = false;
    patch.colors.fill(0);
    scene.samples.fill(0);
  };
  return {
    dispose,
    locate(frame) {
      if (!active) return null;
      const origin = frame.width === width && frame.height === height ? findUnique(frame, patch, corner) : null;
      if (origin === null || !sameScene(frame, scene, patch, patch.origin, origin)) {
        dispose();
        return null;
      }
      return {
        x: startX + (((origin % width) - (patch.origin % width)) * 1000) / width,
        y: startY + ((Math.floor(origin / width) - Math.floor(patch.origin / width)) * 1000) / height,
      };
    },
  };
}
