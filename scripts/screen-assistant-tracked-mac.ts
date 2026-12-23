import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { readFileSync } from "node:fs";
import type { Interface } from "node:readline";
import type { Writable } from "node:stream";
import type { ScreenAssistantView } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { Effect } from "effect";
import type { Point, Rectangle } from "electron";
import { ScreenAssistant } from "../src/main/screen-assistant";
import type { ScreenAssistantDesktop } from "../src/main/screen-assistant-desktop";

interface Receiver {
  desktop: ScreenAssistantDesktop;
  display: Rectangle;
  sampleImage: string;
  input: Interface;
  commands: Writable;
  allowPress: (allowed: boolean) => void;
}

interface Timing {
  seed: number;
  shownToPointerMs: number;
  imageToPointerMs: number;
  clickToReceiverMs: number;
}

interface NativeReads {
  count: () => number;
  next: () => Promise<unknown>;
}

interface ControlTiming {
  pair: number;
  prepared: boolean;
  action: "point" | "click";
  preparationMs: number;
  commandReads: number;
  endToPreviewMs: number;
  endToPointerMs?: number;
  commandToReceiverMs?: number;
  endToReceiverMs?: number;
}

function session({ desktop, display, sampleImage, input, commands, allowPress }: Receiver, voice = false) {
  const { width, height } = display;
  const events = new EventEmitter();
  const presses: { seed: number; at: number }[] = [];
  const previews: { point: Point; at: number }[] = [];
  let latest: (Point & { seed: number }) | undefined;
  let shown = 0;
  let pixels: Buffer | undefined;
  let view: ScreenAssistantView | undefined;
  let published = 0;
  let captures = 0;
  let modelRequests = 0;
  const onLine = (line: string) => {
    const [event, id, x, y] = line.split(" ");
    if (event === "shown") shown = performance.now();
    else if (event === "search") latest = { seed: Number(id), x: Number(x), y: Number(y) };
    else if (event === "pressed") presses.push({ seed: Number(id), at: performance.now() });
    else return;
    events.emit("change");
  };
  input.on("line", onLine);
  const assistant = new ScreenAssistant({
    desktop,
    surface: {
      display,
      panel: () => null,
      cursor: () => {
        assert.ok(voice, "Unexpected system cursor read.");
        return { x: display.x + width / 2, y: display.y + height / 2 };
      },
    },
    translate: translateFor("en"),
    observe: () => true,
    sharing: () => true,
    capture: () =>
      Effect.sync(() => {
        assert.ok(pixels);
        captures++;
        return { width, height, bgra: Uint8Array.from(pixels) };
      }),
    encode: () => assert.fail("The native Search control must resolve locally."),
    step: () => {
      modelRequests++;
      return Effect.fail(new Error("Unexpected model request."));
    },
    preview: (point) => {
      if (voice && point) previews.push({ point, at: performance.now() });
    },
    publish: (state) => {
      published = performance.now();
      view = state;
      events.emit("change");
    },
    dispose: () => {},
  });
  const pointer = () => view?.marks.find((mark) => mark.kind === "pointer");
  const at = (point: Point, mark: Point | undefined = pointer()) => {
    return !!mark && Math.hypot((mark.x * width) / 1000 - point.x, (mark.y * height) / 1000 - point.y) < 3;
  };
  async function until(ready: () => boolean, reason: string) {
    const signal = AbortSignal.timeout(6000);
    try {
      while (!ready()) await once(events, "change", { signal });
    } catch (error) {
      throw new Error(reason, { cause: error });
    }
  }
  async function show(seed: number) {
    commands.write(`${seed}\n`);
    await until(() => latest?.seed === seed, `Missing test image ${seed}.`);
    assert.ok(latest && latest.seed === seed && shown > 0);
    pixels?.fill(0);
    pixels = readFileSync(`${sampleImage}.bgra`);
    assert.equal(pixels.length, width * height * 4);
    return { ...latest, shown, ready: performance.now() };
  }
  async function say(text: string, lost = false, utteranceId?: number) {
    const previous = view;
    assistant.command(
      utteranceId === undefined ? { kind: "say", text } : { kind: "say", text, voice: true, utteranceId },
    );
    await until(() => !!view && view !== previous && !view.busy, `No result for ${text}.`);
    assert.ok(view);
    assert.equal(modelRequests, 0);
    if (lost) assert.ok(view.error);
    else assert.equal(view.error, null);
  }
  async function point(seed: number) {
    const image = await show(seed);
    await say("Point at Search.");
    assert.ok(at(image), "Glide did not point to the Search button.");
  }
  async function close() {
    allowPress(false);
    input.off("line", onLine);
    await Effect.runPromise(assistant.stop());
    assistant.close();
    pixels?.fill(0);
  }
  return {
    assistant,
    presses,
    previews,
    pointer,
    at,
    until,
    show,
    say,
    point,
    close,
    published: () => published,
    stats: () => ({ captures, modelRequests }),
  };
}

