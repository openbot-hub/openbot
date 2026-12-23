import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import {
  isScreenAssistantView,
  SCREEN_INK_LIMIT,
  type ScreenAssistantView,
  type ScreenInkMark,
} from "@openbot/contracts/ipc";
import { SCREEN_ASSISTANT_PROMPT_LIMIT } from "@openbot/contracts/team-protocol/screen-assistant-v1";
import { translateFor } from "@openbot/i18n";
import { Effect } from "effect";
import { ScreenAssistant } from "../src/main/screen-assistant";
import { assistantPrompt, overlayColors, UNREADABLE_ANSWER } from "../src/main/screen-assistant-plan";
import { writeReport } from "./channel-e2e-support";
import { desktopWithoutInput, untilEvent } from "./screen-assistant-e2e-support";

const checks: string[] = [];
const samples: { command: string; marks: number; elapsedMs: number }[] = [];
const views: ScreenAssistantView[] = [];
const requests: string[] = [];
const events = new EventEmitter();
const gate = Promise.withResolvers<void>();
let held = false;
let sharing = false;
let desktopCalls = 0;
const unexpected = (): never => {
  desktopCalls++;
  assert.fail("A local drawing attempted to read or control the desktop.");
};
const assistant = new ScreenAssistant({
  surface: {
    display: { x: -1600, y: 80, width: 1600, height: 1000 },
    panel: () => ({ x: -950, y: 80, width: 300, height: 110 }),
    cursor: unexpected,
  },
  desktop: {
    available: () => sharing,
    ...desktopWithoutInput(unexpected),
    front: unexpected,
  },
  translate: translateFor("en"),
  sharing: () => sharing,
  capture: unexpected,
  encode: unexpected,
  preview: (spot) => assert.equal(spot, null),
  publish: (view) => {
    assert.ok(isScreenAssistantView(view));
    views.push(view);
    events.emit("view");
  },
  step: (prompt, image) =>
    Effect.suspend(() => {
      assert.equal(image, undefined);
      requests.push(prompt);
      events.emit("request");
      const answer = { model: "fixture", text: JSON.stringify({ mode: "done", reply: "Reviewed." }) };
      return held ? Effect.promise(() => gate.promise).pipe(Effect.as(answer)) : Effect.succeed(answer);
    }),
  dispose: () => undefined,
});

function latest() {
  const view = views.at(-1);
  assert.ok(view);
  return view;
}

function say(text: string, voice = false) {
  assistant.command({ kind: "say", text, ...(voice ? { voice: true } : {}) });
}

function local(text: string, voice = false) {
  const calls = requests.length;
  const before = views.length;
  const start = performance.now();
  say(text, voice);
  const elapsedMs = performance.now() - start;
  assert.ok(views.length > before, text);
  const view = latest();
  assert.equal(view.busy, false, text);
  assert.equal(view.error, null, text);
  assert.equal(requests.length, calls, text);
  assert.equal(desktopCalls, 0, text);
  samples.push({ command: text, marks: view.marks.length, elapsedMs });
  return view.marks;
}

function center(mark: ScreenInkMark | undefined) {
  assert.ok(mark && mark.x2 !== undefined && mark.y2 !== undefined);
  return [(mark.x + mark.x2) / 2, (mark.y + mark.y2) / 2];
}

const until = (event: string, ready: () => boolean) => untilEvent(events, event, ready, 5000);

async function deferred(text: string) {
  const before = latest().marks;
  const calls = requests.length;
  say(text);
  await until("view", () => !latest().busy);
  assert.equal(latest().error, null);
  assert.equal(requests.length, calls + 1, text);
  assert.deepEqual(latest().marks, before, text);
}

