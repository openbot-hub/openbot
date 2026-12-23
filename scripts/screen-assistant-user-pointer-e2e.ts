import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import type { ScreenAssistantView } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { Effect } from "effect";
import type { Point } from "electron";
import { ScreenAssistant } from "../src/main/screen-assistant";
import { writeReport } from "./channel-e2e-support";
import { buttonTree, type FixtureInput, fixtureDesktop, untilEvent } from "./screen-assistant-e2e-support";

const size = { width: 1000, height: 500 };
const display = { ...size, x: -1000, y: 0 };
const panel = { x: -600, y: 400, width: 200, height: 60 };
const image = { x: 300, y: 200 };
const other = { x: 700, y: 120 };

interface FixtureState {
  covered: boolean;
  held?: Promise<void>;
  mouse: Point;
  cursorReads: number;
  prompts: string[];
  answer: (string | number)[] | { mode: string; reply: string };
}

function session(observing = false) {
  const events = new EventEmitter();
  const state: FixtureState = {
    covered: false,
    mouse: { x: display.x + image.x, y: image.y },
    cursorReads: 0,
    prompts: [],
    answer: { mode: "done", reply: "A photo of a harbor." },
  };
  const inputs: FixtureInput[] = [];
  const pid = process.pid + 1;
  const desktop = fixtureDesktop({
    inputs,
    windowWidth: () => Effect.succeed(size.width),
    windowElements: () =>
      Effect.succeed(buttonTree({ pid, windowId: 7, title: "Photos", bounds: display, revision: 1, buttons: [] })),
    windows: () =>
      Effect.sync(() => {
        const photos = { pid, title: "Photos", window_id: 7, app_name: "Photos", bounds: display, z_index: 1 };
        const other = { ...photos, pid: pid + 1, title: "Notes", window_id: 9, app_name: "Notes", z_index: 2 };
        events.emit("windows", state.covered);
        return { windows: state.covered ? [other, photos] : [photos] };
      }),
    display,
    nativeButtons: () => false,
    permitted: () => true,
  });
  let view: ScreenAssistantView | undefined;
  const assistant = new ScreenAssistant({
    desktop,
    surface: {
      display,
      panel: () => panel,
      cursor: () => {
        state.cursorReads++;
        return { ...state.mouse };
      },
    },
    translate: translateFor("en"),
    sharing: () => true,
    observe: () => observing,
    capture: () =>
      Effect.sync(() => ({
        ...size,
        bgra: new Uint8Array(new Uint32Array(size.width * size.height).fill(0xff242731).buffer),
      })),
    encode: () => ({ size, jpeg: "fixture" }),
    step: (prompt) =>
      Effect.suspend(() => {
        state.prompts.push(prompt);
        events.emit("request");
        const answer = { model: "fixture", text: JSON.stringify(state.answer) };
        return Effect.promise(() => state.held ?? Promise.resolve()).pipe(Effect.as(answer));
      }),
    preview: () => {},
    publish: (next) => {
      view = next;
      events.emit("view");
    },
    dispose: () => {},
  });
  async function settled() {
    await untilEvent(events, "view", () => !!view && !view.busy, 4_000);
    assert.ok(view);
    return view;
  }
  async function say(text: string, utteranceId?: number) {
    view = undefined;
    assistant.command(
      utteranceId === undefined ? { kind: "say", text } : { kind: "say", text, voice: true, utteranceId },
    );
    return settled();
  }
  const pointerIn = (prompt: string | undefined) => {
    const match = /"userPointer":\{"x":(\d+),"y":(\d+)\}/u.exec(prompt ?? "");
    return match ? [Number(match[1]), Number(match[2])] : undefined;
  };
  async function seen(covered: boolean) {
    const signal = AbortSignal.timeout(4_000);
    for (let looks = 0; looks < 2; ) {
      const [current] = await once(events, "windows", { signal });
      if (current === covered) looks++;
    }
  }
  return { state, inputs, events, assistant, say, seen, pointerIn };
}

