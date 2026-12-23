import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import type { ScreenAssistantView } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { Effect } from "effect";
import type { Point, Rectangle } from "electron";
import { ScreenAssistant } from "../src/main/screen-assistant";
import { writeReport } from "./channel-e2e-support";
import {
  buttonTree,
  type FixtureInput,
  fixtureDesktop,
  treeSnapshot,
  untilEvent,
} from "./screen-assistant-e2e-support";

const events = new EventEmitter();
const display = { width: 1000, height: 500, x: -1000, y: 0 };
const pid = process.pid + 1;
const title = "Fixture";
const buttons = () => [
  { title: "Search", x: 200, enabled: true },
  { title: "Preview", x: 600, enabled: true },
  { title: "Delete", x: 800, enabled: true },
];
let controls = buttons();
let windowId = 12;
let panel: Rectangle | null = null;
let observe = true;
let reads = 0;
let modelRequests = 0;
let sequence = 0;
let view: ScreenAssistantView | undefined;
let hold: Promise<void> | null = null;
const inputs: FixtureInput[] = [];
const previews: { point: Point | null; reads: number; at: number }[] = [];

const elements = Effect.fn("InstantControls.elements")(function* () {
  const revision = ++reads;
  const gate = hold;
  hold = null;
  events.emit("read");
  if (gate)
    yield* Effect.promise(() => gate).pipe(
      Effect.onInterrupt(() =>
        Effect.sync(() => {
          events.emit("cancelled");
        }),
      ),
    );
  return buttonTree({
    pid,
    windowId,
    title,
    bounds: display,
    revision,
    buttons: controls.map(({ title, x, enabled }) => ({
      title,
      enabled,
      frame: { x: display.x + x - 40, y: 192, w: 80, h: 36 },
    })),
  });
});

const desktop = fixtureDesktop({
  inputs,
  windowWidth: () => Effect.die("Unexpected coordinate input."),
  windowElements: () => elements(),
  windows: () =>
    Effect.succeed({
      windows: [{ pid, title, window_id: windowId, app_name: "Canvas", bounds: display, z_index: 1 }],
    }),
  display,
  nativeButtons: () => true,
  permitted: () => true,
});
const assistant = new ScreenAssistant({
  desktop,
  surface: { display, panel: () => panel, cursor: () => ({ x: -400, y: 130 }) },
  translate: translateFor("en"),
  sharing: () => true,
  observe: () => observe,
  capture: () =>
    Effect.sync(() => ({
      width: display.width,
      height: display.height,
      bgra: new Uint8Array(display.width * display.height * 4),
    })),
  encode: () => ({ size: display, jpeg: "fixture" }),
  step: () => {
    modelRequests++;
    return Effect.succeed({ model: "fixture", text: JSON.stringify({ mode: "ask", reply: "Which button?" }) });
  },
  preview: (point) => {
    previews.push({ point, reads, at: performance.now() });
  },
  publish: (next) => {
    view = next;
    events.emit("view");
  },
  dispose: () => {},
});

const nextEvent = (name: string) => once(events, name, { signal: AbortSignal.timeout(4000) });
const currentView = () => view;
const speech = (phase: "start" | "end" | "cancel", utteranceId: number) =>
  assistant.command({ kind: "speech", phase, utteranceId });

async function prepare() {
  const id = ++sequence;
  const before = inputs.length;
  const read = nextEvent("read");
  speech("start", id);
  await read;
  speech("end", id);
  assert.equal(inputs.length, before);
  return id;
}

async function say(text: string, utteranceId?: number) {
  const previous = view;
  assistant.command({ kind: "say", text, voice: true, ...(utteranceId === undefined ? {} : { utteranceId }) });
  await untilEvent(events, "view", () => !!view && view !== previous && !view.busy, 4000);
  assert.ok(view);
  return view;
}

