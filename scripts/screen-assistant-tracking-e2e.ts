import assert from "node:assert/strict";
import type { ScreenAskImage } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { Point } from "electron";
import { ScreenObservation } from "../src/main/screen-assistant-observation";
import { type ScreenTargetTracker, trackScreenTarget } from "../src/main/screen-assistant-tracking";
import { writeReport } from "./channel-e2e-support";

const background = 0xff242731;
const accent = 0xff27a8eb;
const start = { x: 113, y: 170 };
const next = { x: 408, y: 299 };

function frame(width = 680, height = 416, fill = background): ScreenAskImage {
  const bgra = new Uint8Array(width * height * 4);
  new Uint32Array(bgra.buffer).fill(fill);
  return { width, height, bgra };
}

function rectangle(image: ScreenAskImage, point: Point, w: number, h: number, fill: number) {
  const pixels = new Uint32Array(image.bgra.buffer);
  const x = point.x - Math.floor(w / 2);
  const y = point.y - Math.floor(h / 2);
  for (let row = Math.max(0, y); row < Math.min(y + h, image.height); row++) {
    const offset = row * image.width;
    pixels.fill(fill, offset + Math.max(0, x), offset + Math.min(image.width, x + w));
  }
}

function target(point: Point, image = frame(), fill = accent) {
  rectangle(image, point, 26, 18, fill);
  return image;
}

function icon(point: Point, image = frame()) {
  for (const center of [point, { x: 265, y: 206 }]) {
    rectangle(image, center, 26, 26, accent);
    rectangle(image, center, 16, 4, background);
  }
  rectangle(image, point, 4, 16, background);
  return image;
}

function normalized({ width, height }: ScreenAskImage, { x, y }: Point) {
  return { x: (x * 1000) / width, y: (y * 1000) / height };
}

function expectPoint(actual: Point | null, expected: Point) {
  assert.ok(actual);
  assert.ok(Math.hypot(actual.x - expected.x, actual.y - expected.y) < 0.001);
}

let image = frame();
let captures = 0;
const observation = new ScreenObservation({
  allowed: () => true,
  front: () => Effect.succeed(null),
  capture: () => {
    captures++;
    return Effect.succeed(image);
  },
  panel: () => null,
  tracking: () => false,
  changedFrame: () => {},
  changedWindow: () => {},
});

async function observe<A>(source: ScreenAskImage, read: (current: ScreenAskImage) => A) {
  image = source;
  const result = await Effect.runPromise(observation.read(null, read));
  assert.equal(image.bgra[0], 0);
  return result;
}

const times: number[] = [];
const largeTimes: number[] = [];
async function locate(tracker: ScreenTargetTracker, source: ScreenAskImage) {
  return observe(source, (picture) => {
    const started = performance.now();
    const result = tracker.locate(picture);
    (picture.width > 2000 ? largeTimes : times).push(performance.now() - started);
    return result;
  });
}

async function seed(source = target(start), point = start) {
  const tracker = await observe(source, (picture) => trackScreenTarget(picture, normalized(picture, point)));
  assert.ok(tracker);
  return tracker;
}

const checks: string[] = [];
async function rejected(reason: string, source: ScreenAskImage) {
  const tracker = await seed();
  assert.equal(await locate(tracker, source), null, reason);
  assert.equal(await locate(tracker, target(start)), null, reason);
  checks.push(reason);
}

function timing(values: number[]) {
  const ordered = values.toSorted((a, b) => a - b);
  return { count: values.length, medianMs: ordered[Math.floor(values.length / 2)], maxMs: ordered.at(-1) };
}

let passed = false;
try {
  const tracker = await seed();
  const points = [start, next, { x: 407, y: 300 }, { x: 93, y: 91 }, { x: 602, y: 108 }, { x: 223, y: 340 }];
  for (const point of points) {
    const source = target(point, frame(), 0x0024a4e9);
    expectPoint(await locate(tracker, source), normalized(source, point));
  }
  checks.push("The target stays visible through small color differences, unchanged frames and even or odd motion.");
  tracker.dispose();
  tracker.dispose();
  assert.equal(await locate(tracker, target(start)), null);
  checks.push("Disposal stops tracking.");

  const offset = { x: start.x + 5, y: start.y - 3 };
  const shifted = await seed(target(start), offset);
  const moved = target(next);
  expectPoint(await locate(shifted, moved), normalized(moved, { x: next.x + 5, y: next.y - 3 }));
  shifted.dispose();
  checks.push("An offset within a target is preserved.");
  const textured = await seed(icon(start));
  const symbols = icon(next);
  expectPoint(await locate(textured, symbols), normalized(symbols, next));
  textured.dispose();
  checks.push("A plus sign moves past a minus sign with the same color and size.");

  await rejected("A missing target stops tracking.", frame());
  await rejected("Two matching targets stop tracking.", target(next, target(start)));
  await rejected("An ambiguous near duplicate stops tracking.", target(next, target(start), 0xff29aaec));
  const duplicate = target(start);
  rectangle(duplicate, next, 50, 42, 0xff562467);
  await rejected("A second target on another background stops tracking.", target(next, duplicate));
  await rejected("A clipped target stops tracking.", target({ x: 4, y: 95 }));
  await rejected("A changed display size stops tracking.", target(next, frame(708, 456)));
  const changed = target(next);
  rectangle(changed, { x: 315, y: 84 }, 260, 100, 0xff484e69);
  await rejected("A different surrounding scene stops tracking, even with an unchanged target.", changed);
  const occluded = target(next);
  rectangle(occluded, next, 2, 8, 0xff102011);
  await rejected("Partial occlusion stops tracking.", occluded);
  const resized = frame();
  rectangle(resized, next, 27, 18, accent);
  await rejected("A size change stops tracking.", resized);
  for (const source of [frame(), target(start, target(next)), target(start, frame(), 0xff272132)]) {
    assert.equal(await observe(source, (picture) => trackScreenTarget(picture, normalized(picture, start))), null);
  }
  checks.push("A blank, ambiguous or low-contrast selection cannot start a track.");

  const large = frame(3840, 2160);
  const retina = await seed(target(start, large));
  for (const point of [
    { x: 3599, y: 1952 },
    { x: 1301, y: 900 },
    { x: 1824, y: 1237 },
  ]) {
    new Uint32Array(large.bgra.buffer).fill(background);
    expectPoint(await locate(retina, target(point, large)), normalized(large, point));
  }
  retina.dispose();
  checks.push("A target moves across a 3840 by 2160 display after the source frame is cleared.");
  passed = true;
} finally {
  await Effect.runPromise(observation.stop());
  const report = { passed, checks, captures, regular: timing(times), retina: timing(largeTimes) };
  writeReport("screen-assistant-tracking", report);
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length, captures })}\n`);
