import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { isScreenAssistantView, type ScreenAssistantView } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { redactSecrets } from "@openbot/logging";
import { Effect } from "effect";
import type { Point } from "electron";
import { screenInkObserver } from "../src/backend/agent/screen-assistant-ink";
import { ScreenAssistant } from "../src/main/screen-assistant";
import { observeInk } from "../src/main/screen-assistant-ink-stream";
import { writeReport } from "./channel-e2e-support";
import { desktopWithoutInput, untilEvent } from "./screen-assistant-e2e-support";

const events = new EventEmitter();
const checks: string[] = [];
const firstMarkMs: number[] = [];
const correctionMs: number[] = [];
const stopMs: number[] = [];
const display = { x: -1000, y: 0, width: 1000, height: 500 };
const here = { x: -762, y: 160 };
const other = { x: -300, y: 370 };
const question = "Circle this and compare it with the 500 ms goal.";
const requests: {
  prompt: string;
  partial: ((text: string) => void) | undefined;
  answer: ReturnType<typeof Promise.withResolvers<string>>;
}[] = [];
const frames: Uint8Array[] = [];
const views: ScreenAssistantView[] = [];
let cursor = here;
let reads = 0;
let preview: Point | null = null;
let id = 0;
let windowId = 4;
let sharing = true;
let pattern: "left" | "below" | "value" | undefined;
let inputs = 0;
let interrupts = 0;
let beforeRelease = 0;
let cleanup:
  | {
      requested: ReturnType<typeof Promise.withResolvers<void>>;
      released: ReturnType<typeof Promise.withResolvers<void>>;
    }
  | undefined;
const unexpected = (): never => {
  inputs++;
  assert.fail("A screen question attempted to use app input.");
};
const assistant = new ScreenAssistant({
  surface: {
    display,
    panel: () => ({ x: -650, y: 0, width: 300, height: 65 }),
    cursor: () => {
      reads++;
      return cursor;
    },
  },
  desktop: {
    available: () => true,
    ...desktopWithoutInput(unexpected),
    front: () => Effect.succeed({ pid: 7, windowId, title: "Test", appName: "Board", bounds: display }),
  },
  translate: translateFor("en"),
  sharing: () => sharing,
  capture: () =>
    Effect.sync(() => {
      assert.ok(sharing);
      const width = pattern ? 500 : 8;
      const height = width / 2;
      const bgra = new Uint8Array(width * height * 4).fill(42);
      if (pattern === "value") {
        for (let row = 75; row < 87; row++)
          for (let col = 98; col < 140; col += 2) bgra[(row * width + col) * 4 + 2] = 220;
      } else if (pattern) {
        const firstRow = pattern === "below" ? 150 : 0;
        const lastColumn = pattern === "left" ? 270 : width;
        for (let row = firstRow; row < height; row++)
          for (let col = 0; col < lastColumn; col += 2) bgra[(row * width + col) * 4 + 2] = 220;
      }
      frames.push(bgra);
      return { width, height, bgra };
    }),
  encode: () => ({ size: { width: 500, height: 250 }, jpeg: "fixture" }),
  preview: (spot) => {
    preview = spot;
  },
  publish: (view) => {
    assert.ok(isScreenAssistantView(view));
    views.push(view);
    events.emit("change");
  },
  step: (prompt, image, drawing) =>
    Effect.suspend(() => {
      assert.equal(image, "fixture");
      const answer = Promise.withResolvers<string>();
      requests.push({
        prompt,
        answer,
        partial: drawing && screenInkObserver(() => redactSecrets, observeInk(drawing)),
      });
      events.emit("change");
      return Effect.promise(() => answer.promise).pipe(
        Effect.onInterrupt(() =>
          Effect.suspend(() => {
            interrupts++;
            const pending = cleanup;
            if (!pending) return Effect.void;
            pending.requested.resolve();
            return Effect.promise(() => pending.released.promise);
          }),
        ),
        Effect.map((text) => ({ model: "fixture", text })),
      );
    }),
  dispose: () => {},
});

