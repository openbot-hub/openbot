import { crc32 } from "node:zlib";
import type { ScreenAskImage } from "@openbot/contracts/ipc";

interface Thumbnail extends ScreenAskImage {
  taken: number;
}

const SAMPLE_SIDE = 420;
const HISTORY_SIZE = 3;

function copyScaled(
  source: ScreenAskImage,
  output: Uint8Array,
  x: number,
  y: number,
  width: number,
  height: number,
  stride: number,
) {
  const from = new Uint32Array(source.bgra.buffer, source.bgra.byteOffset, source.width * source.height);
  const to = new Uint32Array(output.buffer, output.byteOffset, output.byteLength / 4);
  for (let row = 0; row < height; row++) {
    const start = Math.floor((row * source.height) / height) * source.width;
    let offset = (y + row) * stride + x;
    for (let column = 0; column < width; column++)
      to[offset++] = from[start + Math.floor((column * source.width) / width)] ?? 0;
  }
}

function difference(left: Thumbnail, right: Thumbnail) {
  let total = 0;
  for (let i = 0; i < left.bgra.length; i += 28) {
    for (let c = 0; c < 3; c++) total += Math.abs((left.bgra[i + c] ?? 0) - (right.bgra[i + c] ?? 0));
  }
  return total;
}

export class ScreenFrameHistory {
  readonly #frames: Thumbnail[] = [];
  #lastSent: number | undefined;
  #changed = false;

  get changed(): boolean {
    return this.#changed;
  }

  begin(image: ScreenAskImage): void {
    this.clear();
    this.#lastSent = crc32(image.bgra);
  }