export async function testTrackedInput(receiver: Receiver) {
  const app = session(receiver);
  const { assistant, presses, pointer, at, until, show, say, point } = app;
  const { allowPress } = receiver;
  const timings: Timing[] = [];
  const rejected: string[] = [];
  async function reject(seed: number, reason: string) {
    assert.ok(pointer());
    await show(seed);
    await until(() => !pointer(), `The ${reason} target did not stop tracking.`);
    await say("Click it.", true);
    assert.equal(presses.length, timings.length);
    rejected.push(reason);
  }
  try {
    await point(0);
    for (let seed = 1; seed <= 5; seed++) {
      const image = await show(seed);
      await until(() => at(image), `The pointer missed Search in image ${seed}.`);
      const moved = app.published();
      assert.equal(presses.length, timings.length);
      allowPress(true);
      const click = performance.now();
      try {
        await say("Click it.");
        await until(() => presses.length > timings.length, `No Search press for image ${seed}.`);
      } finally {
        allowPress(false);
      }
      assert.equal(presses.length, timings.length + 1);
      const pressed = presses.at(-1);
      assert.ok(pressed && pressed.seed === seed && pressed.at >= click);
      timings.push({
        seed,
        shownToPointerMs: moved - image.shown,
        imageToPointerMs: moved - image.ready,
        clickToReceiverMs: pressed.at - click,
      });
    }
    await reject(998, "missing");
    await Effect.runPromise(assistant.stop());
    await point(6);
    await reject(999, "duplicate");
    return { timings, rejected, ...app.stats() };
  } finally {
    await app.close();
  }
}

export async function testPreparedInput(receiver: Receiver, reads: NativeReads) {
  const app = session(receiver, true);
  const { assistant, previews, presses } = app;
  const timings: ControlTiming[] = [];
  let utteranceId = 0;
  try {
    await app.point(0);
    assistant.command({ kind: "clear" });
    for (let pair = 1; pair <= 6; pair++) {
      for (const prepared of [pair % 2 === 0, pair % 2 !== 0]) {
        const seed = prepared ? pair + 9 : pair;
        const image = await app.show(seed);
        for (const action of ["point", "click"] as const) {
          utteranceId++;
          const before = presses.length;
          const index = previews.length;
          const started = performance.now();
          if (prepared) {
            const ready = reads.next();
            assistant.command({ kind: "speech", phase: "start", utteranceId });
            await ready;
          }
          assert.equal(previews.length, index);
          assert.equal(presses.length, before);
          const initial = reads.count();
          const end = performance.now();
          assistant.command({ kind: "speech", phase: "end", utteranceId });
          receiver.allowPress(action === "click");
          const command = performance.now();
          try {
            await app.say(action === "click" ? "Click Search." : "Point at Search.", false, utteranceId);
            if (action === "click")
              await app.until(() => presses.length > before, `Missing Search press in pair ${pair}.`);
          } finally {
            receiver.allowPress(false);
          }
          const preview = previews[index];
          assert.ok(preview && preview.at >= end && app.at(image, preview.point));
          const row: ControlTiming = {
            pair,
            action,
            prepared,
            preparationMs: prepared ? end - started : 0,
            commandReads: reads.count() - initial,
            endToPreviewMs: preview.at - end,
          };
          assert.equal(row.commandReads, prepared ? 1 : 2);
          if (action === "point") {
            assert.ok(app.at(image));
            assert.equal(presses.length, before);
            row.endToPointerMs = app.published() - end;
          } else {
            assert.equal(presses.length, before + 1);
            const pressed = presses[before];
            assert.ok(pressed && pressed.at >= command && pressed.seed === seed);
            row.commandToReceiverMs = pressed.at - command;
            row.endToReceiverMs = pressed.at - end;
          }
          timings.push(row);
        }
      }
    }
    assert.equal(presses.length, 12);
    return { timings, presses: presses.length, ...app.stats() };
  } finally {
    await app.close();
  }
}