function latest() {
  const view = views.at(-1);
  assert.ok(view);
  return view;
}

const until = (ready: () => boolean) => untilEvent(events, "change", ready, 4_000);

function speech(phase: "start" | "end" | "cancel", utteranceId = id) {
  assistant.command({ kind: "speech", phase, utteranceId });
}

function say(text: string, utteranceId?: number) {
  assistant.command({ kind: "say", text, ...(utteranceId ? { voice: true, utteranceId } : {}) });
}

function clear() {
  assistant.command({ kind: "clear" });
}

async function ask() {
  const calls = requests.length;
  const before = reads;
  speech("start", ++id);
  cursor = other;
  speech("end");
  cursor = here;
  speech("end");
  cursor = other;
  const start = performance.now();
  say(question, id);
  await until(() => !!latest().marks.length);
  firstMarkMs.push(performance.now() - start);
  assert.equal(latest().busy, true);
  assert.equal(latest().reply, null);
  assert.equal(latest().marks.length, 1);
  const mark = latest().marks[0];
  assert.deepEqual([mark?.kind, mark?.x, mark?.y], ["ring", 238, 320]);
  assert.deepEqual(preview, { x: 238, y: 320 });
  assert.equal(reads, before + 2);
  await until(() => requests.length > calls);
  assert.equal(requests.length, calls + 1);
  const request = requests[calls];
  assert.ok(request);
  const context = JSON.parse(request.prompt.slice(request.prompt.lastIndexOf("\n") + 1));
  assert.deepEqual(context.pointerTarget, { x: 119, y: 80 });
  assert.equal(context.request, "compare it with the 500 ms goal.");
  assert.equal(context.source, "voice");
  assert.equal(context.control, false);
  assert.ok(frames.every((frame) => !frame.some(Boolean)));
  return request.answer;
}

