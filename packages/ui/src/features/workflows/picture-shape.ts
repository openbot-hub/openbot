import { createEffect, createSignal } from "solid-js";

const ALPHA_SAMPLE = 96;
const VISIBLE_ALPHA = 8;
const VISIBLE_RATIO = { min: 1 / 4, max: 4 };
const HEADER_BYTES = 65_536;
const MOVING_PICTURE_HEADER = /^GIF8|^RIFF.{4}WEBPVP8X.*ANIM|^.PNG.*acTL/s;

export interface PictureBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface PictureShape {
  clear: boolean;
  ratio: number;
  visible: PictureBox;
}

const WHOLE: PictureBox = { x: 0, y: 0, width: 1, height: 1 };

function visibleBox(pixels: Uint8ClampedArray, width: number, height: number): PictureBox {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if ((pixels[(y * width + x) * 4 + 3] ?? 255) <= VISIBLE_ALPHA) continue;
      left = Math.min(left, x);
      right = Math.max(right, x);
      top = Math.min(top, y);
      bottom = Math.max(bottom, y);
    }
  }
  if (right < 0) return WHOLE;
  return {
    x: left / width,
    y: top / height,
    width: (right + 1 - left) / width,
    height: (bottom + 1 - top) / height,
  };
}

async function isMovingPicture(blob: Blob): Promise<boolean> {
  const header = await blob.slice(0, HEADER_BYTES).arrayBuffer();
  return MOVING_PICTURE_HEADER.test(new TextDecoder("latin1").decode(header));
}

const CACHE_LIMIT = 128;
const shapeCache = new Map<string, Promise<PictureShape | undefined>>();

async function blobShape(blob: Blob): Promise<PictureShape | undefined> {
  if (blob.type === "image/jpeg") return undefined;
  const moving = await isMovingPicture(blob);
  const bitmap = await createImageBitmap(blob);
  try {
    const scale = Math.min(1, ALPHA_SAMPLE / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));
    const context = new OffscreenCanvas(width, height).getContext("2d", { willReadFrequently: true });
    if (!context) return undefined;
    context.drawImage(bitmap, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height).data;
    let clear = false;
    for (let index = 3; index < pixels.length; index += 4) {
      if ((pixels[index] ?? 255) < 250) {
        clear = true;
        break;
      }
    }
    const wholeRatio = bitmap.width / bitmap.height;
    const box = clear && !moving ? visibleBox(pixels, width, height) : WHOLE;
    const boxRatio = (wholeRatio * box.width) / box.height;
    const fits = boxRatio >= VISIBLE_RATIO.min && boxRatio <= VISIBLE_RATIO.max;
    return { clear, ratio: fits ? boxRatio : wholeRatio, visible: fits ? box : WHOLE };
  } finally {
    bitmap.close();
  }
}

function dataUrlBlob(url: string): Blob {
  const comma = url.indexOf(",");
  const head = url.slice("data:".length, comma);
  const type = head.split(";")[0] ?? "";
  const body = url.slice(comma + 1);
  const bytes = head.endsWith(";base64")
    ? Uint8Array.from(atob(body), (char) => char.charCodeAt(0))
    : new TextEncoder().encode(decodeURIComponent(body));
  return new Blob([bytes], { type });
}

function cachedPictureShape(url: string): Promise<PictureShape | undefined> {
  const known = shapeCache.get(url);
  if (known) {
    shapeCache.delete(url);
    shapeCache.set(url, known);
    return known;
  }
  const forget = () => {
    if (shapeCache.get(url) === pending) shapeCache.delete(url);
  };
  const pending = url.startsWith("data:")
    ? Promise.resolve(url).then((data) => blobShape(dataUrlBlob(data)))
    : fetch(url).then(async (response) => {
        if (!response.ok) {
          forget();
          return undefined;
        }
        return blobShape(await response.blob());
      });
  pending.catch(forget);
  shapeCache.set(url, pending);
  if (shapeCache.size > CACHE_LIMIT) {
    const oldest = shapeCache.keys().next().value;
    if (oldest !== undefined) shapeCache.delete(oldest);
  }
  return pending;
}

export function usePictureShape(url: () => string | undefined) {
  const [shape, setShape] = createSignal<PictureShape>();
  createEffect(url, (current) => {
    if (!current) {
      setShape(undefined);
      return;
    }
    let live = true;
    cachedPictureShape(current).then(
      (next) => {
        if (live) setShape(next);
      },
      () => {
        if (live) setShape(undefined);
      },
    );
    return () => {
      live = false;
    };
  });
  return shape;
}