type Session = ReturnType<typeof session>;
const checks: string[] = [];
const samples: { typed?: number[] | undefined; spoken?: number[] | undefined } = {};

async function run(name: string, test: (app: Session) => Promise<void>, observing = false) {
  const app = session(observing);
  try {
    await test(app);
    checks.push(name);
  } finally {
    await Effect.runPromise(app.assistant.stop());
    app.assistant.close();
  }
}

let passed = false;
try {
  for (const returns of [true, false]) {
    await run(
      returns
        ? "Glide keeps an answer when another app covers the window only while the model thinks."
        : "Glide looks again when another app is still in front after the answer.",
      async (app) => {
        const held = Promise.withResolvers<void>();
        app.state.held = held.promise;
        app.assistant.command({ kind: "prepare" });
        const asked = once(app.events, "request");
        const answered = app.say("What color is the largest boat?");
        await asked;
        app.state.covered = true;
        await app.seen(true);
        if (returns) {
          app.state.covered = false;
          await app.seen(false);
        }
        held.resolve();
        const view = await answered;
        assert.equal(view.error, null);
        assert.equal(view.reply?.text, "A photo of a harbor.");
        assert.equal(app.state.prompts.length, returns ? 1 : 2);
      },
      true,
    );
  }
  await run("A typed request with this sends the mouse position to the model.", async (app) => {
    const view = await app.say("Open this image.");
    assert.equal(view.error, null);
    assert.deepEqual(app.pointerIn(app.state.prompts.at(-1)), [image.x, image.y]);
    assert.match(app.state.prompts.at(-1) ?? "", /userPointer is where the user's mouse pointer was/u);
    samples.typed = app.pointerIn(app.state.prompts.at(-1));
  });
  await run("A spoken request uses the mouse position at the end of speech.", async (app) => {
    app.assistant.command({ kind: "speech", phase: "end", utteranceId: 4 });
    app.state.mouse = { x: display.x + other.x, y: other.y };
    const view = await app.say("what is that", 4);
    assert.equal(view.error, null);
    assert.deepEqual(app.pointerIn(app.state.prompts.at(-1)), [image.x, image.y]);
    samples.spoken = app.pointerIn(app.state.prompts.at(-1));
  });
  await run("A mouse over the Glide panel is not a target.", async (app) => {
    app.state.mouse = { x: panel.x + 20, y: panel.y + 20 };
    const view = await app.say("Open this image.");
    assert.equal(view.error, null);
    assert.equal(app.pointerIn(app.state.prompts.at(-1)), undefined);
    assert.doesNotMatch(app.state.prompts.at(-1) ?? "", /userPointer/u);
  });
  await run("A request without this, that or here does not read the mouse.", async (app) => {
    const view = await app.say("Summarize the page.");
    assert.equal(view.error, null);
    assert.equal(app.state.cursorReads, 0);
    assert.doesNotMatch(app.state.prompts.at(-1) ?? "", /userPointer/u);
  });
  await run("Click this without a Glide pointer clicks the item under the mouse.", async (app) => {
    app.state.answer = ["done", image.x, image.y, "Select the photo"];
    const view = await app.say("click this");
    assert.equal(view.error, null);
    assert.deepEqual(app.pointerIn(app.state.prompts.at(-1)), [image.x, image.y]);
    assert.equal(app.inputs.filter((input) => input.tool === "click").length, 1);
  });
  await run("Click that without a Glide pointer still fails and does not read the mouse.", async (app) => {
    for (const phrase of ["Click on that.", "Can you click there?", "click it"]) {
      const view = await app.say(phrase);
      assert.ok(view.error, phrase);
    }
    assert.equal(app.state.cursorReads, 0);
    assert.equal(app.state.prompts.length, 0);
    assert.equal(app.inputs.length, 0);
  });
  passed = true;
} finally {
  writeReport("screen-assistant-user-pointer", { passed, checks, samples });
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length })}\n`);