const done = (reply: string) => JSON.stringify({ mode: "done", reply });
const idle = () => until(() => !latest().busy);
let passed = false;
try {
  const answer = await ask();
  const first = latest().marks[0];
  const value = done("The value is 80 ms below the goal.");
  requests.at(-1)?.partial?.(value);
  assert.ok(latest().busy);
  assert.equal(latest().reply?.text, "The value is 80 ms below the goal.");
  const firstPreview = latest().reply;
  answer.resolve(value);
  await idle();
  assert.equal(latest().reply?.text, "The value is 80 ms below the goal.");
  assert.deepEqual(latest().reply?.position, { kind: "near", x: 238, y: 320 });
  assert.deepEqual(latest().reply, firstPreview);
  assert.deepEqual(latest().marks, [first]);
  assert.equal(preview, null);
  checks.push("The latest pause sets the target. The ring and pointer appear before the read-only request returns.");
  clear();
  const count = requests.length;
  const before = reads;
  say(question, id);
  await idle();
  assert.ok(latest().error);
  speech("end", ++id);
  speech("cancel");
  say(question, id);
  await idle();
  assert.ok(latest().error);
  cursor = { x: -500, y: 21 };
  speech("end", ++id);
  say(question, id);
  await idle();
  assert.ok(latest().error);
  sharing = false;
  speech("end", ++id);
  say(question);
  await idle();
  assert.ok(latest().error);
  assert.equal(reads, before + 2);
  assert.equal(requests.length, count);
  assert.equal(frames.length, count);
  assert.equal(latest().marks.length, 0);
  sharing = true;
  checks.push(
    "Consumed, cancelled and covered positions cannot fall back to the current mouse. Sharing off blocks capture.",
  );
  for (const reason of ["clear", "switched", "revoked", "input"]) {
    clear();
    const pending = await ask();
    requests.at(-1)?.partial?.(done("Temporary."));
    assert.equal(latest().reply?.text, "Temporary.");
    if (reason === "clear") clear();
    if (reason === "switched") windowId++;
    if (reason === "revoked") sharing = false;
    pending.resolve(
      reason === "input"
        ? JSON.stringify({ mode: "done", reply: "Clicked.", actions: [{ kind: "click", x: 30, y: 50 }] })
        : done("Late reply"),
    );
    await idle();
    assert.equal(latest().marks.length, 0, reason);
    assert.equal(latest().reply, null, reason);
    assert.equal(preview, null, reason);
    assert.equal(inputs, 0);
    sharing = true;
  }
  checks.push("Clear, window changes, revoked access and app actions discard provisional marks and late replies.");
  for (let i = 0; i < 10; i++) {
    clear();
    const pending = await ask();
    say("On the overlay draw a red ellipse on the right.");
    assert.equal(latest().queued, 1);
    const start = performance.now();
    say("Actually, on the overlay draw a blue box on the left.");
    await idle();
    correctionMs.push(performance.now() - start);
    pending.resolve(done("Stale reply"));
    await pending.promise;
    assert.equal(latest().queued, 0);
    assert.deepEqual(
      latest().marks.map((mark) => mark.kind),
      ["box"],
    );
    assert.equal(preview, null);
    assert.equal(latest().reply, null);
    assert.equal(latest().error, null);
    clear();
    const late = await ask();
    const stop = performance.now();
    say("Stop now.");
    await idle();
    stopMs.push(performance.now() - stop);
    late.resolve(done("Stale reply"));
    await late.promise;
    assert.equal(latest().marks.length, 0);
    assert.equal(latest().reply, null);
    assert.equal(preview, null);
  }
  assert.equal(interrupts, 20);
  assert.equal(requests.length, 25);
  assert.equal(inputs, 0);
  checks.push(
    "Ten replacements and ten Stop commands cancel a held request. No stale reply or queued command takes effect.",
  );
  for (let attempt = 0; attempt < 3; attempt++) {
    clear();
    const held = await ask();
    cleanup = { requested: Promise.withResolvers<void>(), released: Promise.withResolvers<void>() };
    say("Instead, draw a red ellipse on the right on the overlay.");
    await cleanup.requested.promise;
    if (latest().marks.length === 1 && latest().marks[0]?.kind === "ellipse") beforeRelease++;
    await idle();
    say("On the overlay draw a blue box on the left.");
    await idle();
    const kinds = () => latest().marks.map((mark) => mark.kind);
    assert.deepEqual(kinds(), ["ellipse", "box"]);
    requests.at(-1)?.partial?.(done("Stale preview"));
    assert.equal(latest().reply, null);
    cleanup.released.resolve();
    cleanup = undefined;
    held.resolve(done("Stale reply"));
    await held.promise;
    assert.deepEqual(kinds(), ["ellipse", "box"]);
    assert.equal(latest().reply, null);
    assert.equal(latest().queued, 0);
  }
  assert.equal(interrupts, 23);
  assert.equal(requests.length, 28);
  assert.equal(inputs, 0);
  assert.equal(beforeRelease, 3);
  checks.push(
    "A local correction and the next request finish before provider cleanup. Late output of the old request has no effect.",
  );
  clear();
  pattern = "left";
  cursor = { x: -500, y: 250 };
  speech("end", ++id);
  cursor = other;
  say("What does this button do?", id);
  await until(() => requests.length === 29);
  const read = requests.at(-1);
  assert.ok(read);
  const context = JSON.parse(read.prompt.split("\n").at(-1) ?? "{}");
  assert.deepEqual(context.pointerTarget, { x: 250, y: 125 });
  assert.equal(context.control, false);
  assert.equal(context.replyLayout, undefined);
  read.answer.resolve(done("It opens the next page."));
  await idle();
  assert.deepEqual(latest().reply?.position, { kind: "near", x: 500, y: 500, side: "right" });
  assert.deepEqual(latest().marks, []);
  assert.equal(inputs, 0);
  assert.ok(frames.every((frame) => !frame.some(Boolean)));
  checks.push(
    "A direct question uses the speech position. The emptier side is preferred. It needs no extra image, mark or app input.",
  );
  pattern = undefined;
  clear();
  const held = await ask();
  cursor = other;
  speech("end", ++id);
  cursor = here;
  say("Move the reply here.", id);
  assert.equal(latest().queued, 1);
  held.resolve(done("Ready."));
  await idle();
  assert.deepEqual(latest().reply?.position, { kind: "near", x: 700, y: 740 });
  assert.equal(requests.length, 30);
  assert.equal(inputs, 0);
  checks.push("A queued move uses the saved point and edits the preceding answer without a model call.");
  clear();
  const pendingReply = await ask();
  say("Hide the answer.");
  pendingReply.resolve(done("Hidden"));
  await idle();
  assert.equal(latest().reply, null);
  assert.equal(latest().marks[0]?.kind, "ring");
  clear();
  cursor = here;
  for (const [command, suggestion, expected] of [
    [
      "What is this value?",
      { kind: "near", x: 100, y: 72, x2: 148, y2: 92 },
      { kind: "near", x: 200, y: 288, x2: 296, y2: 368 },
    ],
    ["What am I pointing at?", { kind: "near", x: 400, y: 72, x2: 450, y2: 92 }, { kind: "near", x: 238, y: 320 }],
    ["What is this? Answer in the top right.", { kind: "at", x: 40, y: 48 }, { kind: "at", x: 1000, y: 0 }],
  ] as const) {
    const calls = requests.length;
    say(command);
    await until(() => requests.length > calls);
    const request = requests.at(-1);
    assert.ok(request);
    assert.deepEqual(JSON.parse(request.prompt.split("\n").at(-1) ?? "{}").pointerTarget, { x: 119, y: 80 });
    request.answer.resolve(JSON.stringify({ mode: "done", reply: "A count.", replyPosition: suggestion }));
    await idle();
    assert.deepEqual(latest().reply?.position, expected);
    assert.equal(inputs, 0);
    assert.equal(latest().marks.length, 0);
  }
  checks.push(
    "A late answer stays hidden. A model area must contain the selected point. The requested position takes priority.",
  );
  clear();
  pattern = "below";
  cursor = { x: -500, y: 250 };
  const beforeQuestion = requests.length;
  say("What's this?");
  await until(() => requests.length > beforeQuestion);
  const bounds = { kind: "near", x: 230, y: 120, x2: 270, y2: 130 };
  requests.at(-1)?.answer.resolve(JSON.stringify({ mode: "done", reply: "A heading.", replyPosition: bounds }));
  await idle();
  assert.deepEqual(latest().reply?.position, { kind: "near", x: 460, y: 480, x2: 540, y2: 520, side: "above" });
  assert.equal(inputs, 0);
  assert.ok(frames.every((frame) => !frame.some(Boolean)));
  checks.push("Red text below the target leaves several clear sides. The answer uses a clear side.");
  clear();
  const beforeDigest = requests.length;
  say("Check my new messages.");
  await until(() => requests.length > beforeDigest);
  const digest = "Nora: the new logo is ready\nPeter: moved the call to Monday";
  requests.at(-1)?.answer.resolve(JSON.stringify({ mode: "done", reply: digest, replyPosition: bounds }));
  await idle();
  assert.equal(latest().reply?.text, digest);
  assert.equal(latest().reply?.position, undefined);
  checks.push("A reply with several lines stays under the toolbar and does not cover the app.");
  clear();
  pattern = "value";
  cursor = here;
  const previous = requests.length;
  say(question);
  await until(() => requests.length > previous);
  const number = requests.at(-1);
  assert.ok(number);
  const previewMark = latest().marks[0];
  assert.equal(previewMark?.kind, "ellipse");
  const reply = done("The value is 40 ms below the goal.");
  number.partial?.(reply);
  const early = latest().reply;
  assert.ok(early?.avoid?.length);
  number.answer.resolve(reply);
  await idle();
  assert.deepEqual(latest().reply, early);
  assert.deepEqual(latest().marks, [previewMark]);
  say("What's this?");
  await until(() => requests.length > previous + 1);
  const next = requests.at(-1);
  assert.ok(next);
  const nextPrompt = JSON.parse(next.prompt.split("\n").at(-1) ?? "{}");
  assert.equal(nextPrompt.reply.text, early.text);
  assert.equal(nextPrompt.reply.avoid, undefined);
  assert.equal(nextPrompt.reply.position, undefined);
  next.answer.resolve(done("The counter."));
  await idle();
  assert.equal(inputs, 0);
  assert.ok(frames.every((frame) => !frame.some(Boolean)));
  checks.push(
    "A selected value gets an outline. Its reply is stable and local placement data stays out of the next prompt.",
  );
  clear();
  pattern = undefined;
  cursor = other;
  const spoken = (index: number) => {
    const prompt = requests[index]?.prompt ?? "";
    return JSON.parse(prompt.slice(prompt.lastIndexOf("\n") + 1)).request;
  };
  const answerNext = async (index: number, expected: string) => {
    await until(() => requests.length > index);
    assert.equal(requests.length, index + 1);
    assert.equal(spoken(index), expected);
    requests[index]?.answer.resolve(done("Ready."));
    await idle();
  };
  const hear = (text: string) => {
    speech("start", ++id);
    speech("end");
    say(text, id);
  };
  let sent = requests.length;
  const complete = performance.now();
  hear("Tell me a short story about a lamp.");
  await until(() => requests.length > sent);
  const completeMs = performance.now() - complete;
  assert.ok(completeMs < 500, String(completeMs));
  await answerNext(sent, "Tell me a short story about a lamp.");
  hear("Can you uh tell me a story about the uh");
  assert.equal(latest().busy, false);
  speech("start", ++id);
  await new Promise((resolve) => setTimeout(resolve, 1_500));
  assert.equal(requests.length, sent + 1);
  speech("end");
  say("Green lamp.", id);
  await answerNext(sent + 1, "Can you uh tell me a story about the Green lamp.");
  sent = requests.length;
  speech("start", ++id);
  speech("end");
  const firstPart = id;
  speech("start", ++id);
  say("Tell me about a", firstPart);
  speech("end");
  say("Um.", id);
  hear("Red lamp.");
  await answerNext(sent, "Tell me about a Red lamp.");
  const alone = performance.now();
  hear("Tell me a story about the");
  speech("start", ++id);
  speech("cancel");
  await until(() => requests.length > sent + 1);
  const aloneMs = performance.now() - alone;
  assert.ok(aloneMs >= 1_000 && aloneMs < 2_500, String(aloneMs));
  await answerNext(sent + 1, "Tell me a story about the");
  sent = requests.length;
  for (const end of ["Stop.", "Never mind.", "Wait."]) {
    hear("Tell me a story about the");
    hear(end);
  }
  hear("Tell me a story about the");
  hear("Actually, tell me a joke.");
  await answerNext(sent, "Actually, tell me a joke.");
  sent = requests.length;
  for (const [index, [text, hint]] of [
    ["Write the name Mar Martin.", "Use only Martin "],
    ["Write the name Marta Nowak.", null],
  ].entries()) {
    hear(String(text));
    await until(() => requests.length > sent + index);
    const prompt = requests[sent + index]?.prompt ?? "";
    assert.equal(prompt.includes("is probably a stutter"), hint !== null);
    if (hint) assert.ok(prompt.includes(hint));
    await answerNext(sent + index, String(text));
  }
  checks.push(
    "An unfinished sentence waits for its next words and becomes one request. A complete sentence starts at once. Stop, Never mind and a correction drop the unfinished words. A cut start of a name adds a hint for the model.",
  );
  passed = true;
} finally {
  cleanup?.released.resolve();
  assistant.close();
  for (const request of requests) request.answer.resolve(done("Closed"));
  const report = {
    passed,
    checks,
    firstMarkMs,
    correctionMs,
    stopMs,
    inputs,
    interrupts,
    beforeRelease,
    requests: requests.length,
  };
  writeReport("screen-assistant-feedback", report);
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length, interrupts })}\n`);