const checks: string[] = [];
const timings: {
  prepared: boolean;
  preparationReads: number;
  commandReads: number;
  previewMs: number;
  simulatedInputMs: number;
}[] = [];
async function measure(prepared: boolean) {
  const before = reads;
  const id = prepared ? await prepare() : undefined;
  const sent = inputs.length;
  const previewIndex = previews.length;
  const ready = reads;
  const start = performance.now();
  const result = await say("Click Search.", id);
  assert.equal(result.error, null);
  assert.equal(inputs.length, sent + 1);
  const input = inputs.at(-1);
  assert.ok(input);
  assert.equal(input.tool, "click");
  assert.equal(input.args.delivery_mode, "background");
  assert.equal(input.args.action, "press");
  assert.equal(input.args.element_token, `${treeSnapshot(reads)}:1`);
  assert.equal(input.args.ui_tree_revision, reads);
  assert.equal(input.args.window_id, windowId);
  const preview = previews.slice(previewIndex).find((event) => event.point?.x === 200 && event.point.y === 420);
  assert.ok(preview && preview.at <= input.at);
  assert.equal(preview.reads - ready, prepared ? 0 : 1);
  assert.equal(previews.at(-1)?.point, null);
  assert.equal(reads - ready, prepared ? 1 : 2);
  assert.equal(reads - before, 2);
  timings.push({
    prepared,
    preparationReads: ready - before,
    commandReads: reads - ready,
    previewMs: preview.at - start,
    simulatedInputMs: input.at - start,
  });
}

async function reject(name: string, change: () => void) {
  const id = await prepare();
  const sent = inputs.length;
  const asked = modelRequests;
  change();
  const result = await say("Click Search.", id);
  assert.ok(result.error ?? result.reply, name);
  assert.equal(inputs.length, sent, name);
  assert.equal(previews.at(-1)?.point, null, name);
  assert.ok(modelRequests - asked <= 1, name);
  controls = buttons();
  panel = null;
  observe = true;
  checks.push(name);
}

let passed = false;
try {
  for (let i = 0; i < 5; i++) {
    await measure(i % 2 === 0);
    await measure(i % 2 !== 0);
  }
  checks.push("Preparation moves one tree read before the command. Each press uses a new native token.");
  const id = await prepare();
  const gate = Promise.withResolvers<void>();
  hold = gate.promise;
  const verification = nextEvent("read");
  const point = say("Point at Search.", id);
  await verification;
  assert.deepEqual(previews.at(-1)?.point, { x: 200, y: 420 });
  const pending = currentView();
  assert.ok(pending?.busy);
  assert.ok(!pending.marks.some((mark) => mark.kind === "pointer"));
  gate.resolve();
  const result = await point;
  assert.ok(result.marks.some((mark) => mark.kind === "pointer" && mark.x === 200 && mark.y === 420));
  assert.equal(previews.at(-1)?.point, null);
  checks.push("A prepared point previews before verification and publishes the mark after verification.");
  await Effect.runPromise(assistant.stop());

  await reject("A moved control cannot receive the old click.", () => {
    controls = [{ title: "Search", x: 240, enabled: true }];
  });
  await reject("A duplicate button blocks the click.", () => {
    controls.push({ title: "Search", x: 460, enabled: true });
  });
  await reject("A replacement with another name blocks the click.", () => {
    controls = [{ title: "Delete", x: 200, enabled: true }];
  });
  await reject("A disabled button blocks the click.", () => {
    controls = [{ title: "Search", x: 200, enabled: false }];
  });
  await reject("The panel cannot cover a prepared target.", () => {
    panel = { x: -860, y: 180, width: 160, height: 90 };
  });
  await reject("A different window cannot receive the click.", () => {
    windowId++;
  });
  await reject("A revoked observation permission cancels the prepared click.", () => {
    observe = false;
  });

  const old = ++sequence;
  const waiting = Promise.withResolvers<void>();
  hold = waiting.promise;
  const started = nextEvent("read");
  const cancelled = nextEvent("cancelled");
  speech("start", old);
  await started;
  const current = await prepare();
  await cancelled;
  speech("cancel", old);
  waiting.resolve();
  const previous = reads;
  const next = await say("Click Preview.", current);
  assert.equal(next.error, null);
  assert.equal(reads, previous + 1);
  assert.equal(inputs.at(-1)?.args.element_token, `${treeSnapshot(reads)}:2`);
  checks.push("A new utterance cancels an older read. Late cancellation cannot discard the new controls.");

  const stopGate = Promise.withResolvers<void>();
  hold = stopGate.promise;
  const reading = nextEvent("read");
  const interrupted = nextEvent("cancelled");
  const count = inputs.length;
  const askedBeforeStop = modelRequests;
  speech("start", ++sequence);
  await reading;
  await Effect.runPromise(assistant.stop());
  await interrupted;
  stopGate.resolve();
  assert.equal(inputs.length, count);
  assert.equal(modelRequests, askedBeforeStop);
  checks.push("Stop interrupts preparation without sending input or calling a model.");
  passed = true;
} finally {
  await Effect.runPromise(assistant.stop());
  assistant.close();
  const report = { passed, checks, timings, modelRequests, presses: inputs.length };
  writeReport("screen-assistant-instant-controls", report);
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length, modelRequests, timings })}\n`);