const box = "On the overlay draw a blue box labeled Intake on the left.";
const move = "On the overlay move the last box 40 pixels right.";
let passed = false;
try {
  const initial = local(box)[0];
  assert.ok(initial);
  assert.equal(initial.kind, "box");
  assert.equal(initial.text, "Intake");
  assert.equal(initial.color, overlayColors.get("blue"));
  assert.deepEqual(center(initial), [200, 500]);
  const shifted = local(move, true)[0];
  assert.equal(shifted?.id, initial.id);
  assert.deepEqual(center(shifted), [225, 500]);
  const renamed = local('Rename the last box to "Review Queue" on the overlay.')[0];
  assert.equal(renamed?.text, "Review Queue");
  const green = local("Make the last box green on the overlay.")[0];
  assert.deepEqual(green, { ...renamed, color: overlayColors.get("green") });
  checks.push("Move, rename and color changes keep the same box.");
  sharing = true;
  const ellipse = local("Draw a red ellipse at 70%, 40% on the overlay.")[1];
  assert.equal(ellipse?.kind, "ellipse");
  assert.equal(ellipse?.color, overlayColors.get("red"));
  assert.deepEqual(center(ellipse), [700, 400]);
  const arrow = local("On the overlay draw an arrow from 20%, 30% to 80%, 65%.")[2];
  assert.equal(arrow?.kind, "arrow");
  assert.deepEqual([arrow?.x, arrow?.y, arrow?.x2, arrow?.y2], [200, 300, 800, 650]);
  const line = local("Draw a line from (1200, 800) to (320, 250) on my screen.")[3];
  assert.equal(line?.kind, "line");
  assert.deepEqual([line?.x, line?.y, line?.x2, line?.y2], [750, 800, 200, 250]);
  const label = local('On the overlay put the text "Ready" at 25%, 75%.')[4];
  assert.deepEqual([label?.kind, label?.text, label?.x, label?.y], ["label", "Ready", 250, 750]);
  const rectangle = local('On the overlay draw a rectangle centered at 960px, 360px labeled "Étape 2".')[5];
  assert.deepEqual(center(rectangle), [600, 360]);
  assert.equal(rectangle?.text, "Étape 2");
  assert.deepEqual(latest().marks[0], green);
  checks.push("Coordinates use the selected display. Neither sharing state needs a capture or pointer access.");
  assistant.command({ kind: "clear" });
  const row = local("On the overlay draw three boxes in a row labeled Input, Process, Output.");
  assert.deepEqual(
    row.map((entry) => entry.text),
    ["Input", "Process", "Output"],
  );
  assert.equal(new Set(row.map((entry) => entry.id)).size, 3);
  assert.ok(row.every((entry, index) => entry.kind === "box" && (!index || (row[index - 1]?.x2 ?? 1000) < entry.x)));
  assistant.command({ kind: "clear" });
  const ovals = local("On the overlay draw two purple ellipses labeled Tea and Coffee in a row.");
  assert.deepEqual(
    ovals.map((entry) => entry.text),
    ["Tea", "Coffee"],
  );
  assert.ok(ovals.every((entry) => entry.kind === "ellipse" && entry.color === overlayColors.get("purple")));
  assistant.command({ kind: "clear" });
  const flow = local("On the overlay draw a flow: Read -> Check -> Save.");
  assert.deepEqual(
    flow.map((entry) => entry.kind),
    ["box", "arrow", "box", "arrow", "box"],
  );
  assert.deepEqual(
    flow.filter((entry) => entry.kind === "box").map((entry) => entry.text),
    ["Read", "Check", "Save"],
  );
  for (const index of [1, 3]) {
    assert.equal(flow[index]?.x, flow[index - 1]?.x2);
    assert.equal(flow[index]?.x2, flow[index + 1]?.x);
  }
  assert.equal(requests.length, 0);
  checks.push("A row has distinct labels. A flow connects adjacent edges in order.");
  sharing = false;
  for (const text of [
    "Draw a box at the center.",
    "Draw a box in the center in Excalidraw.",
    "On the overlay draw a box at the center and click Export.",
    "On the overlay draw a box around the Search button.",
    "On the overlay draw two boxes.",
    "On the overlay draw three boxes in a row labeled One, Two.",
    "On the overlay draw a flow: First -> Second and send it.",
    "On the overlay draw a box at 50%, 8%.",
    "On the overlay draw a box at 90%, 104%.",
    "On the overlay draw a line from 20%, 30 to 70%, 40%.",
    "On the overlay make the box yellow.",
    "On the overlay move the last box right by 5000 pixels.",
    'On the overlay put the text "[redacted]" at 35%, 60%.',
    'On the overlay put the text "password=hunter2" at 35%, 60%.',
  ])
    await deferred(text);
  assert.ok(requests.every((prompt) => !prompt.includes("hunter2")));
  checks.push(
    "App instructions, unclear edits, hidden content and unsafe positions go through the normal decision path.",
  );
  assistant.command({ kind: "clear" });
  const calls = requests.length;
  held = true;
  say("Describe the diagram.");
  await until("request", () => requests.length > calls);
  say(box);
  say(move);
  assert.equal(latest().queued, 2);
  gate.resolve();
  held = false;
  await until("view", () => !latest().busy);
  assert.deepEqual(center(latest().marks[0]), [225, 500]);
  assert.equal(requests.length, calls + 1);
  checks.push("A queued edit uses the shape made by the preceding command.");
  for (let count = 1; count < SCREEN_INK_LIMIT; count++) local(box);
  assert.equal(latest().marks.length, SCREEN_INK_LIMIT);
  await deferred(box);
  assert.equal(desktopCalls, 0);
  checks.push("The local path does not displace a mark from a full drawing.");
  assistant.command({ kind: "clear" });
  const [ring] = local("Circle 76%, 61%.");
  assert.ok(ring);
  local('Show text "90 ms below the goal."');
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: ring.id });
  local("Move the reply to the bottom right.");
  assert.deepEqual(latest().reply?.position, { kind: "at", x: 1000, y: 1000 });
  local("Make the reply red.");
  local("Make it bigger.");
  assert.deepEqual(latest().reply, {
    text: "90 ms below the goal.",
    color: "#ff423d",
    size: 27,
    position: { kind: "at", x: 1000, y: 1000 },
  });
  local("Move your answer to 160px, 430px.", true);
  assert.deepEqual(latest().reply?.position, { kind: "at", x: 100, y: 430 });
  local("Place the answer above the circle.");
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: ring.id, side: "above" });
  local("Undo the last mark.");
  assert.equal(latest().reply?.position, undefined);
  assert.equal(latest().reply?.text, "90 ms below the goal.");
  local('Show the reply "A new answer."');
  assert.equal(latest().reply?.text, "A new answer.");
  assert.equal(latest().reply?.position, undefined);
  local('Show the reply "Check here" at 33.25%, 64%.');
  assert.deepEqual(latest().reply?.position, { kind: "at", x: 332.5, y: 640 });
  local(box);
  const marks = latest().marks;
  local("Hide the answer.", true);
  assert.equal(latest().reply, null);
  assert.deepEqual(latest().marks, marks);
  checks.push(
    "Local replies use a mark, a side, a corner, pixels or percentages. Restyling keeps the position. Hide keeps drawings.",
  );
  local('Show text "Keep it local" in the lower left corner.');
  await deferred("Describe the diagram.");
  const context = JSON.parse(requests.at(-1)?.split("\n").at(-1) ?? "{}");
  assert.equal(context.reply.text, "Keep it local");
  assert.equal(context.reply.position, undefined);
  assert.deepEqual(context.marks, []);
  assert.equal(latest().reply?.position, undefined);
  checks.push("A new general answer has no old position. The model receives no private location.");
  assistant.command({ kind: "clear" });
  const sequence = local("On the overlay draw a flow: Capture -> Check -> Save.");
  const step = sequence.find((mark) => mark.text === "Check");
  assert.ok(step);
  local('Show text "Read the file." above "Check".');
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: step.id, side: "above" });
  local("Move the reply below the box labeled Check.", true);
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: step.id, side: "below" });
  const last = sequence.at(-1);
  assert.ok(last);
  local("Move the answer to the right of the box labeled Save.");
  local(move);
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: last.id, side: "right" });
  assert.notDeepEqual(latest().marks.at(-1), last);
  local('Move the answer above the box labeled "Check".');
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: step.id, side: "above" });
  checks.push("A quoted label and a named box select the same drawing. A moved drawing keeps its attached answer.");
  assistant.command({ kind: "clear" });
  const circle = local("Draw a red circle at 20%, 40% on the overlay.")[0];
  assert.equal(circle?.kind, "ellipse");
  local('Show the reply "Check here" below the circle.');
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: circle.id, side: "below" });
  const blue = local(box).at(-1);
  assert.ok(blue);
  local("On the overlay draw a green rectangle on the right.");
  local("Move the reply above the blue box.");
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: blue.id, side: "above" });
  local("Move the reply above the red circle.");
  assert.deepEqual(latest().reply?.position, { kind: "mark", id: circle.id, side: "above" });
  assert.equal(local('Show text "Ready" at 25%, 75% on the overlay.').at(-1)?.kind, "label");
  assert.equal(latest().reply?.text, "Check here");
  checks.push("Replies can follow circles and colored shapes. A separate overlay label leaves the reply in place.");
  const crowdedPrompt = (letters: number) =>
    assistantPrompt({
      source: "typed",
      request: "Explain the drawing.",
      front: null,
      screen: false,
      control: false,
      update: null,
      memory: "",
      recent: Array.from({ length: 8 }, (_, turn) => `turn-${turn} ${"x".repeat(letters)}`),
      result: "",
      view: {
        ...latest(),
        marks: Array.from({ length: SCREEN_INK_LIMIT }, (_, id) => ({ ...blue, id: `mark-${id}` })),
      },
    });
  const crowded = crowdedPrompt(4_000);
  assert.ok(crowded.length + UNREADABLE_ANSWER.length < SCREEN_ASSISTANT_PROMPT_LIMIT, String(crowded.length));
  assert.ok(crowded.includes("turn-7") && !crowded.includes("turn-0"));
  assert.ok(crowdedPrompt(10).includes("turn-0"));
  checks.push("A long session drops its oldest turns, so the request and one retry fit the limit.");
  passed = true;
} finally {
  gate.resolve();
  assistant.close();
  const report = { passed, checks, desktopCalls, decisions: requests.length, samples };
  writeReport("screen-assistant-shapes", report);
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length, samples: samples.length })}\n`);
