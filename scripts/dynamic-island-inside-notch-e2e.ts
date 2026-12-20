import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { DYNAMIC_ISLAND_SIZE_LIMITS, type DynamicIslandPresentation } from "@openbot/contracts/ipc";
import { Schema } from "effect";
import {
  buildHarness,
  closeSession,
  decodeBoolean,
  type Harness,
  MOTION_DONE,
  openSession,
  screenshot,
  startDesktopAndRecorder,
  startHarness,
  TWO_FRAMES,
  until,
} from "./linux-above-apps-e2e";

const NOTCH = { width: 185, height: 32 };
const SMALLEST_WIDTH = DYNAMIC_ISLAND_SIZE_LIMITS.widthPercent.min;
const MESSAGE: DynamicIslandPresentation = {
  serverId: "local",
  mode: "message",
  unreadCount: 1,
  message: {
    agent: { id: "agent-1", name: "Ada", avatarSeed: "agent-1", avatarHue: null, avatarUrl: null },
    messageId: "message-1",
    text: "The build is ready.",
    createdAt: new Date().toISOString(),
  },
};

const ShapeSchema = Schema.NullOr(
  Schema.Struct({
    width: Schema.Number,
    height: Schema.Number,
    insideNotch: Schema.Boolean,
    earVisible: Schema.Boolean,
    expanded: Schema.Boolean,
  }),
);
type Shape = NonNullable<typeof ShapeSchema.Type>;
const decodeShape = Schema.decodeUnknownSync(ShapeSchema);

const ISLAND = `document.querySelector('[data-slot="dynamic-island"]')`;
const SHAPE = `(() => {
  const island = ${ISLAND};
  const target = island?.querySelector('.dynamic-island-size-target');
  if (!island || !target) return null;
  const box = target.getBoundingClientRect();
  const ears = [...island.querySelectorAll('.dynamic-island-ear')];
  return {
    width: box.width,
    height: box.height,
    insideNotch: island.classList.contains('dynamic-island-inside-notch'),
    earVisible: ears.some((ear) => getComputedStyle(ear).visibility !== 'hidden' && ear.getBoundingClientRect().width > 0),
    expanded: island.dataset.state === 'expanded',
  };
})()`;
const HOVER = `(() => {
  const island = ${ISLAND};
  island.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }));
  island.dispatchEvent(new MouseEvent('mouseenter'));
  return true;
})()`;
const LEAVE = `(() => {
  const island = ${ISLAND};
  island.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
  island.dispatchEvent(new MouseEvent('mouseleave'));
  return true;
})()`;

type Command =
  | { op: "publish"; presentation: DynamicIslandPresentation }
  | { op: "notch"; width: number; height: number }
  | { op: "width"; percent: number }
  | { op: "eval"; target: "island" | "main"; js: string };

interface App {
  ready: Promise<void>;
  publish: (presentation: DynamicIslandPresentation) => Promise<void>;
  notch: (size: { width: number; height: number }) => Promise<void>;
  width: (percent: number) => Promise<void>;
  eval: <A>(js: string, decode: (value: unknown) => A) => Promise<A>;
}

function islandApp(harness: Harness<Command>): App {
  return {
    ready: harness.ready,
    publish: (presentation) => harness.send({ op: "publish", presentation }, () => undefined),
    notch: (size) => harness.send({ op: "notch", ...size }, () => undefined),
    width: (percent) => harness.send({ op: "width", percent }, () => undefined),
    eval: (js, decode) => harness.send({ op: "eval", target: "island", js }, decode),
  };
}

async function settledShape(app: App): Promise<Shape> {
  await app.eval(TWO_FRAMES, () => undefined);
  await until(async () => await app.eval(MOTION_DONE, decodeBoolean), "the end of the island motion");
  await app.eval(TWO_FRAMES, () => undefined);
  const shape = await app.eval(SHAPE, decodeShape);
  assert.ok(shape, "the island is on the page");
  return shape;
}

