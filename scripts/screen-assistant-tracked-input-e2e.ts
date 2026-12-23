import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { ScreenAssistantView } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { Effect } from "effect";
import type { Point } from "electron";
import { ScreenAssistant } from "../src/main/screen-assistant";
import { writeReport } from "./channel-e2e-support";
import {
  buttonTree,
  type FixtureInput,
  fixtureDesktop,
  treeSnapshot,
  untilEvent,
} from "./screen-assistant-e2e-support";

const size = { width: 1000, height: 500 };
const display = { ...size, x: -1000, y: 0 };
const initial = { x: 144, y: 234 };
const moved = { x: 731, y: 329 };
const half = 12;

function frame(squares: Point[]) {
  const pixels = new Uint32Array(size.width * size.height).fill(0xff242731);
  for (const { x, y } of squares) {
    for (let row = y - half; row < y + half; row++) {
      const offset = row * size.width + x;
      pixels.fill(0xff27a8eb, offset - half, offset + half);
    }
  }
  return { ...size, bgra: new Uint8Array(pixels.buffer) };
}

function session(native: boolean) {
  const events = new EventEmitter();
  const response: (string | number)[] = [];
  const state = {
    squares: [initial],
    buttons: native ? [{ name: "Search", point: initial }] : [],
    windowId: 7,
    sharing: true,
    observe: true,
    revision: 0,
    requests: 0,
    response,
    prompt: "",
    captures: 0,
  };
  const inputs: FixtureInput[] = [];
  const pid = process.pid + 1;
  const title = "Generated image";
  const elements = () => {
    state.revision++;
    return buttonTree({
      pid,
      windowId: state.windowId,
      title,
      bounds: display,
      revision: state.revision,
      buttons: state.buttons.map(({ name, point }) => ({
        title: name,
        enabled: true,
        frame: { x: display.x + point.x - half, y: point.y - half, w: 2 * half, h: 2 * half },
      })),
    });
  };
  const desktop = fixtureDesktop({
    inputs,
    windowWidth: () => Effect.succeed(size.width),
    windowElements: () => Effect.sync(elements),
    windows: () =>
      Effect.succeed({
        windows: [{ pid, title, window_id: state.windowId, app_name: "Canvas", bounds: display, z_index: 1 }],
      }),
    display,
    nativeButtons: () => true,
    permitted: () => state.sharing,
  });
  let view: ScreenAssistantView | undefined;
  let published = 0;
  const assistant = new ScreenAssistant({
    desktop,
    surface: { display, panel: () => null, cursor: () => assert.fail("Unexpected cursor read") },
    translate: translateFor("en"),
    sharing: () => state.sharing,
    observe: () => state.observe,
    capture: () =>
      Effect.sync(() => {
        state.captures++;
        return frame(state.squares);
      }),
    encode: () => ({ size, jpeg: "generated" }),
    step: (prompt) =>
      Effect.sync(() => {
        state.requests++;
        state.prompt = prompt;
        const answer =
          !native && state.requests === 1
            ? ["point", initial.x, initial.y]
            : state.response.length
              ? state.response
              : { mode: "ask", reply: "Which button do you mean?" };
        return { model: "fixture", text: JSON.stringify(answer) };
      }),
    preview: () => {},
    publish: (next) => {
      published = performance.now();
      view = next;
      events.emit("view");
    },
    dispose: () => {},
  });
  const until = (ready: () => boolean) => untilEvent(events, "view", ready, 4_000);
  async function say(text: string) {
    assistant.command({ kind: "say", text });
    await until(() => !!view && !view.busy);
    assert.ok(view);
    return view;
  }
  const pointer = () => view?.marks.find((mark) => mark.kind === "pointer");
  function at(point: Point) {
    const mark = pointer();
    return mark?.x === point.x && mark.y === point.y * 2;
  }
  async function move(point: Point) {
    const start = performance.now();
    state.squares = [point];
    for (const button of state.buttons) button.point = point;
    await until(() => at(point));
    return published - start;
  }
  async function stop() {
    await Effect.runPromise(assistant.stop());
    assert.equal(pointer(), undefined);
  }
  return {
    state,
    snapshot: () => treeSnapshot(state.revision),
    inputs,
    assistant,
    until,
    say,
    pointer,
    at,
    move,
    stop,
  };
}

type Session = ReturnType<typeof session>;
const checks: string[] = [];
const motionMs: number[] = [];
const inputMs: number[] = [];

async function run(name: string, test: (app: Session) => Promise<void>, native = true) {
  const app = session(native);
  try {
    const view = await app.say(native ? "point at Search" : "point at the blue square");
    assert.equal(view.error, null, name);
    assert.ok(app.at(initial), name);
    assert.equal(app.state.requests, native ? 0 : 1, name);
    assert.equal(app.inputs.length, 0, name);
    await test(app);
    checks.push(name);
  } finally {
    await app.stop();
    app.assistant.close();
  }
}