  add(image: ScreenAskImage): void {
    const ratio = Math.min(1, SAMPLE_SIDE / Math.max(image.width, image.height));
    const width = Math.max(1, Math.round(image.width * ratio));
    const height = Math.max(1, Math.round(image.height * ratio));
    const bgra = new Uint8Array(width * height * 4);
    copyScaled(image, bgra, 0, 0, width, height, width);
    const next = { width, height, bgra, taken: performance.now() };
    const previous = this.#frames.at(-1);
    if (previous && (previous.width !== width || previous.height !== height)) this.clear();
    else if (previous && difference(previous, next) === 0) this.#frames.pop()?.bgra.fill(0);
    this.#changed ||= this.#lastSent !== crc32(image.bgra);
    this.#frames.push(next);
    if (this.#frames.length <= HISTORY_SIZE) return;
    let drop = 1;
    let score = Infinity;
    for (let i = 1; i < this.#frames.length - 1; i++) {
      const first = this.#frames[i - 1];
      const middle = this.#frames[i];
      const last = this.#frames[i + 1];
      if (!first || !middle || !last) continue;
      const change = difference(first, middle) + difference(middle, last) - difference(first, last);
      if (change < score) {
        drop = i;
        score = change;
      }
    }
    this.#frames.splice(drop, 1)[0]?.bgra.fill(0);
  }

  appendTo(image: ScreenAskImage): ScreenAskImage {
    if (!this.#frames.length || image.width < HISTORY_SIZE || image.height < HISTORY_SIZE) return image;
    const { width, height } = image;
    const tileWidth = Math.floor(width / HISTORY_SIZE);
    const tileHeight = Math.floor(height / HISTORY_SIZE);
    const bgra = new Uint8Array(width * (height + tileHeight) * 4);
    bgra.set(image.bgra);
    for (const [index, frame] of this.#frames.entries())
      copyScaled(frame, bgra, index * tileWidth, height, tileWidth, tileHeight, width);
    return { bgra, width, height: height + tileHeight };
  }

  ages(): number[] {
    const now = performance.now();
    return this.#frames.map(({ taken }) => Math.round(now - taken));
  }

  clear(): void {
    for (const frame of this.#frames) frame.bgra.fill(0);
    this.#frames.length = 0;
    this.#lastSent = undefined;
    this.#changed = false;
  }
}

function hashTiles({ width, height, bgra }: ScreenAskImage) {
  const side = Math.max(1, Math.round(Math.max(width, height) / 160));
  const columns = Math.ceil(width / side);
  const pixels = new Uint32Array(bgra.buffer, bgra.byteOffset, width * height);
  const hashes = new Uint32Array(columns * Math.ceil(height / side));
  for (let y = 0; y < height; y++) {
    let index = Math.floor(y / side) * columns;
    for (let left = 0; left < width; left += side) {
      let hash = hashes[index] ?? 0;
      const end = y * width + Math.min(width, left + side);
      for (let pixel = y * width + left; pixel < end; pixel++) hash = Math.imul(hash ^ (pixels[pixel] ?? 0), 16777619);
      hashes[index++] = hash;
    }
  }
  return { width, height, side, columns, hashes };
}

export type ScreenTiles = ReturnType<typeof hashTiles>;

const frameTiles = new WeakMap<ScreenAskImage, ScreenTiles>();

export function screenTiles(frame: ScreenAskImage): ScreenTiles {
  const known = frameTiles.get(frame);
  if (known) return known;
  const tiles = hashTiles(frame);
  frameTiles.set(frame, tiles);
  return tiles;
}

export interface ScreenRegion {
  x: number;
  y: number;
  x2: number;
  y2: number;
}

function tileBounds({ width, height, columns, side }: ScreenTiles, { x, y, x2, y2 }: ScreenRegion) {
  return {
    left: Math.max(0, Math.floor((x * width) / 1000 / side)),
    top: Math.max(0, Math.floor((y * height) / 1000 / side)),
    right: Math.min(columns, Math.ceil((x2 * width) / 1000 / side)),
    bottom: Math.min(Math.ceil(height / side), Math.ceil((y2 * height) / 1000 / side)),
  };
}

export function changedShare(
  before: ScreenTiles,
  after: ScreenTiles,
  region: ScreenRegion,
  hidden: readonly ScreenRegion[],
): number {
  if (before.width !== after.width || before.height !== after.height) return 1;
  const { left, top, right, bottom } = tileBounds(before, region);
  const covers = hidden.map((area) => tileBounds(before, area));
  let seen = 0;
  let changed = 0;
  for (let row = top; row < bottom; row++) {
    for (let col = left; col < right; col++) {
      if (covers.some((area) => row >= area.top && row < area.bottom && col >= area.left && col < area.right)) continue;
      const index = row * before.columns + col;
      seen++;
      if (before.hashes[index] !== after.hashes[index]) changed++;
    }
  }
  return changed / Math.max(1, seen);
}

function regionChanged(before: ScreenTiles, after: ScreenTiles, region: ScreenRegion) {
  const { columns, hashes } = before;
  const { left, top, right, bottom } = tileBounds(before, region);
  for (let row = top; row < bottom; row++) {
    for (let col = left; col < right; col++) {
      const index = row * columns + col;
      if (hashes[index] !== after.hashes[index]) return true;
    }
  }
  return false;
}

export function sameRegion(before: ScreenTiles, after: ScreenTiles, region: ScreenRegion): boolean {
  return before.width === after.width && before.height === after.height && !regionChanged(before, after, region);
}

export function visualCheck(
  initial: ScreenTiles,
  samples: readonly { x: number; y: number }[][],
  region?: ScreenRegion,
) {
  const groups = region
    ? [[region]]
    : samples.map((points) => {
        const radius = initial.side * (points.length === 1 ? 2 : 0.7);
        const dx = (radius * 1000) / initial.width;
        const dy = (radius * 1000) / initial.height;
        return points.map(({ x, y }) => ({ x: x - dx, y: y - dy, x2: x + dx, y2: y + dy }));
      });
  return (frame: ScreenAskImage | ScreenTiles, expectChange: boolean) => {
    if (frame.width !== initial.width || frame.height !== initial.height) return false;
    const next = "hashes" in frame ? frame : screenTiles(frame);
    return (
      groups.length > 0 &&
      groups.every((group) => {
        const changed = group.filter((area) => regionChanged(initial, next, area)).length;
        return expectChange ? changed > group.length / 2 : changed === 0;
      })
    );
  };
}