function assertInsideNotch(shape: Shape, what: string): void {
  assert.equal(shape.insideNotch, true, `${what}: the island is in the notch mode`);
  assert.ok(Math.abs(shape.width - NOTCH.width) <= 1, `${what}: the island is ${shape.width} px wide, not the notch`);
  assert.ok(shape.height <= NOTCH.height + 1, `${what}: the island is ${shape.height} px high, below the notch`);
  assert.equal(shape.earVisible, false, `${what}: the side parts are hidden`);
}

const steps: { step: string; shape?: Shape }[] = [];
const session = await openSession("dynamic-island-inside-notch-e2e");
let passed = false;
let error: string | undefined;
try {
  const bundle = buildHarness("linux-dynamic-island-electron.ts", "dynamic-island-inside-notch-e2e");
  await startDesktopAndRecorder(session);
  const app = islandApp(startHarness<Command>(session, bundle));
  await app.ready;
  await until(async () => await app.eval(`${ISLAND} !== null`, decodeBoolean), "the island");
  await app.notch(NOTCH);
  await app.width(SMALLEST_WIDTH);
  await until(
    async () => await app.eval(`${ISLAND}?.classList.contains('dynamic-island-inside-notch') === true`, decodeBoolean),
    "the island at the smallest width",
  );

  const idle = await settledShape(app);
  assertInsideNotch(idle, "idle");
  steps.push({ step: "idle stays in the notch", shape: idle });
  screenshot(session, "01-idle");

  await app.eval(HOVER, decodeBoolean);
  const idleHover = await settledShape(app);
  assertInsideNotch(idleHover, "idle with the pointer on it");
  steps.push({ step: "the pointer does not grow the idle island", shape: idleHover });
  await app.eval(LEAVE, decodeBoolean);

  await app.publish(MESSAGE);
  await until(
    async () => await app.eval(`${ISLAND}?.textContent?.includes('Ada') === true`, decodeBoolean),
    "the message",
  );
  const message = await settledShape(app);
  assertInsideNotch(message, "a message");
  steps.push({ step: "a message stays in the notch", shape: message });
  screenshot(session, "02-message");

  await app.eval(HOVER, decodeBoolean);
  await until(async () => (await app.eval(SHAPE, decodeShape))?.expanded === true, "the opened message");
  const opened = await settledShape(app);
  assert.ok(opened.width > NOTCH.width, "the opened island shows the message");
  steps.push({ step: "the pointer opens the message", shape: opened });
  screenshot(session, "03-opened");
  await app.eval(LEAVE, decodeBoolean);
  await until(async () => (await app.eval(SHAPE, decodeShape))?.expanded === false, "the shut message");

  await app.width(SMALLEST_WIDTH + DYNAMIC_ISLAND_SIZE_LIMITS.widthPercent.step);
  await until(
    async () => await app.eval(`${ISLAND}?.classList.contains('dynamic-island-inside-notch') === false`, decodeBoolean),
    "the island above the smallest width",
  );
  const wider = await settledShape(app);
  assert.ok(wider.width > NOTCH.width, "above the smallest width, the island is wider than the notch");
  assert.equal(wider.earVisible, true, "above the smallest width, the side parts show");
  steps.push({ step: "other widths keep the side parts", shape: wider });
  screenshot(session, "04-wider");
  passed = true;
} catch (cause) {
  error = cause instanceof Error ? cause.message : String(cause);
  screenshot(session, "failure");
} finally {
  await closeSession(session);
  await writeFile(join(session.out, "report.json"), `${JSON.stringify({ passed, steps, error }, null, 2)}\n`);
  process.stdout.write(
    `${passed ? "PASS" : "FAIL"}${error ? `: ${error}` : ""}: report in ${join(session.out, "report.json")}\n`,
  );
  if (!passed) process.exitCode = 1;
}