async function rejected(name: string, change: (state: Session["state"]) => void, waitForLoss = false) {
  await run(name, async (app) => {
    change(app.state);
    if (waitForLoss) await app.until(() => !app.pointer());
    await app.say("click it");
    assert.equal(app.inputs.length, 0, name);
    assert.equal(app.state.requests, 0, name);
    assert.equal(app.pointer(), undefined, name);
  });
}

let passed = false;
try {
  await run(
    "A model point follows a moving square without input or another model request.",
    async (app) => {
      for (const point of [moved, { x: 315, y: 248 }, initial]) motionMs.push(await app.move(point));
      assert.equal(app.state.requests, 1);
      assert.equal(app.inputs.length, 0);
      await app.say("click it");
      assert.equal(app.state.requests, 2);
      assert.match(app.state.prompt, /"pointerTarget":\{"x":144,"y":234\}/u);
      assert.equal(app.inputs.length, 0);
    },
    false,
  );
  await run(
    "A different model click cannot replace the tracked target.",
    async (app) => {
      app.state.response = ["done", moved.x, moved.y, "Select it"];
      const view = await app.say("Can you click on it?");
      assert.ok(view.error);
      assert.equal(app.inputs.length, 0);
    },
    false,
  );
  await run(
    "The answer to an explicit visual click must agree with the new location.",
    async (app) => {
      await app.move(moved);
      app.state.response = ["done", moved.x, moved.y, "Select the blue square"];
      const view = await app.say("Please click there.");
      assert.equal(view.error, null);
      assert.equal(app.inputs.length, 1);
      assert.equal(app.state.requests, 2);
      assert.match(app.state.prompt, /"pointerTarget":\{"x":731,"y":329\}/u);
    },
    false,
  );
  await run("A lost pointer cannot become an unanchored click.", async (app) => {
    app.state.squares = [];
    await app.until(() => !app.pointer());
    for (const phrase of ["Click it.", "Click on that.", "Can you click there?", "Please click it again."]) {
      assert.ok((await app.say(phrase)).error);
    }
    assert.equal(app.state.requests, 0);
    assert.equal(app.inputs.length, 0);
  });
  await run("Each explicit click uses a new native token for the visible Search button.", async (app) => {
    for (const point of [moved, initial, moved, initial, moved]) {
      motionMs.push(await app.move(point));
      assert.equal(app.inputs.length, inputMs.length);
      const { revision, captures } = app.state;
      const start = performance.now();
      const view = await app.say("click it");
      assert.equal(view.error, null);
      assert.equal(app.inputs.length, inputMs.length + 1);
      const input = app.inputs.at(-1);
      assert.ok(input);
      inputMs.push(input.at - start);
      assert.ok(app.state.captures > captures);
      assert.ok(app.state.revision >= revision + 2);
      assert.equal(input.tool, "click");
      assert.equal(input.args.action, "press");
      assert.equal(input.args.delivery_mode, "background");
      assert.equal(input.args.element_token, `${app.snapshot()}:1`);
      assert.equal(input.args.ui_tree_revision, app.state.revision);
      assert.equal(input.args.window_id, app.state.windowId);
      assert.equal(app.state.requests, 0);
    }
  });
  await rejected("A missing target blocks an immediate click.", (state) => {
    state.squares = [];
  });
  await rejected("A second visual match blocks an immediate click.", (state) => {
    state.squares.push(moved);
  });
  await rejected("Two native Search buttons block input.", (state) => {
    state.buttons.push({ name: "Search", point: moved });
  });
  await rejected("The native control and the picture must agree.", (state) => {
    state.buttons = [{ name: "Search", point: moved }];
  });
  await rejected("A new button at the same position cannot reuse the previous request.", (state) => {
    state.buttons = [{ name: "Delete", point: initial }];
  });
  await rejected("A different window cannot receive the click.", (state) => {
    state.windowId++;
  });
  await rejected("Loss of screen sharing blocks input.", (state) => {
    state.sharing = false;
  });
  await rejected(
    "Loss of observation removes the pointer and blocks later input.",
    (state) => {
      state.observe = false;
    },
    true,
  );
  await rejected(
    "The observer hides an ambiguous target before the next request.",
    (state) => {
      state.squares.push(moved);
    },
    true,
  );
  await run("Clear removes the pointer. A new point works and Stop removes it.", async (app) => {
    app.assistant.command({ kind: "clear" });
    assert.equal(app.pointer(), undefined);
    await app.say("point at Search");
    assert.ok(app.at(initial));
    await app.stop();
    assert.equal(app.inputs.length, 0);
  });
  passed = true;
} finally {
  const report = { passed, checks, frameChangeToPointerMs: motionMs, clickToSimulatedDriverMs: inputMs };
  writeReport("screen-assistant-tracked-input", report);
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length, motionMs, inputMs })}\n`);
