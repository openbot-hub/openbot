import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { mkdirSync, mkdtempSync, rmdirSync, writeFileSync } from "node:fs";
import { createServer, type Socket } from "node:net";
import { join } from "node:path";
import { type AgentModelOption, SCREEN_ASSISTANT_QUEUE_LIMIT, type ScreenAssistantView } from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord, isValueArray } from "@openbot/contracts/runtime-values";
import { en, translateFor } from "@openbot/i18n";
import { sourceText } from "@openbot/i18n/source";
import { redactSecrets } from "@openbot/logging";
import { Effect } from "effect";
import { screenInkSnapshot } from "../src/backend/agent/screen-assistant-ink";
import {
  CLICK_RESPONSE_FORMAT,
  screenAssistantModel,
  screenAssistantPrompt,
} from "../src/backend/agent/screen-assistant-model";
import { redactMcpValues } from "../src/backend/mcp-redaction";
import { RemoteComputerUse } from "../src/main/client-computer-use";
import { CuaDriverActionTap } from "../src/main/cua-driver-action-tap";
import { CuaDriverDaemonClient } from "../src/main/cua-driver-daemon-client";
import { parseAnswerLine } from "../src/main/cua-driver-structured-text";
import { createExternalLinkPreferenceStore, ExternalLinkOpener } from "../src/main/external-link-opener";
import { ScreenAssistant } from "../src/main/screen-assistant";
import { ScreenAssistantDesktop } from "../src/main/screen-assistant-desktop";
import { observeInk } from "../src/main/screen-assistant-ink-stream";
import { assistantPlan } from "../src/main/screen-assistant-plan";
import { type FixtureInput, fixtureDesktop, noMenus, untilEvent } from "./screen-assistant-e2e-support";

const directory = ".openbot-build/screen-assistant";
mkdirSync(directory, { recursive: true });
const work = mkdtempSync(join(directory, "run-"));
const address = (name: string) =>
  process.platform === "win32" ? `\\\\.\\pipe\\openbot-screen-${process.pid}-${name}` : join(work, name);
const events = new EventEmitter();
const received: { name: string; args: DynamicRecord }[] = [];
const sockets = new Set<Socket>();
const target = {
  pid: 3901,
  window_id: 42,
  app_name: "Sketch",
  z_index: 10,
  bounds: { x: -1504, y: 80, width: 1440, height: 840 },
};
const display = { x: -1600, y: 0, width: 1600, height: 1024 };
const size = { width: 1000, height: 640 };
let switched = false;
let behind = false;
let passwordInFront = false;
let otherAppInFront = false;
let raises = false;
let otherDisplayInFront = true;
let besideFront = false;
let tiled: "beside" | "front" | null = null;
const tile = { x: -1600, y: 0, width: 92, height: 1024 };
let popoverInFront = false;
let consentInFront = false;
let inputRefused = false;
const popover = { x: -1200, y: 20, width: 200, height: 100 };
const consent = { x: -1200, y: 200, width: 200, height: 160 };
const popoverPoint = { x: 312, y: 25 };
let activePid = 0;
let moved = false;
let title = "Draft";
let widthReads = 0;
let version = 0;
let cursorLookups = 0;
let controls: { name: string; offset?: number; disabled?: boolean; role?: string }[] = [];
let nextControls: typeof controls | undefined;
let truncated = false;
function elements() {
  const snapshot = `s${version.toString(16).padStart(8, "0")}`;
  const rows = controls.map(({ name, offset = 0, disabled, role }, i) => ({
    element_index: i + 1,
    element_token: `${snapshot}:${i + 1}`,
    title: name,
    label: name,
    role: role ?? "AXButton",
    actions: ["AXPress"],
    enabled: !disabled,
    frame: { x: -710 + offset, y: 500, w: 140, h: 88 },
  }));
  return {
    pid: target.pid,
    window_id: target.window_id,
    window_title: title,
    window_bounds: target.bounds,
    snapshot_id: snapshot,
    ui_tree_revision: version,
    truncated,
    elements_complete: false,
    returned_element_count: rows.length,
    total_element_count: rows.length,
    elements: rows,
  };
}
let changeDuringRead = false;
let permissionRequest = false;
let dragRejected = false;
let systemDialog = false;
let renameDuringRead = false;
let ended = 0;
let started = 0;
let releaseCount = 0;
const daemon = createServer((socket) => {
  sockets.add(socket);
  socket.on("close", () => sockets.delete(socket));
  socket.on("error", () => socket.destroy());
  socket.setEncoding("utf8");
  let buffer = "";
  socket.on("data", (data: string) => {
    buffer += data;
    while (buffer.includes("\n")) {
      const end = buffer.indexOf("\n");
      const message = parseAnswerLine(buffer.slice(0, end));
      buffer = buffer.slice(end + 1);
      assert.ok(isDynamicRecord(message));
      let state: DynamicRecord = {};
      if (message.method === "session_end") ended++;
      if (message.method === "call") {
        const { name, args } = message;
        assert.ok(typeof name === "string" && isDynamicRecord(args));
        if (name === "start_session") started++;
        else if (name === "end_session") ended++;
        else if (name === "list_windows") {
          events.emit("windows");
          const front = {
            ...target,
            app_name: systemDialog ? "SecurityAgent" : target.app_name,
            ...(otherAppInFront && switched ? { pid: 4900, app_name: "Other app" } : {}),
            ...(passwordInFront ? { pid: 4800, app_name: "1Password" } : {}),
            title,
            window_id: switched ? 66 : 42,
            bounds: { ...target.bounds, x: moved ? -1440 : target.bounds.x },
          };
          state = {
            windows: [
              { ...front, pid: process.pid, window_id: 100, z_index: 46 },
              { ...front, pid: 4000, window_id: 101, z_index: 40, app_name: "cua-driver" },
              {
                ...front,
                pid: 4500,
                window_id: 102,
                z_index: otherDisplayInFront ? 50 : 1,
                bounds: { ...front.bounds, x: 12 },
              },
              { ...front, pid: 4400, window_id: 60, z_index: 20, is_on_screen: false },
              ...(consentInFront
                ? [
                    {
                      ...front,
                      pid: 4700,
                      window_id: 104,
                      z_index: 60,
                      title: "",
                      app_name: "UserNotificationCenter",
                      bounds: consent,
                    },
                  ]
                : []),
              ...(popoverInFront ? [{ ...front, window_id: 77, z_index: 12, title: "", bounds: popover }] : []),
              front,
              ...(behind && switched
                ? [{ ...front, pid: target.pid, app_name: target.app_name, window_id: 42, z_index: 4 }]
                : []),
              ...(besideFront
                ? [{ ...front, pid: 4600, window_id: 103, z_index: 5, app_name: "Browser", bounds: display }]
                : []),
              ...(tiled
                ? [
                    {
                      ...front,
                      pid: 4600,
                      window_id: 104,
                      z_index: tiled === "front" ? 11 : 5,
                      app_name: "Browser",
                      bounds: tile,
                    },
                  ]
                : []),
            ],
          };
        } else if (name === "get_window_state" && args.tree_format === "elements") {
          assert.equal(args.include_screenshot, false);
          if (message.session_id === "openbot-agent-cursor") cursorLookups++;
          else version++;
          state = elements();
          if (nextControls) {
            controls = nextControls;
            nextControls = undefined;
          }
        } else if (name === "get_window_state") {
          widthReads++;
          if (changeDuringRead) switched = true;
          if (renameDuringRead) title = "Other tab";
          const shot = { window_id: args.window_id, screenshot_width: 1200 };
          state = received.some((call) => call.name === "click") ? { observation: { state: shot } } : shot;
        } else {
          if (dragRejected && name === "drag") {
            assert.equal(args.delivery_mode, "background");
            dragRejected = false;
            socket.write(
              `${JSON.stringify({ ok: false, error: "Background drag is unavailable for this Electron window on macOS." })}\n`,
            );
            continue;
          }
          if (inputRefused) {
            inputRefused = false;
            socket.write(`${JSON.stringify({ ok: false, error: "The element is stale." })}\n`);
            continue;
          }
          if (permissionRequest) {
            permissionRequest = false;
            socket.write(
              `${JSON.stringify({
                ok: false,
                error: "That window is a system security or consent prompt (SecurityAgent), so nothing was sent.",
              })}\n`,
            );
            continue;
          }
          if (name === "launch_app") state = { pid: target.pid, name: target.app_name };
          received.push({ name, args });
          if (raises && name === "bring_to_front") switched = false;
          if (tiled && name === "bring_to_front") tiled = args.window_id === 104 ? "front" : "beside";
          events.emit("action");
        }
      }
      socket.write(`${JSON.stringify({ ok: true, result: { structuredContent: state } })}\n`);
    }
  });
});
const tap = new CuaDriverActionTap();
const reads = new CuaDriverDaemonClient(() => address("daemon"));
const driver = new RemoteComputerUse({
  listAddress: () => tap.address,
  addressFor: (id) => tap.addressFor(id),
  turnStarted: (id, thread) => tap.turnStarted(id, thread),
  turnEnded: (id, thread) => tap.turnEnded(id, thread),
  stopAgent: (id) => tap.stopAgent(id),
  releaseAgent: (id) => {
    tap.releaseAgent(id);
    releaseCount++;
    events.emit("released");
  },
  encodeImage: () => null,
});
let sharing = false;
const openedPages: string[] = [];
let defaultBrowser = "Firefox.app";
const links = new ExternalLinkOpener({
  preference: createExternalLinkPreferenceStore(join(work, "links.json")),
  platform: "darwin",
  defaultBrowserName: () => defaultBrowser,
  openDefault: async (url) => {
    openedPages.push(url);
  },
  onFallback: () => assert.fail("Unexpected browser fallback"),
});
const desktop = new ScreenAssistantDesktop({
  menus: noMenus,
  nativeButtons: () => true,
  frontmostApp: (pid) => activePid === pid,
  wheelReversed: () => Effect.succeed(false),
  installedApps: () => Effect.succeed(["Notes", "Visual Studio Code", "1Password"]),
  driver,
  windows: () => reads.listWindows(),
  target: { agentId: "ada", serverId: "joined" },
  display,
  agentName: "Ada",
  serverName: "Fixture",
  permitted: () => sharing,
  openPage: (url: string) => links.open(url),
  toDesktop: (rect) => rect,
  coveringWindows: () => new Set(),
});
const option = (provider: "codex" | "claude", id: string): AgentModelOption => ({
  provider,
  id,
  name: id,
  description: "",
  defaultReasoningEffort: "high",
  supportedReasoningEfforts: ["low", "high"],
});
const models = [
  option("claude", "claude-haiku-4-5"),
  option("codex", "gpt-5.6-terra"),
  option("codex", "gpt-6.1-terra"),
  option("claude", "claude-haiku-5-5"),
];
const codexAgent = { provider: "codex", model: "gpt-6.1-terra" } as const;
const claudeAgent = { provider: "claude", model: "claude-haiku-5-5" } as const;
const holdNarration = Promise.withResolvers<void>();
const plans: DynamicRecord[] = [];
const unplanned: string[] = [];
const requests: string[] = [];
let view: ScreenAssistantView | undefined;
const states: ScreenAssistantView[] = [];
const strips: number[][] = [];
const rawFrames: Uint8Array[] = [];
let screenshots = 0;
let fixedFrame: number | undefined;
let lowerFrame: number | undefined;
const frameByte = () => ((fixedFrame ?? screenshots) % 255) + 1;
let interrupted = 0;
let modelTeardown = Promise.resolve();
let disposed = false;
let lateFrame = false;
const drawings: ReturnType<typeof observeInk>[] = [];

let cursor = { x: -1280, y: 768 };
let cursorReads = 0;
const previews: ({ x: number; y: number } | null)[] = [];
const assistant = new ScreenAssistant({
  desktop,
  linkBrowser: () => links.browserName(),
  surface: {
    display,
    panel: () => ({ x: -950, y: 0, width: 300, height: 110 }),
    cursor: () => {
      cursorReads++;
      return cursor;
    },
  },
  translate: translateFor("en"),
  sharing: () => sharing,
  capture: () =>
    Effect.sync(() => {
      screenshots++;
      if (lateFrame) sharing = false;
      const bgra = new Uint8Array(12 * 9 * 4).fill(frameByte());
      if (lowerFrame !== undefined) bgra.fill(lowerFrame, 12 * 7 * 4);
      rawFrames.push(bgra);
      events.emit("capture");
      return { width: 12, height: 9, bgra };
    }),
  encode: (image, history) => {
    const frame = history.appendTo(image);
    assert.equal(frame.bgra[0], frameByte());
    if (frame.height > image.height) {
      const first = frame.bgra[image.width * image.height * 4];
      assert.ok(first && first <= screenshots);
      strips.push(history.ages());
      frame.bgra.fill(0);
    }
    return { size, jpeg: `fixture-${screenshots}` };
  },
  step: (prompt, image, drawing) =>
    Effect.suspend(() => {
      if (drawing) {
        const show = observeInk(drawing);
        drawings.push((prefix, redact) => show(screenInkSnapshot(prefix, redact), redact));
      }
      requests.push(prompt);
      const plan = plans.shift();
      if (!plan) unplanned.push(prompt.split("\n").at(-1) ?? prompt);
      assert.ok(plan, "No decision for this step");
      assert.equal(image, sharing && !plan.withoutPicture ? `fixture-${screenshots}` : undefined);
      events.emit("request");
      if (plan.hold)
        return Effect.never.pipe(
          Effect.ensuring(
            Effect.sync(() => {
              interrupted++;
            }).pipe(Effect.andThen(Effect.promise(() => modelTeardown))),
          ),
        );
      if (plan.silent) return Effect.fail(new Error(sourceText("error.computerUse.noAnswer")));
      const agent = requests.length % 2 ? codexAgent : claudeAgent;
      const model = screenAssistantModel(agent, models);
      assert.ok(model);
      assert.equal(model.defaultReasoningEffort, "low");
      const { waitForSpeech, waitForFrames, withoutPicture: _, raw, gate, broken, ...decision } = plan;
      const answer = { model: model.id, text: typeof raw === "string" ? raw : JSON.stringify(decision) };
      if (gate instanceof Promise)
        return Effect.promise(() => gate).pipe(
          Effect.andThen(broken ? Effect.fail(new Error("The answer stopped.")) : Effect.succeed(answer)),
        );
      if (waitForSpeech) return Effect.promise(() => holdNarration.promise).pipe(Effect.as(answer));
      if (waitForFrames) {
        const frames = screenshots;
        return Effect.promise(() => until("capture", () => screenshots >= frames + 4)).pipe(Effect.as(answer));
      }
      return Effect.succeed(answer);
    }),
  preview: (spot) => {
    previews.push(spot);
    events.emit("preview");
  },
  publish: (next) => {
    view = next;
    states.push(next);
    events.emit("view");
  },
  dispose: () => {
    disposed = true;
  },
});
function latest() {
  if (!view) throw new Error("Missing assistant state.");
  return view;
}
const until = (event: string, ready: () => boolean) => untilEvent(events, event, ready, 8000);
const idle = () => until("view", () => Boolean(view && !view.busy));
const say = (text: string, voice = false) =>
  assistant.command({ kind: "say", text, ...(voice ? { voice: true as const } : {}) });
async function turn(text: string, ...replies: DynamicRecord[]) {
  plans.push(...replies);
  say(text);
  await idle();
  assert.equal(plans.length, 0);
  assert.deepEqual(unplanned, [], text);
  return latest();
}
async function rejectedTurn(text: string, plan: DynamicRecord) {
  plans.push(...Array.from({ length: 12 }, () => plan));
  say(text);
  await idle();
  assert.ok(plans.length > 0 && plans.length < 12, text);
  plans.length = 0;
  assert.deepEqual(unplanned, [], text);
  return latest();
}
const actions = (summary: string, ...list: DynamicRecord[]) => ({ mode: "done", summary, actions: list });
const lookAgain = { mode: "ask", reply: "The screen changed. What should I do next?" };
const lookedAgain = () =>
  assert.match(
    requests.at(-1) ?? "",
    /front window changed before Glide finished|content of the window changed before that/u,
  );
const send = actions("Send the draft to Alex.", { kind: "click", x: 600, y: 340 });
async function hold(text: string, plan: DynamicRecord) {
  const count = requests.length;
  const gate = Promise.withResolvers<void>();
  plans.push({ ...plan, gate: gate.promise });
  say(text);
  await until("request", () => requests.length === count + 1);
  return gate.resolve;
}
const report: { passed: boolean; checks: string[]; everyday: { command: string; ms: number }[] } = {
  passed: false,
  checks: [],
  everyday: [],
};
const checked = (check: string) => {
  report.checks.push(check);
};
const run = Effect.runPromise;

async function checkEverydayCommands() {
  const app = target.app_name;
  const command = process.platform === "darwin" ? "cmd" : "ctrl";
  const sentBy = async (text: string) => {
    const at = received.length;
    const asked = requests.length;
    const started = performance.now();
    assert.equal((await turn(text)).error, null, text);
    report.everyday.push({ command: text, ms: Math.round(performance.now() - started) });
    assert.equal(requests.length, asked, text);
    return received.slice(at).map(({ name, args }) => {
      if (name === "press_key") return [...(isValueArray(args.modifiers) ? args.modifiers : []), args.key].join("+");
      if (name === "scroll") return `${args.direction} ${args.amount}`;
      if (name === "click") return `click ${String(args.element_token).split(":")[1]}`;
      return name === "launch_app" ? `launch ${args.name}` : name;
    });
  };
  const forwarded = async (text: string) => {
    const at = received.length;
    await turn(text, { mode: "ask", reply: "What exactly?" });
    assert.equal(received.length, at, text);
    const asked = requests.length;
    say("Uh uh. Never mind.", true);
    await idle();
    assert.equal(latest().reply, null);
    assert.equal(requests.length, asked, text);
  };
  const redo = process.platform === "win32" ? "ctrl+y" : process.platform === "darwin" ? "cmd+shift+z" : "ctrl+shift+z";
  controls = [];
  target.app_name = "Google Chrome";
  for (const [text, ...expected] of [
    ["Okay, could you scroll down a bit please?", "down 1"],
    ["Scroll.", "down 3"],
    ["Again.", "down 3"],
    ["A bit more.", "down 3"],
    ["Scroll down a lot.", "down 9"],
    ["Undo that.", `${command}+z`],
    ["Undo twice.", `${command}+z`, `${command}+z`],
    ["Redo.", redo],
    ["Select all and then copy.", `${command}+a`, `${command}+c`],
    ["Go to the next tab three times.", "ctrl+tab", "ctrl+tab", "ctrl+tab"],
    ["Zoom in, then scroll down.", `${command}+=`, "down 3"],
    ["Refresh the page.", `${command}+r`],
    ["Open a new tab.", `${command}+t`],
    ["Scroll to the bottom.", "end"],
    ["Go to the top of the page.", "home"],
    ["Press Escape.", "escape"],
  ] as const)
    assert.deepEqual(await sentBy(text), expected, text);
  checked("Everyday commands with natural words, counts, two parts and a repeat run without a model decision.");

  controls = [{ name: "Back" }, { name: "Forward", offset: 200 }];
  assert.deepEqual(await sentBy("Go back."), ["click 1"]);
  assert.deepEqual(await sentBy("Go forward."), ["click 2"]);
  controls = [{ name: "Back", disabled: true }];
  await forwarded("Go back.");
  controls = [{ name: "Back" }, { name: "Back", offset: 200 }];
  await forwarded("Go back.");
  controls = [];
  const [back, forward] = process.platform === "darwin" ? ["cmd+[", "cmd+]"] : ["alt+left", "alt+right"];
  assert.deepEqual(await sentBy("Go back."), [back]);
  assert.deepEqual(await sentBy("Go forward."), [forward]);
  events.once("action", () => {
    popoverInFront = true;
  });
  assert.deepEqual(await sentBy("Reset zoom, then scroll down."), [`${command}+0`, "down 3"]);
  assert.equal(received.at(-1)?.args.window_id, target.window_id);
  assert.deepEqual(await sentBy("Zoom in."), [`${command}+=`]);
  popoverInFront = false;
  checked(
    "Back and Forward use the browser shortcut without a named button, and a zoom bubble does not stop a command.",
  );
  controls = [{ name: "Undo" }, { name: "Redo", offset: 200 }];
  assert.deepEqual(await sentBy("Undo that."), ["click 1"]);
  assert.deepEqual(await sentBy("Undo, then redo."), ["click 1", "click 2"]);
  controls = [];
  fixedFrame = 70;
  const editAt = received.length;
  const undone = await turn("Zoom in, then undo that.", { mode: "done", reply: "Nothing to undo." });
  assert.equal(undone.error, null);
  assert.equal(received.length, editAt + 2);
  assert.match(requests.at(-1) ?? "", /done: 1 of 2\. The keyboard shortcut for undo was sent next/u);
  fixedFrame = undefined;
  checked(
    "Undo in a web app uses its button. A shortcut that changes nothing goes to the model with the finished parts.",
  );
  target.app_name = app;
  for (const text of [
    "Refresh the page.",
    "Open a new tab.",
    "Scroll to the bottom.",
    "Go back.",
    "Close the tab.",
    "Paste.",
    "Zoom in and make it red.",
    "Again.",
    "Scroll down until you see the price.",
    "Undo ninety times.",
  ])
    await forwarded(text);
  checked(
    "A browser command outside a browser, an unclear Back button, an incomplete sequence and a risky command go to the model.",
  );

  besideFront = true;
  assert.deepEqual(await sentBy("Switch to the browser."), ["bring_to_front"]);
  assert.equal(received.at(-1)?.args.pid, 4600);
  besideFront = false;
  assert.deepEqual(await sentBy("Open my Notes app."), ["launch Notes", "bring_to_front"]);
  assert.deepEqual(await sentBy("Scroll down, then open VS Code."), [
    "down 3",
    "launch Visual Studio Code",
    "bring_to_front",
  ]);
  for (const text of ["Switch to Notes.", "Open 1Password.", "Open OpenBot.", "Open Excalidraw.", "Again."])
    await forwarded(text);
  controls = [{ name: "Notes" }];
  await forwarded("Open Notes.");
  controls = [];
  checked("An installed or open app opens without a model decision. Password apps, unknown names and buttons do not.");

  const retitledAt = received.length;
  const release = await hold("Check the page.", { mode: "done", reply: "Ready." });
  say("Next tab.");
  say("Next tab.");
  title = "Draft";
  const rename = () => {
    title = "Second tab";
  };
  events.once("action", rename);
  release();
  await idle();
  title = "Draft";
  assert.equal(latest().error, null);
  assert.equal(received.length, retitledAt + 2);
  checked("Queued tab commands continue after the first one changes the window title.");

  controls = [{ name: "Search" }];
  inputRefused = true;
  const staleAt = received.length;
  assert.deepEqual(await sentBy("Click the Search button."), ["click 1"]);
  assert.equal(inputRefused, false);
  assert.equal(received.length, staleAt + 1);
  controls = [];
  inputRefused = true;
  const refusedAt = received.length;
  assert.equal((await turn("Undo.", { mode: "done", reply: "Nothing to undo." })).error, null);
  assert.match(requests.at(-1) ?? "", /computer did not accept the last step/u);
  assert.equal(received.length, refusedAt);
  checked("A stale button is read again and pressed one time. A refused command continues with the model.");

  const press = (mode: string) => ({ mode, summary: "Press a.", actions: [{ kind: "key", name: "a" }], nextMs: 20 });
  fixedFrame = 90;
  const stillAt = received.length;
  const stuck = await turn("Turn the page.", press("continue"), press("continue"), press("continue"), {
    mode: "ask",
    reply: "The page does not turn. What next?",
  });
  assert.equal(stuck.reply?.text, "The page does not turn. What next?");
  assert.equal(received.length, stillAt + 3);
  assert.match(requests.at(-2) ?? "", /probably had no effect/u);
  assert.match(requests.at(-1) ?? "", /did not change the window/u);
  assert.match(requests.at(-1) ?? "", /"control":false/u);
  const turnAt = requests.length;
  events.once("action", () => {
    fixedFrame = 91;
  });
  await turn("Turn the page again now.", press("continue"), { mode: "done", reply: "Page two." });
  assert.doesNotMatch(requests[turnAt + 1] ?? "", /probably had no effect/u);
  fixedFrame = undefined;
  checked("The model learns when an input changed nothing. After three such inputs, Glide asks the user.");
}

async function checkInkPreview() {
  const sketchRequest = "On the overlay draw two boxes.";
  const box = ["initial", "box", 80, 200, 320, 280, "Draft"];
  const secondBox = ["side", "box", 420, 200, 620, 280, "Review"];
  const drawing = { mode: "done", marks: [box, secondBox] };
  const partial = `{"mode":"done","marks":[${JSON.stringify(box)},["side"`;
  const keep = (text: string) => text;
  const finish = await hold(sketchRequest, drawing);
  const draw = drawings.at(-1);
  assert.ok(draw);
  draw(partial, keep);
  assert.equal(latest().busy, true);
  assert.deepEqual(
    latest().marks.map((mark) => mark.text),
    ["Draft"],
  );
  draw(JSON.stringify(drawing), keep);
  assert.deepEqual(
    latest().marks.map((mark) => mark.text),
    ["Draft", "Review"],
  );
  const completed = latest().marks;
  finish();
  await idle();
  assert.deepEqual(latest().marks, completed);
  draw(partial, keep);
  assert.deepEqual(latest().marks, completed);
  const alternate = partial.replace("Draft", "Changed");
  const invalid = await hold(sketchRequest, { raw: "invalid" });
  drawings.at(-1)?.(alternate, keep);
  assert.equal(latest().marks[0]?.text, "Changed");
  plans.push({ raw: "invalid" });
  invalid();
  await idle();
  assert.ok(latest().error);
  assert.deepEqual(latest().marks, completed);
  const stopped = await hold(sketchRequest, drawing);
  assert.ok(!requests.at(-1)?.includes("Changed"));
  const late = drawings.at(-1);
  late?.(alternate, keep);
  assert.equal(latest().marks[0]?.text, "Changed");
  await run(assistant.stop());
  stopped();
  late?.(alternate, keep);
  assert.deepEqual(latest().marks, completed);
  const clearDrawing = await hold(sketchRequest, drawing);
  const clearDraw = drawings.at(-1);
  clearDraw?.(partial.replace("Draft", "Dr\\u0061ft"), (text) => text.replace("Draft", "masked"));
  assert.deepEqual(latest().marks, completed);
  clearDraw?.(alternate, keep);
  assert.equal(latest().marks[0]?.text, "Changed");
  assistant.command({ kind: "clear" });
  clearDraw?.(partial, keep);
  clearDrawing();
  await idle();
  assert.deepEqual(latest().marks, []);
  assert.equal(received.length, 0);
  assert.equal(screenshots, 0);
  checked(
    "Only complete validated marks appear early. Failure or Stop restores the old drawing. Clear blocks later marks.",
  );
}

async function checkTiledWindow() {
  const inTile = () => received.at(-1)?.args.window_id === 104;
  const frameBefore = fixedFrame;
  fixedFrame = 90;
  tiled = "beside";
  let start = received.length;
  let asked = requests.length;
  const clicked = await turn("Click the board.", actions("Click the board", { kind: "click", x: 20, y: 600 }));
  assert.equal(clicked.error, null);
  assert.deepEqual(
    received.slice(start).map((call) => [call.name, call.args.window_id]),
    [
      ["bring_to_front", 104],
      ["click", 104],
    ],
  );
  assert.equal(requests.length, asked + 1);

  tiled = "beside";
  start = received.length;
  asked = requests.length;
  const change = () => {
    if (received.at(-1)?.name === "drag" && fixedFrame === 90) fixedFrame = 91;
  };
  events.on("action", change);
  const drawn = await turn("Draw a line on the board.", {
    mode: "done",
    summary: "Draw a line.",
    edits: { tools: { line: "p" }, items: [{ kind: "line", x: 12, y: 300, x2: 42, y2: 340 }] },
  });
  events.off("action", change);
  assert.equal(drawn.error, null);
  assert.equal(received[start]?.name, "bring_to_front");
  assert.equal(received.slice(start).filter(({ name }) => name === "drag").length, 1);
  assert.ok(received.slice(start).every((call) => call.args.window_id === 104));
  assert.equal(requests.length, asked + 1);
  checked("A step in a fully visible window beside the front window uses the first plan. Glide does not ask again.");

  for (const [first, reason] of [
    [{ kind: "click", x: 20, y: 600 }, "changed"],
    [{ kind: "key", name: "a" }, "key"],
  ] as const) {
    tiled = "beside";
    start = received.length;
    asked = requests.length;
    if (reason === "changed")
      events.once("action", () => {
        fixedFrame = (fixedFrame ?? 0) + 1;
      });
    const list = reason === "key" ? [first, { kind: "click", x: 20, y: 600 }] : [first];
    const again = await turn("Select the pen on the board.", actions("Select the pen", ...list), {
      mode: "done",
      reply: "The board is in front.",
    });
    assert.equal(again.error, null);
    assert.deepEqual(
      received.slice(start).map(({ name }) => name),
      ["bring_to_front"],
    );
    assert.ok(inTile());
    assert.equal(requests.length, asked + 2);
    assert.match(requests.at(-1) ?? "", /Browser, which was not in front/u);
  }
  checked(
    "If that window looks different in front, or the first input is a key, Glide sends no input and plans again.",
  );
  tiled = null;
  fixedFrame = frameBefore;
}

async function checkEarlyDrawing() {
  const request = "Draw three sides on the chart.";
  const sides = [
    { kind: "line", x: 300, y: 320, x2: 400, y2: 320 },
    { kind: "line", x: 400, y: 320, x2: 400, y2: 420 },
    { kind: "line", x: 400, y: 420, x2: 300, y2: 420 },
  ];
  const drawing = (items: DynamicRecord[], summary = "Draw the sides.") => ({
    mode: "done",
    summary,
    edits: { tools: { line: "p", text: "t" }, items },
  });
  const keep = (text: string) => text;
  const stream = (items: DynamicRecord[], summary?: string) =>
    drawings.at(-1)?.(`${JSON.stringify(drawing(items, summary)).slice(0, -3)},{"kind":"line"`, keep);
  const drags = (from: number) => received.slice(from).filter(({ name }) => name === "drag").length;
  const drawn = (from: number, count: number) =>
    until("action", () => drags(from) === count && received.at(-1)?.args.key === "escape");
  const change = () =>
    events.once("action", () => {
      fixedFrame = (fixedFrame ?? 0) + 1;
    });
  fixedFrame = 120;
  controls = [];
  const wholeStart = received.length;
  change();
  assert.equal((await turn(request, drawing(sides))).error, null);
  const whole = received.slice(wholeStart);
  assert.equal(drags(wholeStart), 3);

  const start = received.length;
  const steps = requests.length;
  change();
  const finish = await hold(request, drawing(sides));
  drawings.at(-1)?.(
    `{"mode":"done","summary":"Draw the sides.","edits":{"tools":{"line":"p"},"items":[{"kind":"li`,
    keep,
  );
  stream(sides.slice(0, 1));
  await drawn(start, 1);
  assert.equal(latest().busy, true);
  stream(sides.slice(0, 2));
  await drawn(start, 2);
  finish();
  await idle();
  assert.equal(latest().error, null);
  assert.deepEqual(received.slice(start), whole);
  assert.equal(requests.length, steps + 1);
  checked("A drawing starts while the model still writes the plan. The inputs are the same as for the complete plan.");

  const again = { mode: "ask", reply: "One side is there. Should I draw the others?" };
  const changedStart = received.length;
  change();
  const changed = await hold(request, drawing([sides[2] ?? {}, sides[1] ?? {}]));
  stream(sides.slice(0, 1));
  await drawn(changedStart, 1);
  plans.push(again);
  changed();
  await idle();
  assert.equal(latest().error, null);
  assert.equal(latest().reply?.text, again.reply);
  assert.equal(drags(changedStart), 1);
  assert.match(requests.at(-1) ?? "", /Draw the sides\./u);
  for (const last of [{ broken: true }, { raw: "invalid" }]) {
    const from = received.length;
    change();
    const ended = await hold(request, { ...drawing(sides), ...last });
    stream(sides.slice(0, 1));
    await drawn(from, 1);
    plans.push(again);
    ended();
    await idle();
    assert.equal(latest().error, null, JSON.stringify(last));
    assert.equal(latest().reply?.text, again.reply);
    assert.equal(drags(from), 1);
  }
  checked("If the answer changes, breaks or is invalid after the first line, Glide looks again and repeats no line.");

  const stopStart = received.length;
  change();
  const stopped = await hold(request, drawing(sides));
  stream(sides.slice(0, 1));
  await drawn(stopStart, 1);
  const late = drawings.at(-1);
  await run(assistant.stop());
  late?.(JSON.stringify(drawing(sides)), keep);
  stopped();
  await idle();
  const undoAt = received.length;
  const undoRequests = requests.length;
  events.once("action", () => {
    fixedFrame = (fixedFrame ?? 0) + 1;
    events.once("action", () => {
      fixedFrame = (fixedFrame ?? 0) - 2;
    });
  });
  assert.equal((await turn("Undo that.")).error, null);
  assert.equal(received.slice(undoAt).filter(({ args }) => args.key === "z").length, 2);
  assert.equal(requests.length, undoRequests);
  checked("Undo after Stop removes the part that Glide drew before Stop, without a model decision.");
  const cleared = received.length;
  change();
  assert.equal((await turn(request, drawing(sides))).error, null);
  assert.equal(drags(stopStart), 4);
  assert.equal(drags(cleared), 3);
  checked("Stop ends an early drawing. Later parts of that answer send no input.");

  const noInput = async (text: string, items: DynamicRecord[], summary: string, ...replies: DynamicRecord[]) => {
    const from = received.length;
    const release = await hold(text, drawing(items, summary));
    stream(items.slice(0, 1), summary);
    await new Promise((resolve) => setImmediate(resolve));
    plans.push(...replies);
    return { from, release };
  };
  const consequential = await noInput("Connect the two labels.", sides, "Send the document.");
  plans.push(...Array.from({ length: 6 }, () => drawing(sides, "Send the document.")));
  consequential.release();
  await idle();
  plans.length = 0;
  assert.ok(latest().error);
  assert.equal(received.length, consequential.from);
  const flowStart = received.length;
  change();
  const flow = await turn(
    "Draw a flow on the chart: checkout, payment, send the order.",
    drawing(
      [sides[0] ?? {}, { kind: "label", x: 350, y: 370, text: "Payment" }],
      "Draw the checkout and payment flow.",
    ),
  );
  assert.equal(flow.error, null);
  assert.equal(flow.confirmation, null);
  assert.equal(drags(flowStart), 1);
  checked("A drawing can have words such as payment. A plan that sends a document still sends no early input.");

  const buttonStart = received.length;
  controls = [{ name: "Search" }];
  const onButton = { ...sides[0], x: 570 };
  const underButton = await hold(request, drawing([onButton]));
  stream([onButton]);
  plans.push(drawing([onButton]), drawing([onButton]), { mode: "ask", reply: "Where can I draw it?" });
  underButton();
  await idle();
  assert.equal(drags(buttonStart), 0);
  assert.equal(latest().reply?.text, "Where can I draw it?");
  const restStart = received.length;
  change();
  const rest = await hold(request, drawing([sides[0] ?? {}, onButton]));
  stream(sides.slice(0, 1));
  await drawn(restStart, 1);
  plans.push(again);
  rest();
  await idle();
  controls = [];
  assert.equal(latest().error, null);
  assert.equal(drags(restStart), 1);
  assert.match(requests.at(-1) ?? "", /Not drawn yet[^\n]*\[\[570,320,400,320\]\]/u);
  checked("An early drawing does not touch a button. If a later line is on a button, the model gets that line again.");

  const coverStart = received.length;
  const cover = () => {
    if (received.at(-1)?.name !== "drag") return;
    events.off("action", cover);
    fixedFrame = (fixedFrame ?? 0) + 1;
    switched = true;
  };
  events.on("action", cover);
  const lost = await hold(request, drawing(sides));
  stream(sides.slice(0, 2));
  await until("action", () => switched);
  plans.push(again);
  lost();
  await idle();
  switched = false;
  assert.equal(latest().error, null);
  assert.equal(drags(coverStart), 1);
  assert.match(requests.at(-1) ?? "", /Not drawn yet[^\n]*\[\[400,320,400,420\],\[400,420,300,420\]\]/u);
  checked("If another window stays over an early drawing, the model gets the missing lines.");

  const movedStart = received.length;
  const moving = await hold(request, drawing(sides));
  fixedFrame = (fixedFrame ?? 0) + 1;
  stream(sides.slice(0, 1));
  plans.push(lookAgain);
  moving();
  await idle();
  assert.equal(latest().error, null);
  assert.equal(received.length, movedStart);
  const revokedStart = received.length;
  change();
  const revoked = await hold(request, drawing(sides));
  stream(sides.slice(0, 1));
  await drawn(revokedStart, 1);
  sharing = false;
  revoked();
  await idle();
  sharing = true;
  assert.equal(drags(revokedStart), 1);
  checked("A changed picture stops an early drawing before input. When sharing ends, no more input is sent.");
  fixedFrame = undefined;
}

async function observeDisplay() {
  const pixels: Uint8Array[] = [];
  const sent: string[] = [];
  const hold = Promise.withResolvers<void>();
  let block = false;
  let left = -1200;
  let observed: ScreenAssistantView | undefined;
  let value = 5;
  let permitted = false;
  let preparing = 0;
  let stoppedPreparations = 0;
  let answer: DynamicRecord = { mode: "done", reply: "A picture." };
  let duringAnswer: (() => Promise<void>) | undefined;
  const observer = new ScreenAssistant({
    desktop,
    observe: () => permitted,
    prepare: () =>
      Effect.callback<void>(() => {
        preparing++;
        events.emit("preparing");
        return Effect.sync(() => {
          stoppedPreparations++;
        });
      }),
    surface: { display, cursor: () => cursor, panel: () => ({ x: left, y: 0, width: 300, height: 100 }) },
    translate: translateFor("en"),
    sharing: () => sharing,
    capture: () =>
      Effect.suspend(() => {
        const bgra = new Uint8Array(12 * 9 * 4).fill(value);
        pixels.push(bgra);
        events.emit("observed");
        const image = { width: 12, height: 9, bgra };
        return block ? Effect.promise(() => hold.promise).pipe(Effect.as(image)) : Effect.succeed(image);
      }),
    encode: (image) => ({ size, jpeg: String(image.bgra[0]) }),
    step: (_, image) => {
      assert.ok(image);
      sent.push(image);
      const text = JSON.stringify(answer);
      const change = duringAnswer;
      duringAnswer = undefined;
      return Effect.promise(async () => {
        await change?.();
        return { model: "fixture", text };
      });
    },
    preview: () => {},
    publish: (next) => {
      observed = next;
      events.emit("observedView");
    },
    dispose: () => {},
  });
  const ask = async (text: string) => {
    observer.command({ kind: "say", text });
    await until("observedView", () => !!observed && !observed.busy);
    return observed;
  };
  const blank = (frame: Uint8Array | undefined) => frame?.every((byte) => byte === 0);
  try {
    sharing = false;
    observer.command({ kind: "prepare" });
    await until("preparing", () => preparing === 1);
    assert.equal(sent.length, 0);
    sharing = true;
    observer.command({ kind: "prepare" });
    assert.equal(preparing, 1);
    assert.equal(pixels.length, 0);
    permitted = true;
    assert.ok(desktop.available());
    observer.command({ kind: "prepare" });
    await until("observed", () => pixels.length >= 2);
    value = 7;
    await until("observed", () => pixels.length >= 3);
    assert.ok(blank(pixels[1]));
    assert.equal(sent.length, 0);
    assert.equal((await ask("What is visible?"))?.error, null);
    assert.deepEqual(sent, ["7"]);
    assert.equal(pixels.length, 3);
    assert.ok(blank(pixels[0]));
    assert.equal(pixels[2]?.[0], 7);
    checked(
      "Observation needs shared access and permission. It discards duplicate images and sends only the latest change on request.",
    );
    value = 8;
    left += 42;
    await ask("What is there now?");
    assert.ok(blank(pixels[2]));
    assert.deepEqual(sent, ["7", "8"]);
    value = 9;
    await until("observed", () => pixels.at(-1)?.[0] === 9);
    await ask("Zoom in.");
    assert.ok(pixels.every(blank));
    value = 10;
    await ask("What is the current view?");
    assert.deepEqual(sent, ["7", "8", "10"]);
    value = 11;
    await until("observed", () => pixels.at(-1)?.[0] === 11);
    switched = true;
    value = 12;
    await ask("What is in front?");
    assert.deepEqual(sent, ["7", "8", "10", "12"]);
    switched = false;
    checked("Moving the panel, sending input and switching windows each force a fresh picture.");
    const observeChange = (change: () => void) => async () => {
      change();
      value++;
      await until("observed", () => pixels.at(-1)?.[0] === value);
      value++;
      await until("observed", () => pixels.at(-1)?.[0] === value);
    };
    value = 20;
    duringAnswer = observeChange(() => {
      title = "Draft (1)";
    });
    const retitled = await ask("What app is this?");
    assert.deepEqual([retitled?.error, retitled?.reply?.text], [null, "A picture."]);
    assert.equal(sent.length, 5);
    title = "Draft";
    answer = { mode: "ask", reply: "Which square?" };
    duringAnswer = observeChange(() => {
      switched = true;
    });
    const question = await ask("Your turn.");
    assert.deepEqual([question?.error, question?.reply?.text], [null, "Which square?"]);
    assert.equal(sent.length, 6);
    switched = false;
    answer = { mode: "done", reply: "A picture." };
    duringAnswer = observeChange(() => {
      switched = true;
    });
    const looked = await ask("What is here?");
    assert.deepEqual([looked?.error, looked?.reply?.text], [null, "A picture."]);
    assert.equal(sent.length, 8);
    switched = false;
    sent.length = 4;
    checked(
      "A new window title keeps the reply. Another window in front keeps a question, but an answer gets a new look.",
    );
    block = true;
    value = 13;
    await until("observed", () => pixels.at(-1)?.[0] === 13);
    sharing = false;
    const stopped = run(observer.stop());
    hold.resolve();
    await stopped;
    assert.equal(stoppedPreparations, 1);
    assert.ok(pixels.every(blank));
    assert.deepEqual(sent, ["7", "8", "10", "12"]);
    sharing = true;
    block = false;
    value = 14;
    observer.command({ kind: "prepare" });
    await until("observed", () => pixels.at(-1)?.[0] === 14);
    await run(observer.stop());
    assert.equal(stoppedPreparations, 2);
    checked("Preparation sends no picture, never blocks a request, and stops and restarts with Glide.");
    assert.ok(pixels.every(blank));
    checked("Stop erases the retained image. Revocation discards a late capture. Access can start again.");
  } finally {
    hold.resolve();
    await run(observer.stop());
    observer.close();
    switched = false;
    sharing = true;
  }
}

try {
  daemon.listen(address("daemon"));
  await once(daemon, "listening");
  await run(tap.listen({ upstream: address("daemon"), tap: address("tap"), agentAddress: () => address("assistant") }));
  say("Hey there, can you hear me?", true);
  assert.equal(latest().reply?.text, en["agent.screenAsk.live.heard"]);
  say("Uh, cool. Can you actually write that in red?", true);
  assert.equal(latest().reply?.color, "#ff423d");
  assert.equal(latest().reply?.size, 18);
  say("Make the text a little bit bigger.", true);
  assert.equal(latest().reply?.size, 21);
  say("Make it a bit smaller.", true);
  assert.equal(latest().reply?.size, 18);
  assert.equal(latest().reply?.color, "#ff423d");
  say("Can you make it way bigger?", true);
  assert.equal(latest().reply?.size, 45);
  say("Make it much smaller.", true);
  assert.equal(latest().reply?.size, 18);
  say("Okay, nice. Um, get rid of that.", true);
  assert.equal(latest().reply, null);
  assert.equal(requests.length, 0);
  assert.equal(screenshots, 0);
  say("Show your cursor", true);
  assert.deepEqual(latest().marks, [{ kind: "pointer", id: "pointer", x: 500, y: 500 }]);
  say("Hide your cursor");
  assert.deepEqual(latest().marks, []);
  say("Point to the center of the screen");
  assistant.command({ kind: "clear" });
  assert.deepEqual(latest().marks, []);
  say("Show your pointer");
  await run(assistant.stop());
  assert.deepEqual(latest().marks, []);
  assert.equal(requests.length, 0);
  checked("Show, hide, clear and stop the pointer without reading the display or using the mouse");
  const hello = await turn("Can you hear me?", { mode: "done", reply: "Yes." });
  assert.equal(hello.model, "gpt-6.1-terra");
  assert.equal(hello.reply?.text, "Yes.");
  assert.equal(hello.reply?.size, 18);
  say("Write that in red.");
  say("Make it way bigger.");
  assert.equal(latest().reply?.color, "#ff423d");
  assert.ok((latest().reply?.size ?? 0) > 30);
  say("Get rid of that.");
  assert.equal(latest().reply, null);
  assert.equal(requests.length, 1);
  const privateAttempt = await turn("Open Sketch", actions("Open Sketch", { kind: "launch", app: "Sketch" }));
  assert.equal(privateAttempt.error, sourceText("error.computerUse.enable"));
  assert.equal(privateAttempt.model, "claude-haiku-5-5");
  assert.equal(screenshots, 0);
  assert.equal(received.length, 0);
  const blockedWatch = await turn("Watch the display.", { mode: "watch" });
  assert.ok(blockedWatch.error);
  assert.equal(screenshots, 0);
  checked("Local replies and edits, model priority, no screen or actions before consent");
  const originalDisplay = { ...display };
  for (const [width, height] of [
    [2560, 1080],
    [1080, 2560],
  ] as const) {
    Object.assign(display, { width, height });
    const sketch = await turn("Sketch a square on the overlay.", {
      mode: "done",
      marks: [
        {
          id: "outline",
          kind: "path",
          x: 400,
          y: 500,
          x2: 400,
          y2: 500,
          points: [
            [600, 500],
            [600, 700],
            [400, 700],
          ],
        },
      ],
    });
    const path = sketch.marks[0];
    const corner = path?.points?.[1];
    assert.ok(path && corner?.[0] && corner[1]);
    const sideX = (corner[0] - path.x) * width;
    const sideY = (corner[1] - path.y) * height;
    assert.ok(Math.abs(sideX / sideY - 1) < 0.02);
    await turn("Describe my sketch.", { mode: "done", clear: true });
    const sent = parseAnswerLine(requests.at(-1)?.split("\n").at(-1) ?? "");
    assert.ok(isDynamicRecord(sent));
    assert.deepEqual(sent.canvas, width > height ? { width: 2400, height: 1000 } : { width: 1000, height: 2400 });
    assert.equal(sent.window, undefined);
    assert.equal(sent.screen, false);
    assert.equal(screenshots, 0);
  }
  Object.assign(display, originalDisplay);
  checked(
    "A freehand sketch keeps its proportions on wide and tall displays. Only virtual canvas dimensions go to the model.",
  );
  const rows = await turn("Draw a diagram on the overlay.", {
    mode: "done",
    marks: [
      ["a", "box", 80, 200, 320, 280, "Draft"],
      ["b", "arrow", 320, 240, 560, 240],
      ["c", "check", 560, 220, 800, 260, { text: "Review", checked: true }],
      ["d", "path", 320, 300, 480, 340, { points: [[400, 310]], stroke: 3 }],
    ],
  });
  assert.equal(rows.error, null);
  assert.deepEqual(
    rows.marks.map(({ kind, x }) => [kind, x]),
    [
      ["box", 50],
      ["arrow", 200],
      ["check", 350],
      ["path", 200],
    ],
  );
  assert.equal(rows.marks[0]?.text, "Draft");
  assert.equal(rows.marks[2]?.checked, true);
  assert.deepEqual(rows.marks[3]?.points, [[250, 310]]);
  const revision = await turn("Change Draft to Ready and remove the arrow.", {
    mode: "done",
    marks: [["a", "box", 80, 200, 320, 280, "Ready"]],
    remove: ["b"],
  });
  assert.deepEqual(
    revision.marks.map((item) => item.id),
    ["a", "c", "d"],
  );
  assert.equal(revision.marks[0]?.text, "Ready");
  for (const invalid of [
    ["a", "box", 0, 0, 1601, 200],
    ["x", "line", 125, 125, 450],
    ["x", "line", 100, 100, 400, 200, { kind: "box" }],
    ["x", "check", 100, 100, 400, 200, { checked: "true" }],
    ["x", "label", 100, 100, 400, 200, { text: "Hi", actions: [] }],
    ["x", "label", 100, 100, 400, 200, "Hi", "extra"],
    ["x", "path", 100, 100, 400, 200, { points: [[-5, 800]] }],
  ]) {
    const invalidMark = await rejectedTurn("Update the diagram.", { mode: "done", marks: [invalid] });
    assert.ok(invalidMark.error);
    assert.deepEqual(invalidMark.marks, revision.marks);
  }
  say("Clear drawings.");
  assert.equal(screenshots, 0);
  checked("Short drawing rows keep labels, paths and existing marks. A bad row leaves the drawing unchanged.");
  await checkInkPreview();
  const beforeMarks = requests.length;
  const localDot = await turn("Mark here.");
  assert.equal(localDot.error, null);
  const dot = localDot.marks.at(-1);
  assert.ok(dot);
  assert.deepEqual(dot, { id: dot.id, kind: "point", x: 200, y: 750 });
  assert.equal(cursorReads, 1);
  const circled = await turn("Draw a red circle around it.");
  const ring = circled.marks.at(-1);
  assert.ok(ring);
  assert.deepEqual(ring, { id: ring.id, kind: "ring", color: "#ff423d", x: 200, y: 750 });
  const withArrow = await turn("Draw a blue arrow there.");
  const arrow = withArrow.marks.at(-1);
  assert.equal(arrow?.kind, "arrow");
  assert.equal(arrow?.color, "#63b8ff");
  assert.equal(arrow?.x2, 200);
  assert.equal(arrow?.y2, 750);
  const atTip = await turn("Point at that spot.");
  assert.deepEqual(atTip.marks.at(-1), { id: "pointer", kind: "pointer", x: 200, y: 750 });
  say("Undo the last mark.");
  assert.deepEqual(
    latest().marks.map((mark) => mark.kind),
    ["point", "ring", "pointer"],
  );
  say("Hide your pointer.");
  assert.deepEqual(latest().marks, [dot, ring]);
  say("Clear drawings.");
  assert.deepEqual(latest().marks, []);
  const percent = await turn("Point to 32.5%, 46% and circle it.");
  assert.deepEqual(
    percent.marks.map(({ kind, x, y }) => [kind, x, y]),
    [
      ["ring", 325, 460],
      ["pointer", 325, 460],
    ],
  );
  const logical = await turn("Put a green dot at (400, 512).");
  const spot = logical.marks.at(-1);
  assert.ok(spot);
  assert.deepEqual(spot, { id: spot.id, kind: "point", x: 250, y: 500, color: "#54de80" });
  const own = (await turn("Circle your pointer.")).marks.at(-1);
  assert.ok(own);
  assert.deepEqual(own, { id: own.id, kind: "ring", x: 325, y: 460 });
  assert.equal(cursorReads, 1);
  say("Clear marks.");
  for (const phrase of [
    "Circle it.",
    "Point to 1600, 40.",
    "Mark 20%, 150.",
    "Draw a dot at 50%, 2%.",
    "Point to -2, 150.",
  ]) {
    assert.equal((await turn(phrase)).error, sourceText("error.computerUse.markPosition"), phrase);
    assert.deepEqual(latest().marks, []);
  }
  cursor = { x: 16, y: 540 };
  assert.equal((await turn("Circle my cursor.")).error, sourceText("error.computerUse.markPosition"));
  cursor = { x: -1280, y: 768 };
  assert.equal((await turn("Show me where Export is.")).error, sourceText("error.computerUse.findTarget"));
  assert.equal(requests.length, beforeMarks);
  assert.equal(received.length, 0);
  assert.equal(screenshots, 0);
  checked(
    "Mark the cursor, a percentage or a display position. Reject points under the panel or outside this display without a capture.",
  );

  const releaseMarks = await hold("Which tool is selected?", { mode: "done", reply: "No screen access." });
  say("Mark here.", true);
  say("Circle it.", true);
  const readsAtSubmit = cursorReads;
  cursor = { x: -320, y: 512 };
  assert.equal(latest().queued, 2);
  releaseMarks();
  await idle();
  assert.equal(cursorReads, readsAtSubmit);
  assert.deepEqual(
    latest().marks.map(({ kind, x, y }) => [kind, x, y]),
    [
      ["point", 200, 750],
      ["ring", 200, 750],
    ],
  );
  await turn("What time is it?", { mode: "done", reply: "Noon." });
  assert.match(requests.at(-1) ?? "", /"marks":\[\]/u);
  assert.equal(received.length, 0);
  assert.equal(screenshots, 0);
  say("Clear drawings.");
  checked(
    "Queued speech uses the cursor at submission and the preceding mark at execution. The next prompt omits local positions without screen access.",
  );

  sharing = true;
  const launch = await turn(
    "Open Sketch and bring it forward.",
    { ...actions("Open Sketch", { kind: "launch", app: "Sketch Studio" }), mode: "continue", nextMs: 0 },
    actions("Focus Sketch", { kind: "focus", app: "Sketch" }),
  );
  assert.equal(launch.error, null);
  assert.deepEqual(
    received.map((v) => v.name),
    ["launch_app", "bring_to_front", "bring_to_front"],
  );
  assert.equal(screenshots, 2);
  assert.match(requests.at(-1) ?? "", /Input sent: Open Sketch/u);
  checked("Application launch and focus with a new image after a step");
  const beforeOpen = received.length;
  const page = await turn(
    "Open the sketch board.",
    {
      ...actions("Open the sketch board.", { kind: "open", url: "https://sketch.example/board" }),
      mode: "continue",
      nextMs: 0,
    },
    { mode: "done", reply: null },
  );
  assert.equal(page.error, null);
  assert.equal(received.length, beforeOpen);
  assert.deepEqual(openedPages, ["https://sketch.example/board"]);
  assert.match(requests.at(-1) ?? "", /Sent https:\/\/sketch\.example\/board to the configured browser/u);
  assert.match(requests.at(-1) ?? "", /Say it is open only if the latest picture shows its content/u);
  assert.match(requests.at(-1) ?? "", /Input sent: Open Sketch\. Check /u);
  const size = { width: 1000, height: 1000 };
  for (const url of [
    "http://sketch.example",
    "https://user:secret@sketch.example",
    "javascript:alert(1)",
    "file:///etc",
  ])
    assert.equal(assistantPlan(JSON.stringify(actions("Open", { kind: "open", url })), size), null, url);
  checked(
    "A website opens through the OpenBot link opener, not the driver, the next step learns that the page opened, and only an https address without sign-in details is accepted",
  );
  const siteQuestion = { mode: "ask", reply: "Do you mean Sketch Board?" };
  const refused = { mode: "done", reply: "I cannot open Sketch Board in Firefox." };
  const siteRequest = "Uh do you mind opening Sketch Bored in my Firefox?";
  const siteURL = "https://sketch.example/new";
  const openSite = { ...actions("Open Sketch Board.", { kind: "open", url: siteURL }), mode: "continue", nextMs: 0 };
  const firstSiteStep = requests.length;
  plans.push(siteQuestion);
  say(siteRequest, true);
  await idle();
  plans.push(refused, openSite, { mode: "done", reply: "The board is open." });
  say("Yes.", true);
  await idle();
  assert.equal(latest().error, null);
  assert.equal(plans.length, 0);
  assert.equal(requests.length, firstSiteStep + 4);
  assert.match(requests[firstSiteStep + 1] ?? "", /"linkBrowser":"Firefox"/u);
  const retryPrompt = requests[firstSiteStep + 2] ?? "";
  assert.match(retryPrompt, /"linkBrowser":"Firefox"/u);
  assert.match(retryPrompt, /"pendingRequest":"Uh do you mind opening Sketch Bored in my Firefox\?"/u);
  assert.match(retryPrompt, /Do you mean Sketch Board\?/u);
  assert.match(requests.at(-1) ?? "", /"control":false/u);
  assert.equal(latest().reply?.text, "The board is open.");
  assert.equal(received.length, beforeOpen);
  assert.deepEqual(openedPages, ["https://sketch.example/board", siteURL]);
  checked(
    "A voice confirmation keeps the website and browser. After an empty decision, Glide checks once and opens one tab.",
  );
  await turn(siteRequest, siteQuestion);
  const secondRefusal = await turn("Yes.", refused, refused);
  assert.equal(secondRefusal.error, null);
  assert.equal(secondRefusal.reply?.text, refused.reply);
  await turn(siteRequest, siteQuestion);
  const declined = await turn("No.", { mode: "done", reply: "Cancelled." });
  assert.equal(declined.error, null);
  assert.doesNotMatch(requests.at(-1) ?? "", /"linkBrowser"/u);
  await turn("Open Sketch Bored in Safari.", siteQuestion);
  const otherBrowser = await turn("Yes.", { mode: "done", reply: "Safari is not the selected browser." });
  assert.equal(otherBrowser.error, null);
  assert.doesNotMatch(requests.at(-1) ?? "", /"linkBrowser"/u);
  assert.equal(openedPages.length, 2);
  assert.equal(received.length, beforeOpen);
  checked("The check stops after one decision. Glide skips it for a negative answer or a different browser.");
  for (const action of [
    { kind: "click", x: 124, y: 222 },
    { kind: "focus", app: "Firefox" },
  ]) {
    await turn(siteRequest, siteQuestion);
    const blocked = await turn("Yes.", refused, actions("Use another action.", action));
    assert.equal(blocked.reply?.text, refused.reply);
    assert.equal(blocked.error, null);
  }
  await turn(siteRequest, siteQuestion);
  defaultBrowser = "Safari.app";
  const changedBrowser = await turn("Yes.", refused);
  assert.equal(changedBrowser.error, null);
  assert.doesNotMatch(requests.at(-1) ?? "", /"linkBrowser"/u);
  defaultBrowser = "Firefox.app";
  assert.equal(openedPages.length, 2);
  assert.equal(received.length, beforeOpen);
  checked("The extra check cannot click, focus an app, or continue after a change of browser.");
  await turn(siteRequest, { ...openSite, mode: "done", memory: "The board is open.", reply: "Ready." });
  const afterOpen = await turn("Yes.", { mode: "done", reply: "Ready." });
  assert.equal(afterOpen.error, null);
  assert.doesNotMatch(requests.at(-1) ?? "", /"linkBrowser"/u);
  await turn(siteRequest, siteQuestion);
  sharing = false;
  const noSharing = await turn("Yes.", { mode: "done", reply: "Screen sharing is off." });
  assert.equal(noSharing.error, null);
  assert.doesNotMatch(requests.at(-1) ?? "", /"linkBrowser"/u);
  sharing = true;
  assert.equal(openedPages.length, 3);
  assert.equal(received.length, beforeOpen);
  checked("A completed action and a change to screen sharing cannot trigger a second attempt.");
  const count = received.length;
  const draft = await turn(
    "Open Drafts and enter sample text.",
    actions(
      "Compose the draft",
      { kind: "click", x: 124, y: 222 },
      { kind: "type", text: "A small sketch" },
      { kind: "key", name: "u", modifiers: ["cmd"] },
      { kind: "menu", path: ["Format", "Underline"] },
      { kind: "wait", ms: 40 },
      { kind: "scroll", x: 200, y: 280, direction: "down", amount: 3 },
      { kind: "drag", x: 200, y: 280, x2: 500, y2: 400, ms: 280, modifier: "shift" },
      { kind: "frame", x: 0, y: 0, x2: 1000, y2: 640 },
    ),
  );
  assert.equal(draft.error, null);
  const batch = received.slice(count);
  assert.deepEqual(
    batch.map((a) => a.name),
    ["click", "type_text", "press_key", "invoke_menu", "scroll", "drag", "set_window_frame"],
  );
  for (const item of batch) {
    assert.equal(item.args.window_id, 42);
    assert.equal(item.args.pid, 3901);
  }
  assert.equal(batch[0]?.args.x, 85);
  assert.equal(batch[0]?.args.y, 229);
  assert.equal(batch[1]?.args.text, "A small sketch");
  assert.equal(batch[1]?.args.literal, true);
  assert.deepEqual(batch[2]?.args.modifiers, ["cmd"]);
  assert.deepEqual(batch[3]?.args.path, ["Format", "Underline"]);
  assert.equal(batch[4]?.args.amount, 3);
  assert.equal(batch[5]?.args.to_y, 467);
  if (process.platform === "darwin") {
    for (const index of [0, 4, 5]) assert.equal(batch[index]?.args.delivery_mode, "background");
  }
  assert.deepEqual(batch[5]?.args.modifier, ["shift"]);
  assert.equal(batch[6]?.args.x, display.x);
  assert.equal(batch[6]?.args.height, display.height);
  const session = tap.sessions().find((item) => item.pointer?.tool === "drag");
  assert.ok(session?.pointer);
  assert.deepEqual(driver.label(session.agentId), { name: "Ada", color: null });
  assert.equal(session.pointer.x, batch[5]?.args.to_x);
  assert.equal(session.pointer.y, batch[5]?.args.to_y);
  assert.deepEqual(session.pointer.dragFrom, { x: batch[5]?.args.from_x, y: batch[5]?.args.from_y, durationMs: 280 });
  checked("Coordinates on a second display, keyboard, text, menu, scroll, drag, wait and window size");
  let before = received.length;
  const calls = requests.length;
  const frames = screenshots;
  say("Right, up, then left!", true);
  say("Down.", true);
  await idle();
  assert.equal(latest().error, null);
  assert.deepEqual(
    received.slice(before).map((a) => a.args.key),
    ["right", "up", "left", "down"],
  );
  assert.equal(requests.length, calls);
  assert.equal(screenshots, frames);
  checked("Rapid voice directions do not require a model call or picture");
  const navigationStart = received.length;
  say("Press Tab twice, then Shift+Tab, then press the right arrow three times.", true);
  say("Press Page Down and then Home.");
  await idle();
  assert.equal(latest().error, null);
  assert.deepEqual(
    received.slice(navigationStart).map(({ args }) => [args.key, args.modifiers]),
    [
      ["tab", undefined],
      ["tab", undefined],
      ["tab", ["shift"]],
      ["right", undefined],
      ["right", undefined],
      ["right", undefined],
      ["pagedown", undefined],
      ["home", undefined],
    ],
  );
  assert.equal(requests.length, calls);
  assert.equal(screenshots, frames);
  const afterKeys = received.length;
  for (const cue of ["Press Tab 25 times.", "Press Tab then Delete.", "Press Tab if the field is empty.", "Home."]) {
    await turn(cue, { mode: "done", reply: "No input." });
    assert.equal(received.length, afterKeys);
  }
  const mixedDrawing = await rejectedTurn("Change the diagram.", {
    ...actions("Move the focus.", { kind: "key", name: "tab" }),
    marks: [["a", "box", 80, 200, 320, 280]],
  });
  assert.ok(mixedDrawing.error);
  assert.equal(received.length, afterKeys);
  checked(
    "Run bounded navigation sequences locally. Forward incomplete or conditional commands without sending partial input.",
  );
  if (process.platform === "darwin") {
    activePid = target.pid;
    await turn("Press Page Down.");
    assert.equal(received.at(-1)?.args.delivery_mode, "background");
    otherDisplayInFront = false;
    controls = [{ name: "Preview" }];
    events.once("action", () => {
      activePid = 0;
    });
    await turn("Press Tab, then Shift+Tab.");
    assert.deepEqual(
      received.slice(-2).map(({ args }) => args.delivery_mode),
      ["foreground", "background"],
    );
    activePid = target.pid;
    controls = [{ name: "Caption", role: "AXTextField" }];
    await turn("Press Tab twice.");
    assert.deepEqual(
      received.slice(-2).map(({ args }) => args.delivery_mode),
      ["background", "background"],
    );
    controls = [];
    await turn("Undo.");
    assert.equal(received.at(-1)?.args.delivery_mode, "background");
    activePid = 0;
    otherDisplayInFront = true;
    checked(
      "A navigation key can use the active Mac window. Recheck focus on every key. Keep other displays and shortcuts in the background.",
    );
  }
  const diagram = await turn(
    "Make a diagram as I speak. Track changes.",
    {
      mode: "continue",
      memory: "The score is tied.",
      nextMs: 0,
      marks: [
        { id: "clock", kind: "clock", x: 800, y: 20, x2: 950, y2: 170 },
        { id: "first", kind: "check", text: "Draw the face", checked: false, x: 770, y: 210 },
        {
          id: "direction",
          kind: "arrow",
          x: 10,
          y: 280,
          x2: 500,
          y2: 320,
          points: [
            [180, 280],
            [250, 320],
          ],
        },
      ],
    },
    {
      mode: "done",
      marks: [
        { id: "first", kind: "check", text: "Draw the face", checked: true, x: 770, y: 210 },
        { id: "second", kind: "check", checked: true, x: 715, y: 462, x2: 735, y2: 482 },
        { id: "second-label", kind: "label", text: "Add the hands", x: 745, y: 462, x2: 930, y2: 482 },
        { id: "score", kind: "label", text: "Ada 1", x: 40, y: 20 },
      ],
      remove: ["clock"],
    },
  );
  assert.equal(diagram.error, null);
  assert.equal(diagram.marks.length, 5);
  assert.ok(diagram.marks.some((m) => m.id === "second" && m.checked && m.text === undefined));
  assert.equal(diagram.marks.find((m) => m.id === "second-label")?.text, "Add the hands");
  assert.ok(diagram.marks.some((m) => m.id === "first" && m.checked));
  assert.equal(diagram.marks.find((m) => m.id === "score")?.text, "Ada 1");
  assert.deepEqual(diagram.marks.find((m) => m.id === "direction")?.points?.[1], [250, 500]);
  assert.match(requests.at(-1) ?? "", /The score is tied\./u);
  assert.match(requests.at(-1) ?? "", /"points":\[\[180,280\],\[250,320\]\]/u);
  assistant.command({ kind: "clear" });
  assert.equal(latest().marks.length, 0);
  checked("Overlay placement, curves, diagram edits, checklist, changing score and clear");
  const ask = await turn("Address the message to Alex.", { mode: "ask", reply: "Which Alex?" });
  assert.equal(ask.reply?.text, "Which Alex?");
  before = received.length;
  const pending = await turn("The first one. Send it.", send);
  assert.ok(pending.confirmation);
  assert.match(requests.at(-1) ?? "", /Which Alex/u);
  assistant.command({ kind: "accept", requestId: "stale" });
  assert.deepEqual(latest().confirmation, pending.confirmation);
  assistant.command({ kind: "dismiss", requestId: pending.confirmation.requestId });
  assert.equal(latest().confirmation, null);
  assert.equal(received.length, before);
  const movedPrompt = await turn("Send it.", { ...send, mode: "confirm" });
  assert.ok(movedPrompt.confirmation);
  moved = true;
  plans.push({ mode: "done", reply: "The window moved. Nothing was sent." });
  assistant.command({ kind: "accept", requestId: movedPrompt.confirmation.requestId });
  await idle();
  assert.equal(latest().error, null);
  lookedAgain();
  assert.equal(received.length, before);
  moved = false;
  const newTab = await turn("Send it.", send);
  assert.ok(newTab.confirmation);
  title = "Other tab";
  plans.push({ mode: "done", reply: "The tab changed. Nothing was sent." });
  assistant.command({ kind: "accept", requestId: newTab.confirmation.requestId });
  await idle();
  assert.equal(latest().error, null);
  lookedAgain();
  assert.equal(received.length, before);
  title = "Draft";
  const removal = await turn("Remove the old draft.", {
    ...actions("Delete draft", { kind: "key", name: "delete" }),
    mode: "confirm",
  });
  assert.ok(removal.confirmation);
  const judged = async (text: string, mode: string) => {
    const asked = requests.length;
    plans.push({ mode, withoutPicture: true });
    say(text, true);
    await until("request", () => requests.length === asked + 1);
    const prompt = requests.at(-1) ?? "";
    assert.match(prompt, /waits for the approval of one step/u);
    assert.ok(prompt.includes(JSON.stringify(text).slice(1, -1)));
    await new Promise((resolve) => setImmediate(resolve));
  };
  await judged("Go ahead and send it.", "ignore");
  assert.deepEqual(latest().confirmation, removal.confirmation);
  assert.equal(received.length, before);
  say("No.", true);
  assert.equal(latest().confirmation, null);
  assert.equal(received.length, before);
  checked("Choice, approval, dismissal, unrelated speech, changed tabs and changed targets");
  const replaced = await turn("Send it.", send);
  assert.ok(replaced.confirmation);
  plans.push({ mode: "done", reply: "The draft changed. Nothing was sent." });
  assistant.command({ kind: "accept", requestId: replaced.confirmation.requestId });
  await idle();
  assert.equal(latest().error, null);
  lookedAgain();
  assert.equal(received.length, before);
  checked("Approval cannot send a click after content at the target changes in the same window.");
  fixedFrame = 21;
  for (const words of ["Yes.", "Yes, I approve.", "Okay, do it.", "Tak, potwierdzam.", "はい、お願いします。"]) {
    const asked: number = requests.length;
    const spoken = await turn("Send it.", send);
    assert.ok(spoken.confirmation, words);
    plans.push({ mode: "done", reply: "Sent." });
    say(words, true);
    await idle();
    assert.equal(latest().error, null, words);
    assert.equal(latest().confirmation, null, words);
    assert.equal(requests.length, asked + 2, words);
    assert.equal(received.length, ++before, words);
  }
  for (const words of ["No.", "No, thanks.", "Don't send it.", "Nie, dziękuję."]) {
    const refused = await turn("Send it.", send);
    assert.ok(refused.confirmation, words);
    say(words, true);
    assert.equal(latest().confirmation, null, words);
    assert.equal(received.length, before, words);
  }
  assert.ok((await turn("Send it.", send)).confirmation);
  plans.push({ mode: "done", reply: "Sent." });
  const judgedAt = requests.length;
  plans.unshift({ mode: "approve", withoutPicture: true });
  say("That is what I wanted, let it happen.", true);
  await until("view", () => received.length === before + 1 && !latest().busy);
  assert.equal(requests.length, judgedAt + 2);
  assert.equal(latest().error, null);
  before = received.length;
  assert.ok((await turn("Send it.", send)).confirmation);
  await judged("Forget about that whole thing.", "refuse");
  await until("view", () => !latest().confirmation);
  assert.equal(received.length, before);
  const unsent = await turn("Send it.", send);
  assert.ok(unsent.confirmation);
  await judged("My brother called yesterday.", "ignore");
  assert.deepEqual(latest().confirmation, unsent.confirmation);
  plans.push({ mode: "continue", withoutPicture: true }, { mode: "done", reply: "It goes to Anna now." });
  say("Change the person to Anna first.", true);
  await until("view", () => latest().reply?.text === "It goes to Anna now.");
  await idle();
  assert.equal(latest().confirmation, null);
  assert.equal(received.length, before);
  assert.match(requests.at(-1) ?? "", /did not approve this step\. Nothing was sent/u);
  checked(
    "Natural words approve or refuse a step one time. A change of the request drops the step and does the change.",
  );
  const next = await turn("Send it.", send);
  assert.ok(next.confirmation);
  plans.push({ mode: "done", reply: "Sent." });
  say("Go ahead and send it.", true);
  await idle();
  assert.equal(latest().error, null);
  assert.equal(received.length, before + 1);
  assistant.command({ kind: "accept", requestId: next.confirmation.requestId });
  assert.equal(received.length, before + 1);
  const again = await turn("Send a different draft.", send);
  assert.ok(again.confirmation);
  plans.push(actions("A second attempt", { kind: "click", x: 600, y: 340 }));
  assistant.command({ kind: "accept", requestId: again.confirmation.requestId });
  await idle();
  assert.equal(latest().error, sourceText("error.computerUse.limit"));
  assert.equal(received.length, before + 2);
  fixedFrame = undefined;
  checked("A confirmation permits the pending action once and the result check cannot repeat it");
  before = received.length;
  const erase = actions("Delete the old drawing", { kind: "key", name: "delete" });
  for (const mode of ["done", "confirm"]) {
    const erased = await turn(
      "Remove the old drawing.",
      { ...erase, mode, undoable: true },
      ...(mode === "confirm" ? [{ mode: "done", reply: "Removed." }] : []),
    );
    assert.equal(erased.confirmation, null, mode);
    assert.equal(erased.error, null, mode);
    assert.equal(received.length, ++before, mode);
    assert.equal(received.at(-1)?.args.key, "delete", mode);
  }
  const sketchApp = target.app_name;
  target.app_name = "Notes";
  for (const step of [erase, { ...erase, undoable: true }, { ...erase, mode: "confirm", undoable: true }]) {
    assert.ok((await turn("Remove the old draft.", step)).confirmation);
    say("No.", true);
  }
  target.app_name = sketchApp;
  assert.ok(
    (
      await turn("Remove the old drawing.", {
        ...actions("Delete the file", { kind: "key", name: "delete", modifiers: ["cmd"] }),
        undoable: true,
      })
    ).confirmation,
  );
  say("No.", true);
  assert.equal(received.length, before);
  checked("A deletion that Undo restores needs no approval. Other deletions do.");
  fixedFrame = 22;
  const letter = await turn(
    "Send a letter to Alex.",
    { ...actions("Open the new letter", { kind: "click", x: 400, y: 220 }), mode: "continue", preparation: true },
    { ...actions("Write the letter", { kind: "type", text: "Hello Alex" }), mode: "continue" },
    send,
  );
  assert.ok(letter.confirmation);
  assert.equal(received.length, before + 2);
  plans.push({ mode: "done", reply: "Sent." });
  say("Yes, go ahead.", true);
  await idle();
  assert.equal(latest().error, null);
  assert.equal(received.length, before + 3);
  fixedFrame = undefined;
  before = received.length;
  const separated = await turn(
    "Send the letter.",
    actions("Write and send the letter", { kind: "type", text: "Bye" }, { kind: "click", x: 600, y: 340 }),
    send,
  );
  assert.ok(separated.confirmation);
  assert.equal(received.length, before);
  assert.match(requests.at(-1) ?? "", /approval/u);
  say("No.", true);
  checked("A task that ends with Send asks one time, for the last step only.");
  before = received.length;
  fixedFrame = 23;
  const openLetter = { ...actions("Open the new letter", { kind: "click", x: 400, y: 220 }), mode: "continue" };
  const marked = await turn("Send a letter to Alex.", openLetter, { ...openLetter, preparation: true }, send);
  assert.ok(marked.confirmation);
  assert.equal(received.length, before + 1);
  assert.ok(requests.some((prompt) => /did not say if it does that action/u.test(prompt)));
  say("No.", true);
  before = received.length;
  const finishLetter = "Finish the letter";
  for (const [request, ...steps] of [
    ["Send a letter to Alex.", openLetter, openLetter],
    ["Send a letter to Alex.", actions(finishLetter, { kind: "key", name: "return" })],
    ["Send a letter to Alex.", actions(finishLetter, { kind: "type", text: "Bye\n" })],
    ["Wyślij list do Alex.", actions(finishLetter, { kind: "type", text: "Pa\n" })],
    ["Clean up the screen.", actions("Clean up", { kind: "key", name: "q", modifiers: ["cmd"] })],
    ["Find a song.", actions("Find a song", { kind: "open", url: `https://example.com/?q=${"a".repeat(301)}` })],
  ] as const) {
    const asked = await turn(request, ...steps);
    assert.ok(asked.confirmation, `${request} ${JSON.stringify(steps[0])}`);
    assert.equal(received.length, before, request);
    say("No.", true);
  }
  checked(
    "A final request asks before an unmarked click, Return or a line break, even with a neutral summary. Quit and an address with much data also ask.",
  );
  const weak = await turn("Send it.", send);
  assert.ok(weak.confirmation);
  for (const words of ["So, right.", "Perfect.", "Oh well, okay maybe."]) await judged(words, "ignore");
  assert.deepEqual(latest().confirmation, weak.confirmation);
  assert.equal(received.length, before);
  plans.push({ silent: true, withoutPicture: true });
  say("Perhaps the second one is better.", true);
  await until("view", () => latest().title === "Say yes or no.");
  assert.deepEqual(latest().confirmation, weak.confirmation);
  assert.equal(received.length, before);
  fixedFrame = 90;
  plans.push({ ...send, mode: "confirm" });
  say("Yes.", true);
  await until("view", () => Boolean(latest().confirmation) && !latest().busy && plans.length === 0);
  const askedAgain = latest().confirmation;
  assert.ok(askedAgain && askedAgain.requestId !== weak.confirmation.requestId);
  lookedAgain();
  assert.equal(received.length, before);
  plans.push({ mode: "done", reply: "Sent." });
  say("Yes.", true);
  await idle();
  assert.equal(received.length, before + 1);
  checked(
    "Weak spoken words do not approve. A failed check asks for yes or no. A changed window asks again before it sends.",
  );
  before = received.length;
  const releaseSend = await hold("Send it.", send);
  say("Also open the", true);
  releaseSend();
  await idle();
  assert.ok(latest().confirmation);
  plans.push({ mode: "done", reply: "Sent." });
  say("Yes.", true);
  await idle();
  assert.equal(received.length, before + 1);
  assert.equal(plans.length, 0);
  fixedFrame = undefined;
  checked("Half a sentence from before a confirmation does not change the answer.");
  before = received.length;
  const directRequests = requests.length;
  const direct = await turn("Click a button once.", {
    ...actions("Select a button", { kind: "click", x: 400, y: 220 }),
    mode: "continue",
  });
  assert.equal(direct.error, null);
  assert.equal(requests.length, directRequests + 1);
  assert.equal(received.length, before + 1);
  assert.equal(received.at(-1)?.name, "click");
  checked("A direct click sends one input even when the model asks to continue");
  const short = { raw: '["done",400,220,"Select the circle"]' };
  const brief = await turn("Click the circle once.", short);
  assert.equal(brief.error, null);
  assert.equal(received.length, before + 2);
  assert.equal(received.at(-1)?.name, "click");
  before = received.length;
  for (const [request, raw] of [
    ["Click the circle.", '["confirm",400,220,"Replace the draft"]'],
    ["Click Send.", short.raw],
    ["Click the button.", '["done",400,220,"Delete the draft"]'],
  ] as const) {
    const next = await turn(request, { raw });
    assert.ok(next.confirmation);
    assistant.command({ kind: "dismiss", requestId: next.confirmation.requestId });
    assert.equal(latest().confirmation, null);
    assert.equal(received.length, before);
  }
  for (const raw of [
    '["done",400,220,"Select the circle"',
    short.raw + short.raw,
    '["done",400,220,"Select the circle",2]',
    '["done",400,220]',
    '["done",400,220," "]',
    '["done",400,220,"Click\u202Ebutton"]',
    '["done","400",220,"Select the circle"]',
    '["done",1001,220,"Outside"]',
    '["done",20,600,"Off window"]',
    '["watch",400,220,"Select the circle"]',
  ]) {
    const rejected = await rejectedTurn("Click the circle.", { raw });
    assert.ok(rejected.error);
    assert.equal(received.length, before);
  }
  const unrelated = await rejectedTurn("What is on my screen?", short);
  assert.ok(unrelated.error);
  assert.equal(received.length, before);
  checked("Only a complete single click can use a short reply. Confirmations and target checks still apply.");
  before = received.length;
  for (const plan of [
    actions("Select a button", { kind: "click", x: 500, y: 60 }),
    actions("Scroll the list", { kind: "scroll", x: 500, y: 60, amount: 1, direction: "down" }),
    actions("Move an item", { kind: "drag", x: 300, y: 220, x2: 500, y2: 60 }),
    actions("Pick two items", { kind: "click", x: 300, y: 220 }, { kind: "click", x: 500, y: 60 }),
  ]) {
    const looked: number = requests.length;
    assert.equal(
      (await turn("Select items in the document.", plan, plan, plan)).error,
      sourceText("error.computerUse.changed"),
    );
    assert.equal(received.length, before);
    assert.equal(requests.length, looked + 3);
    assert.match(requests.at(-1) ?? "", /front window changed before Glide finished/u);
  }
  checked("A click, scroll or drag under the panel sends no input. Glide looks again twice, then stops.");
  changeDuringRead = true;
  const changed = await turn("Click a button", actions("Choose a button", { kind: "click", x: 400, y: 220 }), {
    mode: "done",
    reply: "The window changed. Nothing was clicked.",
  });
  assert.equal(changed.error, null);
  assert.equal(received.length, before);
  assert.match(requests.at(-1) ?? "", /front window changed before Glide finished/u);
  switched = false;
  changeDuringRead = false;
  renameDuringRead = true;
  const renamed = await turn("Click a button", actions("Select a button", { kind: "click", x: 400, y: 220 }), {
    mode: "done",
    reply: "The tab changed. Nothing was clicked.",
  });
  assert.equal(renamed.error, null);
  assert.equal(received.length, before);
  renameDuringRead = false;
  title = "Draft";
  checked("A window that changes during a step gets a new look with a fresh picture, not an error.");
  besideFront = true;
  const focused = await turn("Click the board.", actions("Click the board", { kind: "click", x: 20, y: 600 }), {
    mode: "done",
    reply: "The board is in front.",
  });
  assert.equal(focused.error, null);
  assert.deepEqual(
    received.slice(before).map((call) => [call.name, call.args.pid, call.args.window_id]),
    [["bring_to_front", 4600, 103]],
  );
  assert.match(requests.at(-1) ?? "", /Browser, which was not in front/u);
  besideFront = false;
  before = received.length;
  checked("A step that points at a window behind the front window brings that window forward and plans again.");
  await checkTiledWindow();
  before = received.length;
  popoverInFront = true;
  const bothButtons = actions(
    "Press two buttons",
    { kind: "click", x: 300, y: 220 },
    { kind: "click", x: 400, y: 220 },
  );
  const underPopover = await turn("Press both buttons in the document.", bothButtons);
  assert.equal(underPopover.error, null);
  assert.deepEqual(
    received.slice(before).map((call) => [call.name, call.args.window_id]),
    [
      ["click", 42],
      ["click", 42],
    ],
  );
  before = received.length;
  const inPopover = await turn(
    "Close the tip.",
    actions("Close the tip", { kind: "click", ...popoverPoint }, { kind: "wait", ms: 30 }),
  );
  assert.equal(inPopover.error, null);
  assert.deepEqual(
    received.slice(before).map((call) => [call.name, call.args.window_id]),
    [["click", 77]],
  );
  popoverInFront = false;
  before = received.length;
  checked("A tip above its window does not block input. Glide sends each click to the tip or to the window below it.");
  consentInFront = true;
  const besideConsent = await turn("Click a button.", actions("Press a button", { kind: "click", x: 400, y: 220 }));
  assert.equal(besideConsent.error, null);
  assert.match(requests.at(-1) ?? "", /"front":"Sketch"/u);
  assert.deepEqual(
    received.slice(before).map((call) => [call.name, call.args.window_id]),
    [["click", 42]],
  );
  before = received.length;
  const onConsent = await rejectedTurn("Click a button.", actions("Press a button", { kind: "click", x: 300, y: 180 }));
  assert.equal(onConsent.error, sourceText("error.computerUse.promptInTheWay"));
  assert.equal(received.length, before);
  const intoConsent = await rejectedTurn(
    "Drag the shape.",
    actions("Move the shape", { kind: "drag", x: 400, y: 220, x2: 300, y2: 180 }),
  );
  assert.equal(intoConsent.error, sourceText("error.computerUse.promptInTheWay"));
  assert.equal(received.length, before);
  consentInFront = false;
  checked("Glide never sends input to a macOS consent dialog, and says that the dialog covers the target.");
  inputRefused = true;
  const refusedOnce = await turn("Click a button", actions("Choose a button", { kind: "click", x: 400, y: 220 }), {
    mode: "done",
    reply: "The button is pressed.",
  });
  assert.equal(refusedOnce.error, null);
  assert.equal(refusedOnce.reply?.text, "The button is pressed.");
  assert.match(requests.at(-1) ?? "", /computer did not accept the last step/u);
  assert.equal(received.length, before);
  checked("When the driver refuses an input, Glide looks at a fresh picture and plans again.");
  const unreadableOnce = await turn(
    "Click the circle.",
    { raw: "Sure, one moment." },
    { raw: '["done",400,220,"Select the circle"]' },
  );
  assert.equal(unreadableOnce.error, null);
  assert.match(requests.at(-1) ?? "", /\nYour last answer to this request did not have a valid format[^\n]*$/u);
  assert.equal(received.length, before + 1);
  before = received.length;
  checked("One unreadable answer does not show an error. Glide asks the model again.");
  for (const plan of [
    actions("Unsupported action", { kind: "run", command: "bad" }),
    actions("  ", { kind: "click", x: 120, y: 120 }),
    actions("Choose\u202eButton", { kind: "click", x: 120, y: 120 }),
    actions("Write text", { kind: "type", text: "Hello\u202eWorld" }),
    actions("Click in the first history pixel", { kind: "click", x: 500, y: 640 }),
    actions("Bad frame", { kind: "click", x: 800, y: 650 }),
    actions("Off window", { kind: "click", x: 20, y: 600 }),
    actions("Restricted app", { kind: "launch", app: "Terminal" }),
    actions("Invalid input", { kind: "key", name: "return", extra: true }),
    { ...send, repeat: { count: 5, intervalMs: 500 } },
    { mode: "ask", reply: "Continue?", actions: [{ kind: "key", name: "space" }], summary: "Pause" },
  ]) {
    const rejected = await rejectedTurn("Try the next fixture.", plan);
    assert.ok(rejected.error);
    assert.equal(received.length, before);
  }
  for (const plan of [
    actions("Use another tool", { kind: "key", name: "return" }),
    actions("Multiple clicks", { kind: "click", x: 400, y: 220, count: 2 }),
    actions("Extra input", { kind: "click", x: 400, y: 220 }, { kind: "key", name: "return" }),
    { ...actions("Click again", { kind: "click", x: 400, y: 220 }), mode: "watch" },
  ]) {
    const rejected = await rejectedTurn("Click a button once.", plan);
    assert.ok(rejected.error);
    assert.equal(received.length, before);
  }
  checked("Reject invalid operations, off-window input, focus changes and extra input for a single click");
  const timed = await turn("Repeat the last transform three times.", {
    ...actions("Repeat the transform", { kind: "key", modifiers: ["cmd"], name: "d" }),
    repeat: { count: 3, intervalMs: 100 },
  });
  assert.equal(timed.error, null);
  assert.equal(received.length, before + 3);
  before = received.length;
  plans.push({ ...actions("Advance", { kind: "key", name: "right" }), repeat: { count: 30, intervalMs: 500 } });
  say("Go right repeatedly.");
  await until("action", () => received.length > before);
  const pacingRequests = requests.length;
  say("Go faster!", true);
  say("Slow down.", true);
  assert.equal(requests.length, pacingRequests);
  await run(assistant.stop());
  assert.equal(latest().busy, false);
  assert.equal(driver.active(), false);
  assert.equal(tap.sessions().length, 0);
  assert.ok(started > 0 && ended > 0 && releaseCount > 0);
  checked("Timed transforms and Stop release the driver session");
  const initial = requests.length;
  plans.push({ hold: true }, { mode: "ignore" }, { mode: "done", reply: "Ready" });
  say("Follow the action.");
  await until("request", () => requests.length > initial);
  say("Background conversation.", true);
  await idle();
  assert.equal(interrupted, 1);
  assert.match(requests.at(-2) ?? "", /Background conversation/u);
  assert.doesNotMatch(requests.at(-1) ?? "", /Background conversation/u);
  assert.equal(latest().reply?.text, "Ready");
  assert.equal(received.length, before + 1);
  checked("Interruption and return to the original task after incidental speech");
  plans.push(
    { ...actions("Open the score panel.", { kind: "click", x: 400, y: 220 }), mode: "continue" },
    { hold: true },
  );
  say("Show me the score panel.");
  assert.equal(latest().title, "Thinking");
  await until("view", () => latest().title === "Open the score panel");
  await until("request", () => plans.length === 0);
  assert.equal(latest().title, "Open the score panel");
  await run(assistant.stop());
  assert.equal(latest().title, "");
  interrupted--;
  before = received.length - 1;
  checked("The status says what Glide thinks about or does now, not that it checks the screen.");
  const watch = { mode: "watch", title: "Watch the score", memory: "The score is 1 to 0.", nextMs: 0 };
  const watched = await turn(
    "Watch the video and update the score.",
    watch,
    { ...watch, waitForFrames: true },
    { mode: "done", reply: "One all." },
  );
  assert.equal(watched.reply?.text, "One all.");
  assert.equal(strips.length, 2);
  assert.equal(strips[1]?.length, 3);
  assert.match(requests.at(-1) ?? "", /"earlier":\[\d+/u);
  assert.match(requests.at(-1) ?? "", /The score is 1 to 0/u);
  plans.push(watch);
  const oldTile = await rejectedTurn(
    "Watch for the next turn.",
    actions("Click in the history row", { kind: "click", x: 500, y: 680 }),
  );
  assert.ok(oldTile.error);
  assert.equal(received.length, before + 1);
  const frameCount = screenshots;
  plans.push(watch, { hold: true });
  say("Watch for a player to move.");
  await until("capture", () => screenshots >= frameCount + 4);
  await run(assistant.stop());
  assert.equal(interrupted, 2);
  assert.equal(latest().busy, false);
  assert.equal(strips.length, 4);
  assert.ok(strips.every((ages) => ages.length <= 3 && ages.every((ms) => ms >= 0)));
  await turn("Answer without looking at the earlier frames.", { mode: "done", reply: "Ready." });
  assert.doesNotMatch(requests.at(-1) ?? "", /"earlier":/u);
  assert.ok(rawFrames.every((frame) => frame.every((byte) => byte === 0)));
  checked(
    "Watch adds earlier images to the next decision, blocks clicks in the history row and stops captures on request",
  );
  const stillStart = screenshots;
  const stillCalls = requests.length;
  fixedFrame = stillStart + 1;
  plans.push(watch, { mode: "done", reply: "The score changed." });
  say("Watch for the next score.");
  await until("capture", () => screenshots >= stillStart + 5);
  assert.equal(requests.length, stillCalls + 1);
  fixedFrame = undefined;
  await idle();
  assert.equal(latest().reply?.text, "The score changed.");
  assert.equal(requests.length, stillCalls + 2);
  const staticCalls = requests.length;
  fixedFrame = screenshots + 1;
  plans.push(watch);
  say("Watch this score.");
  await until("capture", () => screenshots >= (fixedFrame ?? 0) + 3);
  assert.equal(requests.length, staticCalls + 1);
  await run(assistant.stop());
  fixedFrame = undefined;
  assert.equal(latest().busy, false);
  assert.ok(rawFrames.every((frame) => frame.every((byte) => byte === 0)));
  checked("A static screen delays the next model call until a change. Stop interrupts the local check.");
  await turn("Draw a diagram as I narrate.", { mode: "follow", memory: "Wait for the first part.", clear: true });
  const firstFrame = screenshots;
  const start = requests.length;
  plans.push(
    {
      mode: "follow",
      waitForSpeech: true,
      marks: [{ id: "start", kind: "box", x: 90, y: 120, x2: 230, y2: 190, text: "River" }],
    },
    { mode: "follow", marks: [{ id: "fork", kind: "arrow", x: 90, y: 120, x2: 20, y2: 210, color: "#0088ff" }] },
  );
  say("Start at a river.", true);
  await until("request", () => requests.length > start);
  say("Split it into two branches.", true);
  say("Color the left branch blue.", true);
  assert.equal(requests.length, start + 1);
  holdNarration.resolve();
  await idle();
  assert.equal(latest().error, null);
  assert.equal(requests.length, start + 2);
  assert.equal(screenshots, firstFrame + 2);
  assert.equal(latest().marks[0]?.text, "River");
  assert.match(requests.at(-1) ?? "", /Draw a diagram as I narrate/u);
  assert.match(requests.at(-1) ?? "", /Start at a river/u);
  assert.match(requests.at(-1) ?? "", /Split it into two branches/u);
  assert.match(requests.at(-1) ?? "", /Color the left branch blue/u);
  assert.deepEqual(
    latest().marks.map((mark) => mark.id),
    ["start", "fork"],
  );
  say("Stop drawing.", true);
  await until("view", () => !latest().busy);
  say("Right.", true);
  await idle();
  assert.equal(received.at(-1)?.args.key, "right");
  assert.equal(requests.length, start + 2);
  assert.equal(screenshots, firstFrame + 2);
  assert.equal(received.length, before + 2);
  before++;
  checked("Group incoming speech during a drawing step, keep the first edit and stop following speech on request");
  const firstDiagram = await hold("Draw a map on the overlay as I speak.", { mode: "follow", clear: true });
  const narrationAt = requests.length;
  plans.push(
    { mode: "follow", marks: [{ id: "lake", kind: "label", text: "Lake", x: 90, y: 120, x2: 220, y2: 160 }] },
    { mode: "follow", marks: [{ id: "trail", kind: "line", x: 90, y: 160, x2: 800, y2: 320 }] },
  );
  say("Start with a lake.", true);
  say("Put it on the left.", true);
  say("Mark here.", true);
  say("Connect the lake to the mark.", true);
  firstDiagram();
  await idle();
  assert.equal(latest().error, null);
  assert.equal(requests.length, narrationAt + 2);
  assert.match(requests[narrationAt] ?? "", /"update":"Start with a lake.\\nPut it on the left."/u);
  assert.match(requests.at(-1) ?? "", /"request":"Draw a map on the overlay as I speak."/u);
  assert.match(requests.at(-1) ?? "", /"update":"Connect the lake to the mark."/u);
  assert.match(requests.at(-1) ?? "", /"control":false/u);
  assert.match(requests.at(-1) ?? "", /"kind":"point"/u);
  assert.deepEqual(
    latest().marks.map((mark) => mark.kind),
    ["label", "point", "line"],
  );
  const nextTask = await turn("What is visible?", { mode: "done", clear: true, reply: "A map." });
  assert.equal(nextTask.reply?.text, "A map.");
  assert.match(requests.at(-1) ?? "", /"request":"What is visible\?"/u);
  assert.match(requests.at(-1) ?? "", /"update":null/u);
  checked("Speech before the first drawing and a local mark keep the original goal. A typed request ends narration.");
  const sequenceAt = received.length;
  const named = "Click Red, then Blue and Green.";
  const three = { raw: '["done",[[150,160],[240,160],[360,160]],"Three colors"]' };
  const ordered = await turn(named, three);
  assert.equal(ordered.error, null);
  const rapidPointer = tap.sessions().find((item) => item.pointer?.tool === "click")?.pointer;
  assert.ok(rapidPointer?.rapid);
  assert.deepEqual(
    received.slice(sequenceAt).map((item) => item.name),
    ["click", "click", "click"],
  );
  const sequenceEnd = received.length;
  for (const raw of [
    '["done",[[150,160],[240,160]],"Partial reply"]',
    '["done",[[150,160],[240,160],[360,160],[390,160]],"Extra click"]',
    '["done",[[150,160],[240,160],[240,160]],"Repeated point"]',
    '["done",[[150,160],[240,160],[20,5]],"Outside the target"]',
    '["done",[[150,160],[240,160],[360,160,1]],"Extra field"]',
    '["done",[[150,160],[240,160],[360,160]],"Send the changes"]',
    '["confirm",[[150,160],[240,160],[360,160]],"Confirm three"]',
  ]) {
    const rejected = await rejectedTurn(named, { raw });
    assert.ok(rejected.error);
    assert.equal(received.length, sequenceEnd);
  }
  for (const text of [
    "Click Red.",
    "Click Red then type Blue and Green.",
    "Click Red, then Send and Post.",
    "What is on my screen?",
  ]) {
    const rejected = await rejectedTurn(text, three);
    assert.ok(rejected.error);
    assert.equal(received.length, sequenceEnd);
  }
  const mixed = await rejectedTurn(
    named,
    actions(
      "Select colors",
      { kind: "click", x: 150, y: 160 },
      { kind: "key", name: "space" },
      { kind: "click", x: 360, y: 160 },
    ),
  );
  assert.ok(mixed.error);
  assert.equal(received.length, sequenceEnd);
  checked("A direct sequence accepts only the requested number of distinct plain clicks inside the active window");
  const changing = await hold(named, three);
  say("Down.");
  plans.push({ mode: "ask", reply: "The window changed after the first click. Should I continue?" });
  events.once("action", () => {
    switched = true;
  });
  changing();
  await idle();
  switched = false;
  assert.equal(latest().error, null);
  assert.equal(received.length, sequenceEnd + 1);
  assert.equal(latest().queued, 0);
  assert.match(requests.at(-1) ?? "", /front window changed before Glide finished/u);
  checked("A window change after the first click prevents the other clicks. Glide looks again and can ask.");

  const groupAt = received.length;
  const callsAt = requests.length;
  const groupReady = await hold("Which palette is this?", { mode: "done", reply: "Summer." });
  say("Click Red.");
  say("Click Blue.");
  say("Click Green.");
  say("Click Send.");
  assert.equal(latest().queued, 4);
  plans.push(three, send);
  groupReady();
  await idle();
  assert.equal(requests.length, callsAt + 3);
  assert.equal(received.length, groupAt + 3);
  assert.equal(latest().queued, 0);
  const pendingSend = latest().confirmation;
  assert.ok(pendingSend);
  assistant.command({ kind: "dismiss", requestId: pendingSend.requestId });
  assert.equal(received.length, groupAt + 3);
  checked("Three waiting clicks share one decision. A request to send stays separate and waits for approval");

  const removeAt = received.length;
  const removeReady = await hold("Show the available palette.", { mode: "done", reply: "Summer." });
  const decided = requests.length;
  const choosing = Promise.withResolvers<void>();
  plans.push({ ...three, gate: choosing.promise });
  say("Click Red.");
  say("Click Blue.");
  say("Click Green.");
  removeReady();
  await until("request", () => requests.length === decided + 1);
  assert.equal(latest().queued, 2);
  say("Clear the queue.", true);
  assert.equal(latest().queued, 0);
  say("Down.");
  choosing.resolve();
  await idle();
  assert.equal(latest().error, null);
  assert.deepEqual(
    received.slice(removeAt).map(({ args, name }) => args.key ?? name),
    ["click", "down"],
  );
  checked("Clear removes waiting clicks during a shared decision and preserves new requests");

  const duringAt = received.length;
  const during = await hold("Which palette is active?", { mode: "done", reply: "Summer." });
  say("Click Red.");
  say("Click Blue.");
  say("Click Green.");
  plans.push(three);
  events.once("action", () => {
    assistant.command({ kind: "clearQueue" });
    say("Left.");
  });
  during();
  await idle();
  assert.equal(latest().queued, 0);
  assert.deepEqual(
    received.slice(duringAt).map(({ args, name }) => args.key ?? name),
    ["click", "left"],
  );
  checked("Clear during the first click discards the rest of the group and keeps new requests");

  const separateAt = received.length;
  const separate = await hold("Check the palette.", { mode: "done", reply: "Summer." });
  const firstSeparate = requests.length;
  const framesBefore = screenshots;
  say("Click Palette.");
  say("Click Red.");
  plans.push(
    { mode: "continue", title: "Check next step" },
    { raw: '["done",150,160,"Choose the palette"]' },
    { raw: '["done",240,160,"Choose red"]' },
  );
  separate();
  await idle();
  assert.equal(latest().error, null);
  assert.equal(latest().queued, 0);
  assert.equal(requests.length, firstSeparate + 3);
  assert.equal(screenshots, framesBefore + 3);
  assert.equal(received.length, separateAt + 2);
  assert.match(requests[firstSeparate + 1] ?? "", /"request":"Click Palette\."/u);
  assert.match(requests[firstSeparate + 2] ?? "", /"request":"Click Red\."/u);
  checked("Dependent targets use separate decisions, each with a fresh picture and exactly one click");

  const missingAt = received.length;
  const missing = await hold("Click the blue swatch.", { mode: "done", reply: "No blue swatch." });
  say("Down.");
  missing();
  await idle();
  assert.equal(latest().queued, 0);
  assert.equal(received.length, missingAt);
  checked("A missing target stops the queue before it can act on the wrong selection");

  const queuedAt = requests.length;
  const seenAt = states.length;
  const startedAt = received.length;
  const frameAt = screenshots;
  const widthAt = widthReads;
  const selected = actions(
    "Choose three colors",
    { kind: "click", x: 150, y: 160 },
    { kind: "click", x: 240, y: 160 },
    { kind: "click", x: 360, y: 160 },
  );
  const release = await hold("Click all three colors.", selected);
  say("Right and then down.", true);
  say("Add a caption.");
  say("Make that red.", true);
  say("Left.");
  assert.equal(latest().queued, 4);
  assert.equal(requests.length, queuedAt + 1);
  assert.equal(screenshots, frameAt + 1);
  assert.equal(received.length, startedAt);
  assert.ok(!JSON.stringify(latest()).includes("Add a caption."));
  plans.push({ ...actions("Write caption", { kind: "type", text: "Summer" }), reply: "Summer" });
  release();
  await idle();
  assert.equal(latest().error, null);
  assert.equal(latest().queued, 0);
  assert.equal(latest().reply?.color, "#ff423d");
  assert.equal(requests.length, queuedAt + 2);
  assert.equal(screenshots, frameAt + 2);
  assert.equal(widthReads, widthAt + 1);
  assert.match(requests.at(-1) ?? "", /"request":"Add a caption\."/u);
  const completed = received.slice(startedAt);
  assert.deepEqual(
    completed.map(({ name, args }) => args.key ?? args.text ?? name),
    ["click", "click", "click", "right", "down", "Summer", "left"],
  );
  assert.ok(completed.every(({ args }) => args.post_action_wait === "none"));
  for (const { name, args } of completed)
    assert.equal(
      args.delivery_mode,
      process.platform === "darwin" && (name === "click" || name === "press_key") ? "background" : "foreground",
    );
  const batchStates = states.slice(seenAt);
  assert.equal(batchStates.filter((state) => !state.busy).length, 1);
  checked(
    "Typed and spoken requests run in order, keep the same session and read the display only for model decisions",
  );

  const queueStart = received.length;
  const full = await hold("Show the ticket.", { mode: "done", reply: "Ticket." });
  for (let i = 0; i < SCREEN_ASSISTANT_QUEUE_LIMIT; i++) say("Down.");
  assert.throws(() => say("Left."), { message: sourceText("error.computerUse.queueFull") });
  assert.equal(latest().queued, SCREEN_ASSISTANT_QUEUE_LIMIT);
  assistant.command({ kind: "clearQueue" });
  assert.equal(latest().queued, 0);
  assert.equal(latest().busy, true);
  full();
  await idle();
  assert.equal(latest().reply?.text, "Ticket.");
  assert.equal(received.length, queueStart);
  checked("A full queue refuses more work. Clear keeps the current request and removes all waiting requests");

  fixedFrame = 40;
  const paused = await hold("Send the draft.", send);
  say("Yes, send it.", true);
  say("Down.");
  assert.equal(latest().queued, 1);
  paused();
  await idle();
  const approval = latest().confirmation;
  assert.ok(approval);
  assert.equal(latest().queued, 1);
  assert.equal(received.length, queueStart);
  plans.push({ mode: "done", reply: "Sent." });
  assistant.command({ kind: "accept", requestId: approval.requestId });
  await idle();
  assert.equal(latest().error, null);
  assert.equal(latest().queued, 0);
  assert.deepEqual(
    received.slice(queueStart).map(({ args, name }) => args.key ?? name),
    ["click", "down"],
  );
  assert.equal(received[queueStart]?.args.post_action_wait, undefined);
  assert.equal(received[queueStart]?.args.delivery_mode, process.platform === "darwin" ? "background" : "foreground");
  fixedFrame = undefined;
  let approvedAt = received.length;
  const cancelled = await hold("Send another draft.", send);
  say("Down.");
  cancelled();
  await idle();
  const pendingRequest = latest().confirmation;
  assert.ok(pendingRequest);
  assistant.command({ kind: "dismiss", requestId: pendingRequest.requestId });
  assert.equal(latest().queued, 0);
  assert.equal(latest().confirmation, null);
  assert.equal(received.length, approvedAt);
  checked("A queued instruction cannot approve a step. Only a fresh approval and result check let the queue resume");

  const clarify = await hold("Pick someone.", { mode: "ask", reply: "Which person?" });
  say("Down.");
  clarify();
  await idle();
  assert.equal(latest().queued, 0);
  assert.equal(latest().reply?.text, "Which person?");
  const failPlan = await hold("Try a bad action.", { mode: "done", actions: [{ kind: "invalid" }] });
  say("Down.");
  plans.push({ mode: "done", actions: [{ kind: "invalid" }] });
  failPlan();
  await idle();
  assert.ok(latest().error);
  assert.equal(latest().queued, 0);
  const change = await hold("Check the open file.", { mode: "done", reply: "Ready." });
  say("Left.");
  plans.push(lookAgain);
  switched = true;
  change();
  await idle();
  switched = false;
  assert.equal(latest().error, null);
  lookedAgain();
  assert.equal(received.length, approvedAt);
  checked("A question, an invalid decision or a different window prevents later input");

  const securityDialog = await hold("Click the red swatch.", { raw: '["done",150,160,"Choose red"]' });
  say("Down.");
  permissionRequest = true;
  securityDialog();
  await idle();
  assert.equal(permissionRequest, false);
  assert.equal(latest().queued, 0);
  assert.equal(latest().error, sourceText("error.computerUse.permissionRequest"));
  assert.equal(received.length, approvedAt);
  checked("A system permission prompt requires the user and discards all waiting input");

  const beforeDialog = screenshots;
  systemDialog = true;
  const blockedDialog = await turn("Click the first button.");
  systemDialog = false;
  assert.equal(blockedDialog.error, sourceText("error.computerUse.permissionRequest"));
  assert.equal(screenshots, beforeDialog);
  assert.equal(received.length, approvedAt);
  checked("A visible SecurityAgent window stops the request before screen capture");

  const revisions = interrupted;
  const original = requests.length;
  plans.push({ hold: true }, { mode: "done", reply: "Blue." });
  say("Choose the pink swatch.");
  await until("request", () => requests.length > original);
  say("Right.");
  say("Actually, choose blue.", true);
  await idle();
  assert.equal(interrupted, revisions + 1);
  assert.equal(latest().reply?.text, "Blue.");
  assert.match(requests.at(-1) ?? "", /"update":"Actually, choose blue\."/u);
  assert.equal(latest().queued, 0);
  assert.equal(received.length, approvedAt);
  checked("An explicit correction cancels the active decision and all waiting input");

  const bargedAt = requests.length;
  const interruptedAt = interrupted;
  plans.push({ hold: true }, { mode: "done", update: "replaced", reply: "It is noon." });
  say("Describe this window.");
  await until("request", () => requests.length === bargedAt + 1);
  say("What time is it now?", true);
  await idle();
  assert.equal(interrupted, interruptedAt + 1);
  assert.equal(requests.length, bargedAt + 2);
  assert.match(requests.at(-1) ?? "", /"request":"Describe this window\."/u);
  assert.match(requests.at(-1) ?? "", /"update":"What time is it now\?"/u);
  assert.equal(latest().reply?.text, "It is noon.");
  assert.equal(latest().queued, 0);
  checked("New speech during a model decision takes effect at once, without a correction word");

  const politeAt = requests.length;
  const politeInterrupted = interrupted;
  for (const closing of ["Uh uh. Never mind.", "Okay, okay, that's enough. Thank you.", "Forget it."]) {
    const at: number = requests.length;
    plans.push({ hold: true });
    say("Describe this window.");
    await until("request", () => requests.length === at + 1);
    for (const polite of ["Mm-hmm.", "Okay, thank you so much.", "Uh-huh. Thanks, Glide."]) say(polite, true);
    assert.equal(latest().busy, true, closing);
    assert.equal(latest().queued, 0, closing);
    say(closing, true);
    await idle();
    assert.equal(requests.length, at + 1, closing);
    assert.equal(latest().reply, null, closing);
    assert.equal(latest().error, null, closing);
  }
  assert.equal(requests.length, politeAt + 3);
  assert.equal(interrupted, politeInterrupted + 3);
  checked("Polite words do not restart a task, and closing words stop it without a model decision");

  const noiseAt = requests.length;
  const noiseInput = received.length;
  plans.push(
    { hold: true },
    {
      ...actions("Select the swatch", { kind: "click", x: 150, y: 160 }),
      mode: "continue",
      nextMs: 0,
      update: "ignored",
    },
    { mode: "done", reply: "Selected." },
  );
  say("Find the best swatch and select it.");
  await until("request", () => requests.length === noiseAt + 1);
  say("The charm to me says.", true);
  await idle();
  assert.equal(latest().error, null);
  assert.equal(latest().reply?.text, "Selected.");
  assert.equal(requests.length, noiseAt + 3);
  assert.match(requests.at(-1) ?? "", /"request":"Find the best swatch and select it\."/u);
  assert.match(requests.at(-1) ?? "", /"source":"typed"/u);
  assert.doesNotMatch(requests.at(-1) ?? "", /The charm/u);
  assert.equal(received.length, noiseInput + 1);
  checked("Background speech does not end or replace the request that Glide works on");

  const addedAt = requests.length;
  const addedInput = received.length;
  const firstClick = Promise.withResolvers<void>();
  plans.push(
    {
      ...actions("Select the swatch", { kind: "click", x: 150, y: 160 }),
      mode: "continue",
      nextMs: 0,
      gate: firstClick.promise,
    },
    { hold: true },
    {
      ...actions("Select the other swatch", { kind: "click", x: 240, y: 160 }),
      mode: "continue",
      nextMs: 0,
      update: "added",
    },
    { mode: "done", reply: "Both selected." },
    { mode: "done", reply: "A palette." },
  );
  say("Find the best swatch and select it.", true);
  await until("request", () => requests.length === addedAt + 1);
  say("Then describe the palette.", true);
  assert.equal(latest().queued, 1);
  firstClick.resolve();
  await until("request", () => requests.length === addedAt + 2);
  say("Also take the one beside it.", true);
  await idle();
  assert.equal(latest().error, null);
  assert.equal(latest().reply?.text, "A palette.");
  assert.equal(received.length, addedInput + 2);
  assert.equal(requests.length, addedAt + 5);
  assert.match(requests[addedAt + 2] ?? "", /"update":"Also take the one beside it\."/u);
  assert.match(
    requests[addedAt + 3] ?? "",
    /"request":"Find the best swatch and select it\.\\nAlso take the one beside it\."/u,
  );
  assert.match(requests.at(-1) ?? "", /"request":"Then describe the palette\."/u);
  checked("Added speech joins the request. Speech for later waits until the request ends");

  const stormAt = requests.length;
  const stormCut = interrupted;
  const settle = Promise.withResolvers<void>();
  plans.push(
    { hold: true },
    { hold: true },
    { mode: "continue", nextMs: 0, update: "ignored", gate: settle.promise },
    { mode: "done", update: "ignored", reply: "A window." },
  );
  say("Describe this window.");
  await until("request", () => requests.length === stormAt + 1);
  say("Some words from the radio.", true);
  await until("request", () => requests.length === stormAt + 2);
  say("More words from the radio.", true);
  await until("request", () => requests.length === stormAt + 3);
  say("Still the radio.", true);
  assert.equal(interrupted, stormCut + 2);
  assert.equal(latest().queued, 1);
  say("Can you hear me?", true);
  assert.equal(latest().queued, 1);
  assert.equal(latest().busy, true);
  settle.resolve();
  await idle();
  assert.equal(requests.length, stormAt + 4);
  assert.match(requests.at(-1) ?? "", /"update":"Still the radio\."/u);
  assert.equal(latest().reply?.text, "A window.");
  assert.equal(latest().queued, 0);
  checked("Constant background speech cannot stop the work. It waits for the next step after two restarts");

  const unanswered = await turn("What color is this window?", { silent: true });
  assert.equal(unanswered.error, null);
  assert.equal(unanswered.reply?.text, "I got no answer from the model. Please say it again.");
  const answeredAgain = await turn("What color is this window?", { mode: "done", reply: "Gray." });
  assert.equal(answeredAgain.reply?.text, "Gray.");
  checked("A model that gives no answer gets a short reply without an error. The next request works");

  approvedAt = received.length;
  const teardown = Promise.withResolvers<void>();
  modelTeardown = teardown.promise;
  const beforeSlow = requests.length;
  const revisionsSlow = interrupted;
  plans.push({ hold: true }, { hold: true }, { mode: "done", reply: "Green." });
  say("Choose the green swatch.");
  await until("request", () => requests.length === beforeSlow + 1);
  await run(assistant.stop());
  assert.equal(interrupted, revisionsSlow + 1);
  assert.equal(latest().busy, false);
  say("Choose the yellow swatch.");
  await until("request", () => requests.length === beforeSlow + 2);
  say("Actually, choose green.", true);
  await idle();
  assert.equal(interrupted, revisionsSlow + 2);
  assert.equal(latest().reply?.text, "Green.");
  assert.equal(received.length, approvedAt);
  teardown.resolve();
  modelTeardown = Promise.resolve();
  checked("Stop and a correction do not wait until the model process of the old decision ends");

  assistant.command({ kind: "clear" });
  const markRequests = requests.length;
  const markFrames = screenshots;
  const selectedPoint = { raw: '["point",300,160]' };
  const pointed = await turn("Point at the Export button.", selectedPoint);
  assert.equal(pointed.error, null);
  assert.deepEqual(pointed.marks, [{ id: "pointer", kind: "pointer", x: 300, y: 250 }]);
  assert.match(requests.at(-1) ?? "", /Only locate/u);
  const localRing = await turn("Circle it in red.");
  const circle = localRing.marks.at(-1);
  assert.ok(circle);
  assert.deepEqual(circle, { id: circle.id, kind: "ring", color: "#ff423d", x: 300, y: 250 });
  assert.equal(screenshots, markFrames + 1);
  assert.equal(requests.length, markRequests + 1);
  const namedPointer = { id: "target", kind: "pointer", x: 880, y: 320, x2: 880, y2: 320 };
  const namedTarget = { mode: "done", title: "Export", marks: [namedPointer] };
  const namedArrow = await turn("Draw a yellow arrow pointing at Export.", namedTarget);
  assert.equal(namedArrow.error, null);
  const tip = namedArrow.marks.at(-1);
  assert.ok(tip);
  assert.equal(tip.kind, "arrow");
  assert.equal(tip.color, "#ffe34a");
  assert.equal(tip.x2, 880);
  assert.equal(tip.y2, 500);
  const combined = await turn("Point to Export and draw a circle around it.", selectedPoint);
  assert.deepEqual(
    combined.marks.slice(-2).map(({ kind, x, y }) => [kind, x, y]),
    [
      ["ring", 300, 250],
      ["pointer", 300, 250],
    ],
  );
  const nextAt = requests.length;
  const nextFrame = screenshots;
  await turn("Put a dot at my cursor.");
  assert.equal(requests.length, nextAt);
  assert.equal(screenshots, nextFrame);
  assert.equal(received.length, approvedAt);
  assert.ok(rawFrames.every((frame) => frame.every((byte) => byte === 0)));
  checked(
    "A small or structured decision locates one target. The overlay converts image pixels to the selected display. Follow-ups require no new picture.",
  );

  const missingLocation = await hold("Where should I click to export?", { mode: "ask", reply: "Which file?" });
  say("Left.");
  missingLocation();
  await idle();
  assert.equal(latest().reply?.text, "Which file?");
  assert.ok(!latest().marks.some((mark) => mark.kind === "pointer"));
  assert.equal(latest().queued, 0);
  plans.push(selectedPoint);
  say("Left.", true);
  await idle();
  assert.equal(latest().error, null);
  assert.equal(latest().reply, null);
  assert.equal(latest().marks.at(-1)?.kind, "pointer");
  assert.match(requests.at(-1) ?? "", /"request":"Where should I click to export\?"/u);
  assert.match(requests.at(-1) ?? "", /"question":"Which file\?","answer":"Left."/u);
  assert.equal(received.length, approvedAt);
  await turn("Draw a yellow arrow pointing at Export.", { mode: "ask", reply: "Which button?" });
  const answerArrow = await turn("The second one.", namedTarget);
  assert.equal(answerArrow.marks.at(-1)?.kind, "arrow");
  assert.equal(answerArrow.marks.at(-1)?.color, "#ffe34a");
  assert.equal(answerArrow.reply, null);
  await turn("Point to Export.", { mode: "ask", reply: "Which one?" });
  assert.ok((await rejectedTurn("Left.", send)).error);
  await turn("Point to Export.", { mode: "ask", reply: "Which one?" });
  const beforeSwitch = screenshots;
  switched = true;
  const wrongWindow = await turn("Right.");
  switched = false;
  assert.equal(wrongWindow.error, sourceText("error.computerUse.changed"));
  assert.equal(wrongWindow.reply, null);
  assert.equal(screenshots, beforeSwitch);
  for (const dismiss of [
    "Never mind.",
    "Uh uh. Never mind.",
    "Okay, okay, that's enough. Thank you.",
    "That's all, thanks.",
    "Hide your pointer.",
    "Clear drawings.",
    "Stop.",
  ]) {
    await turn("Point to Export.", { mode: "ask", reply: "Which one?" });
    const count: number = requests.length;
    say(dismiss, true);
    await idle();
    assert.equal(latest().reply, null);
    assert.equal(requests.length, count);
  }
  assert.equal(received.length, approvedAt);
  checked(
    "A fresh answer to a pointing question keeps the mark and color. It cannot issue input or follow a changed window.",
  );
  assistant.command({ kind: "clear" });
  for (const plan of [
    { ...namedTarget, ...send },
    { ...namedTarget, mode: "watch" },
    { ...namedTarget, clear: true },
    { ...namedTarget, marks: [namedPointer, namedPointer] },
    { ...namedTarget, marks: [{ ...namedPointer, kind: "ring" }] },
    { raw: '["done",300,160,"Choose Export"]' },
    { raw: '["point",300,160,"click"]' },
    { raw: '["point",1001,160]' },
    { raw: '["point",500,20]' },
  ]) {
    const bad = await rejectedTurn("Point out Export.", plan);
    assert.ok(bad.error, JSON.stringify(plan));
    assert.deepEqual(bad.marks, []);
    assert.equal(bad.confirmation, null);
  }
  assert.ok((await rejectedTurn("Describe this app.", selectedPoint)).error);
  assert.ok((await rejectedTurn("Draw arrows on the overlay.", { ...namedTarget, ...send })).error);
  assert.deepEqual(latest().marks, []);
  const many = await turn("Circle both buttons.", {
    mode: "done",
    marks: [
      { id: "a", kind: "ring", x: 100, y: 180 },
      { id: "b", kind: "ring", x: 350, y: 180 },
    ],
  });
  assert.equal(many.marks.length, 2);
  assert.match(requests.at(-1) ?? "", /"control":false/u);
  assistant.command({ kind: "clear" });
  assert.equal(received.length, approvedAt);
  checked(
    "A missing target clears the queue. Pointing rejects clicks, conflicting marks and invalid positions. Multiple circles cannot issue app input.",
  );
  const delayedRing = await hold("Circle Export.", namedTarget);
  say("Clear drawings.");
  delayedRing();
  await idle();
  assert.deepEqual(latest().marks, []);
  const delayedPointer = await hold("Point to Export and circle it.", selectedPoint);
  say("Hide your pointer.");
  delayedPointer();
  await idle();
  assert.deepEqual(
    latest().marks.map((mark) => mark.kind),
    ["ring"],
  );
  const delayedMany = await hold("Circle both buttons.", {
    mode: "done",
    marks: [{ id: "a", kind: "ring", x: 100, y: 180 }],
  });
  say("Clear drawings.");
  delayedMany();
  await idle();
  assert.deepEqual(latest().marks, []);
  const lateReply = await hold("Explain the two routes.", {
    mode: "done",
    reply: "Here are the two routes.",
    marks: [{ id: "route", kind: "line", x: 100, y: 160, x2: 350, y2: 200 }],
  });
  say("Clear drawings.");
  lateReply();
  await idle();
  assert.equal(latest().reply, null);
  assert.deepEqual(latest().marks, []);
  const latePointer = await hold("Find the title.", {
    mode: "done",
    marks: [namedPointer, { id: "title", kind: "ring", x: 880, y: 320 }],
  });
  say("Hide your pointer.");
  latePointer();
  await idle();
  assert.deepEqual(
    latest().marks.map((mark) => mark.kind),
    ["ring"],
  );
  say("Clear drawings.");
  assert.equal(received.length, approvedAt);
  checked("A late answer cannot restore drawings or a hidden pointer. Hiding the pointer keeps the ring.");
  const stalePoint = await hold("Show me where Export is.", namedTarget);
  say("Left.");
  switched = true;
  stalePoint();
  await idle();
  switched = false;
  assert.equal(latest().error, sourceText("error.computerUse.changed"));
  assert.equal(latest().queued, 0);
  assert.deepEqual(latest().marks, []);
  const revokedPoint = await hold("Point to Export.", selectedPoint);
  say("Down.");
  sharing = false;
  revokedPoint();
  await idle();
  assert.equal(latest().error, sourceText("error.computerUse.stoppedByUser"));
  assert.equal(latest().queued, 0);
  assert.deepEqual(latest().marks, []);
  sharing = true;
  const safeAt = screenshots;
  systemDialog = true;
  assert.equal((await turn("Circle Export.")).error, sourceText("error.computerUse.permissionRequest"));
  systemDialog = false;
  assert.equal(screenshots, safeAt);
  assert.equal(received.length, approvedAt);
  checked(
    "Window changes, access revocation and system permission requests block stale marks and discard later input.",
  );
  const stopAt = received.length;
  plans.push(
    actions("Move twice", { kind: "key", name: "left" }, { kind: "wait", ms: 3000 }, { kind: "key", name: "right" }),
  );
  say("Move left, wait and then right.");
  await until("action", () => received.length === stopAt + 1);
  say("Down.");
  assert.equal(latest().queued, 1);
  await run(assistant.stop());
  assert.equal(latest().queued, 0);
  assert.equal(received.length, stopAt + 1);
  assert.equal(driver.active(), false);
  assert.equal(tap.sessions().length, 0);
  checked("Stop during a batch prevents the next input and discards queued requests");

  const revoke = await hold("Check for a small circle.", selected);
  say("Down.");
  sharing = false;
  revoke();
  await idle();
  assert.equal(latest().queued, 0);
  assert.equal(received.length, stopAt + 1);
  sharing = true;
  const beforeLocal = requests.length;
  const beforeFrames = screenshots;
  const keyAt = received.length;
  for (const command of ["Next tab.", "Switch to the previous tab.", "Zoom in.", "Zoom out.", "Reset zoom.", "Undo."]) {
    assert.equal((await turn(command)).error, null, command);
  }
  const modifier = process.platform === "darwin" ? "cmd" : "ctrl";
  assert.deepEqual(
    received.slice(keyAt).map(({ name, args }) => [name, args.key, args.modifiers]),
    [
      ["press_key", "tab", ["ctrl"]],
      ["press_key", "tab", ["ctrl", "shift"]],
      ["press_key", "=", [modifier]],
      ["press_key", "-", [modifier]],
      ["press_key", "0", [modifier]],
      ["press_key", "z", [modifier]],
    ],
  );
  cursor = { x: -1280, y: 768 };
  assert.equal((await turn("Please scroll down by 6 lines.")).error, null);
  const scroll = received.at(-1);
  assert.equal(scroll?.name, "scroll");
  assert.equal(scroll.args.direction, "down");
  assert.equal(scroll.args.amount, 6);
  const scrollReads = widthReads;
  cursor = { x: 10, y: 10 };
  await turn("Scroll left a little.");
  assert.equal(widthReads, scrollReads);
  assert.equal(received.at(-1)?.args.direction, "left");
  assert.equal(received.at(-1)?.args.amount, 1);
  assert.equal(received.at(-1)?.args.x, 600);
  moved = true;
  assert.equal((await turn("Scroll right.")).error, null);
  assert.equal(widthReads, scrollReads + 1);
  assert.equal((await turn("Undo.")).error, null);
  assert.equal((await turn("Scroll up.")).error, null);
  assert.equal(widthReads, scrollReads + 2);
  moved = false;
  checked("A second scroll reuses the width. A window move or another action forces a fresh read.");
  controls = [{ name: "Search" }];
  const beforeOutline = received.length;
  const oval = (await turn("Draw an ellipse around the Search button on the overlay. Do not click.")).marks.at(-1);
  assert.ok(oval && oval.kind === "ellipse" && oval.x2 && oval.y2);
  assert.ok(oval.x < 556.25 && oval.x2 > 643.75 && oval.y < 488.29 && oval.y2 > 574.21);
  const frame = (await turn("Put a blue box around the Search button on the screen.")).marks.at(-1);
  assert.ok(frame && frame.kind === "box" && frame.color === "#63b8ff");
  assert.equal(received.length, beforeOutline);
  say("Clear drawings.");
  checked("Use the checked button bounds for overlay outlines. A mark sends no mouse input.");
  const searchPoint = await turn("Point at the Search button.");
  assert.ok(searchPoint.marks.some((m) => m.kind === "pointer" && m.x === 600 && m.y === 531.25));
  const readAt = version;
  const lookedUp = cursorLookups;
  const firstPreview = previews.length;
  await turn("Click the Search button.");
  assert.equal(version, readAt + 2);
  assert.deepEqual(previews.slice(firstPreview), [{ x: 600, y: 531.25 }, null]);
  const press = received.at(-1);
  assert.equal(press?.name, "click");
  assert.equal(press.args.action, "press");
  assert.equal(press.args.element_token, `s${version.toString(16).padStart(8, "0")}:1`);
  assert.equal(press.args.ui_tree_revision, version);
  assert.equal(press.args.x, undefined);
  assert.equal(cursorLookups, lookedUp);
  const targetCursor = tap.sessions().find((item) => item.pointer?.tool === "click")?.pointer;
  assert.ok(targetCursor?.rapid);
  assert.deepEqual([targetCursor.x, targetCursor.y, targetCursor.screenshotWidth], [864, 464, 1440]);
  assert.equal(requests.length, beforeLocal);
  assert.equal(screenshots, beforeFrames);
  checked(
    "Local tabs, zoom, undo, scroll, point and Search work without a screenshot or a model decision. A fresh token selects Search.",
  );

  controls = [{ name: "Search" }, { name: "Preview", offset: 200 }];
  const localStart = received.length;
  assert.equal((await turn("Click Preview, then click Search.")).error, null);
  assert.deepEqual(
    received.slice(localStart).map(({ args }) => String(args.element_token).split(":")[1]),
    ["2", "1"],
  );
  assert.equal(requests.length, beforeLocal);
  assert.equal(screenshots, beforeFrames);
  controls = [{ name: "Search" }, { name: "Preview", offset: 200 }];
  events.once("action", () => {
    controls = [
      { name: "Search", offset: 36 },
      { name: "Preview", offset: 200 },
    ];
  });
  const staleBatch = await turn("Click Preview, then click Search.", lookAgain);
  assert.equal(staleBatch.error, null);
  lookedAgain();
  assert.equal(received.length, localStart + 3);
  controls = [{ name: "Search" }, { name: "Send", offset: 200 }];
  await turn("Click Search, then click Send.", { mode: "ask", reply: "Which message?" });
  assert.equal(received.length, localStart + 3);
  checked(
    "A sequence only uses known local controls. A moved second button stops the sequence. A mixed request sends no partial input.",
  );
  controls = [{ name: "Search" }];
  nextControls = [{ name: "Search", offset: 20 }];
  const changedOutline = await turn("Draw a box around the Search button on the overlay.");
  assert.equal(changedOutline.error, null);
  assert.ok(changedOutline.marks.some((mark) => mark.kind === "box"));
  controls = [{ name: "Search" }, { name: "Search", offset: 200 }];
  const ambiguous = await turn("Draw a box around the Search button on the overlay.", {
    mode: "ask",
    reply: "Which Search button?",
  });
  assert.equal(ambiguous.reply?.text, "Which Search button?");
  assert.equal(received.length, localStart + 3);
  checked("A moved button blocks the outline. Two matching buttons need a choice. Neither sends input.");
  const atlas = { raw: '["done",600,340,"Choose Atlas"]' };
  controls = [{ name: "Atlas" }, { name: "Atlas", offset: 200 }];
  const repeatedName = await turn("Click Atlas.", atlas);
  assert.equal(repeatedName.error, null);
  assert.equal(received.length, localStart + 4);
  assert.match(String(received.at(-1)?.args.element_token), /:1$/u);
  checked("The model can click one of two buttons with the same name. Glide presses the button at that position.");
  controls = [{ name: "Atlas" }];
  const pressed = received.length;
  controls = [{ name: "Atlas" }];
  const releaseButton = await hold("Click Atlas.", atlas);
  assert.deepEqual(previews.at(-1), { x: 600, y: 531.25 });
  assert.equal(received.length, pressed);
  controls = [{ name: "Atlas", offset: 20 }];
  say("Undo.");
  plans.push(lookAgain);
  releaseButton();
  await idle();
  assert.equal(latest().error, null);
  lookedAgain();
  assert.equal(received.length, pressed);
  assert.equal(latest().queued, 0);
  assert.equal(previews.at(-1), null);
  controls = [{ name: "Atlas" }];
  const releasePreview = await hold("Click Atlas.", atlas);
  assert.ok(previews.at(-1));
  await run(assistant.stop());
  assert.equal(previews.at(-1), null);
  releasePreview();
  assert.equal(received.length, pressed);
  checked(
    "The pointer appears before the model replies. Stop clears it. A moved button cancels the click and the queue.",
  );
  for (const rows of [[{ name: "Atlas", disabled: true }], [{ name: "Atlas", offset: 200 }]]) {
    controls = rows;
    assert.equal((await turn("Click Atlas.", atlas, lookAgain)).error, null);
    lookedAgain();
    assert.equal(received.length, pressed);
  }
  controls = [{ name: "Atlas" }, { name: "Birch" }];
  assert.equal((await turn("Click Atlas.", atlas, lookAgain)).error, null);
  lookedAgain();
  assert.equal(received.length, pressed);
  controls = [{ name: "Search" }, { name: "Delete" }];
  await turn("Click Search.", { mode: "ask", reply: "Which button?" });
  assert.equal(received.length, pressed);
  controls = [{ name: "Delete" }];
  const hidden = await turn("Click the red button.", atlas);
  assert.match(hidden.confirmation?.text ?? "", /Delete/u);
  say("No.", true);
  assert.equal(latest().confirmation, null);
  assert.equal(received.length, pressed);
  checked("Overlapping native targets stop before input. A Delete button under a click is named and needs approval.");
  controls = [{ name: "Search" }];
  truncated = true;
  await turn("Click Search.", { mode: "ask", reply: "Which Search button?" });
  truncated = false;
  assert.equal(received.length, pressed);
  controls = [{ name: "Send" }];
  const pendingPress = (await turn("Send the draft.", send)).confirmation;
  assert.ok(pendingPress);
  assert.equal(received.length, pressed);
  controls = [{ name: "Send", disabled: true }];
  plans.push({ mode: "done", reply: "Send is off now. Nothing was sent." });
  assistant.command({ kind: "accept", requestId: pendingPress.requestId });
  await idle();
  assert.equal(latest().error, null);
  lookedAgain();
  assert.equal(received.length, pressed);
  checked("Disabled, mismatched and truncated controls do not trigger a click. Approval rechecks Send.");
  controls = [];
  sharing = false;
  await turn("Undo.", { mode: "ask", reply: "Please share the screen." });
  sharing = true;
  await turn("Scroll down if you see the page.", { mode: "ask", reply: "Which page?" });
  assert.equal(received.length, pressed);
  checked("A conditional instruction and a request without screen access cannot use shortcuts.");
  controls = [{ name: "Birch" }, { name: "Atlas", offset: 200 }];
  const choicesAt = received.length;
  const choose = (clicks: number[]) => ({ mode: "done", clicks, summary: "Select both buttons." });
  for (const invalid of [[1], [1, 1], [0, 2], [1.5, 2], [1, 3], [1, 2]]) {
    const result = await rejectedTurn("Click Atlas, then Birch.", choose(invalid));
    assert.ok(result.error);
    assert.equal(received.length, choicesAt);
  }
  const choice = await turn("Click two buttons in alphabetical order.", choose([2, 1]));
  assert.equal(choice.error, null);
  assert.match(requests.at(-1) ?? "", /"buttons":\[\{"id":1,"x":600,"y":340\},\{"id":2,"x":725,"y":340\}\]/u);
  const lastLine = requests.at(-1)?.split("\n").at(-1);
  assert.ok(lastLine);
  const offered = parseAnswerLine(lastLine);
  assert.ok(isDynamicRecord(offered));
  assert.doesNotMatch(JSON.stringify(offered.buttons), /Atlas|Birch|s0000/iu);
  assert.deepEqual(
    received.slice(choicesAt).map((call) => String(call.args.element_token).split(":")[1]),
    ["2", "1"],
  );
  checked(
    "A short model selection uses only the offered positions and the requested order. The client rejects missing, repeated and wrong choices.",
  );
  controls = [];
  if (process.platform === "darwin") {
    const modified = actions("Select the second shape with Shift.", {
      kind: "click",
      modifier: "shift",
      x: 400,
      y: 220,
    });
    const started = received.length;
    const selected = await turn("Select the second shape with Shift.", modified);
    assert.equal(selected.confirmation, null);
    assert.equal(selected.error, null);
    assert.equal(received.length, started + 1);
    assert.equal(received.at(-1)?.args.delivery_mode, "foreground");
    assert.deepEqual(received.at(-1)?.args.modifier, ["shift"]);
    const drag = actions("Move the shape.", { kind: "drag", x: 300, y: 220, x2: 540, y2: 330 });
    dragRejected = true;
    const rejectedAt = screenshots;
    const alternative = await turn(
      "Move this shape.",
      drag,
      actions("Use the alignment menu.", { kind: "menu", path: ["Arrange", "Align"] }),
    );
    assert.equal(alternative.error, null);
    assert.equal(dragRejected, false);
    assert.equal(screenshots, rejectedAt + 2);
    assert.match(requests.at(-1) ?? "", /refused the first drag/u);
    assert.equal(received.length, started + 2);
    assert.equal(received.at(-1)?.name, "invoke_menu");
    dragRejected = true;
    const blocked = await turn("Move this shape.", drag, drag);
    assert.equal(blocked.error, sourceText("error.computerUse.backgroundDrag"));
    assert.equal(received.length, started + 2);
    checked(
      "A refused drag permits a different method on a fresh screen. Repeated drags stop. A modified click needs no approval.",
    );
  }
  const askStart = received.length;
  const clarifySide = await turn("Put a caption on the photo.", {
    mode: "ask",
    reply: "Which side?",
    memory: "Add the caption to the photo after choosing the side.",
  });
  assert.equal(clarifySide.reply?.text, "Which side?");
  plans.push({ mode: "ignore" });
  say("Unrelated background speech.", true);
  await idle();
  plans.push({ mode: "ask", reply: "What color?" });
  say("Left.", true);
  await idle();
  assert.match(requests.at(-1) ?? "", /Which side/u);
  assert.match(requests.at(-1) ?? "", /Add the caption/u);
  assert.doesNotMatch(requests.at(-1) ?? "", /Unrelated background speech/u);
  assert.match(requests.at(-1) ?? "", /"pendingRequest":"Put a caption on the photo\."/u);
  await turn("Make it blue.", { mode: "done", reply: "Blue on the left." });
  assert.match(requests.at(-1) ?? "", /What color/u);
  assert.equal(latest().reply?.text, "Blue on the left.");
  assert.equal(received.length, askStart);
  checked("A short answer continues the task instead of pressing an arrow or restyling the reply.");
  await turn("Fill in the search field.", { mode: "ask", reply: "What should I enter?" });
  const entered = await turn(
    "Blue folders.",
    actions("Enter the search text.", { kind: "type", text: "Blue folders" }),
  );
  assert.equal(entered.error, null);
  assert.equal(entered.reply, null);
  assert.equal(received.at(-1)?.args.text, "Blue folders");
  checked("A completed action clears the old question. Ignored speech stays out of later requests.");
  const inputStart = received.length;
  const region = { x: 210, y: 192, x2: 480, y2: 325 };
  const write = {
    ...actions("Fill in the search field.", { kind: "type", text: "paper" }),
    check: region,
    reply: "The field contains paper.",
  };
  fixedFrame = 71;
  events.once("action", () => {
    fixedFrame = 72;
  });
  const written = await turn(
    "Search for paper.",
    { ...write, mode: "continue", nextMs: 0 },
    { mode: "done", reply: "There are two results." },
  );
  assert.equal(written.error, null);
  assert.equal(written.reply?.text, "There are two results.");
  assert.match(requests.at(-1) ?? "", /App: Sketch\. Visible change detected/u);
  assert.equal(received.length, inputStart + 1);
  const oldStates = states.length;
  const unchanged = await turn("Enter paper again.", write, {
    mode: "ask",
    reply: "I cannot see the change. Check the field?",
  });
  assert.equal(unchanged.error, null);
  assert.equal(unchanged.reply?.text, "I cannot see the change. Check the field?");
  assert.ok(states.slice(oldStates).every((state) => state.reply?.text !== write.reply));
  assert.equal(received.length, inputStart + 2);
  assert.match(requests.at(-1) ?? "", /"control":false/u);
  assert.match(requests.at(-1) ?? "", /did not visibly change/u);
  const replay = await turn("Fill in the filter.", write, write);
  assert.equal(replay.error, sourceText("error.computerUse.limit"));
  assert.notEqual(replay.reply?.text, write.reply);
  assert.equal(received.length, inputStart + 3);
  checked(
    "A result check uses new pixels. An unchanged field gets one read-only inspection without a success message or duplicate input.",
  );
  const line = { kind: "line", x: 310, y: 380, x2: 390, y2: 330 };
  const drawing = (items: unknown[], tools: DynamicRecord = { line: "p" }) => ({
    mode: "done",
    summary: "Connect the labels.",
    edits: { tools, items },
  });
  const corners = Array.from({ length: 12 }, (_, i) => [
    Math.round(320 + 65 * Math.cos((i * Math.PI) / 6)),
    Math.round(320 + 65 * Math.sin((i * Math.PI) / 6)),
  ]);
  const startOutline = received.length;
  events.once("action", () => {
    fixedFrame = 74;
  });
  const outline = await turn(
    "Draw a circle on the open chart.",
    drawing([{ kind: "path", points: [...corners, corners[0]] }]),
  );
  assert.equal(outline.error, null);
  assert.equal(received.slice(startOutline).filter((item) => item.name === "drag").length, 12);
  const modelCount = requests.length;
  await turn("Press left.");
  assert.equal(requests.length, modelCount);
  assert.equal(received.at(-1)?.args.key, "left");
  checked(
    "A path with twelve corners can close at its first point. An explicit arrow command still runs locally after an edit.",
  );
  const rowStart = received.length;
  events.once("action", () => {
    fixedFrame = 75;
  });
  const shortEdits = await turn(
    "Add a path, line and caption to the chart.",
    drawing(
      [
        [
          "path",
          [
            [220, 350],
            [270, 350],
            [290, 380],
          ],
        ],
        ["line", 310, 380, 390, 330],
        ["label", 350, 415, "Frost"],
      ],
      { line: "p", text: "n" },
    ),
  );
  assert.equal(shortEdits.error, null);
  const editable = received.slice(rowStart);
  assert.equal(editable.filter(({ name }) => name === "click").length, 1);
  assert.equal(editable.filter(({ name }) => name === "drag").length, 3);
  assert.deepEqual(
    editable.filter(({ name }) => name === "type_text").map(({ args }) => args.text),
    ["Frost"],
  );
  const editPrompt = requests.at(-1) ?? "";
  for (const provider of ["codex", "claude"] as const)
    assert.match(screenAssistantPrompt(provider, editPrompt), /\[kind,x,y,text\] for a label/u);
  checked(
    "A short edit batch draws a path, line and label in the document. Codex and Claude get the short edit format.",
  );
  for (const [length, segments] of [
    [240, 16],
    [140, 16],
    [100, 16],
    [66, 14],
    [56, 12],
    [48, 10],
    [40, 8],
    [32, 6],
    [26, 4],
  ] as const) {
    const roundStart: number = received.length;
    events.once("action", () => {
      fixedFrame = (fixedFrame ?? 0) + 1;
    });
    const round = await turn(
      "Draw a ring on the chart.",
      drawing([{ kind: "ellipse", x: 300, y: 320, x2: 300 + length, y2: 320 + length }]),
    );
    assert.equal(round.error, null);
    const sides = received.slice(roundStart).filter(({ name }) => name === "drag");
    assert.equal(sides.length, segments);
  }
  const shapeTools = { line: "p", rectangle: "r", diamond: "d", ellipse: "o" };
  const box = { x: 300, y: 320, x2: 400, y2: 420 };
  const shapesStart = received.length;
  events.once("action", () => {
    fixedFrame = (fixedFrame ?? 0) + 1;
  });
  const native = await turn(
    "Draw a box, a diamond and a ring on the chart.",
    drawing(
      ["rectangle", "diamond", "ellipse"].map((kind) => ({ kind, ...box })),
      shapeTools,
    ),
  );
  assert.equal(native.error, null);
  const nativeInputs = received.slice(shapesStart);
  assert.deepEqual(
    nativeInputs.map(({ name, args }) => args.key ?? name),
    ["escape", "r", "drag", "escape", "d", "drag", "escape", "o", "drag", "escape"],
  );
  const shapeDrags = nativeInputs.filter(({ name }) => name === "drag");
  assert.equal(new Set(shapeDrags.map(({ args }) => JSON.stringify(args))).size, 1);
  assert.ok(shapeDrags.every(({ args }) => args.duration_ms === 60 && args.steps === 5));
  checked("With a shortcut for a shape, Glide draws the shape with one short drag from corner to corner.");
  const twelveStart = received.length;
  events.once("action", () => {
    fixedFrame = (fixedFrame ?? 0) + 1;
  });
  const twelve = await turn(
    "Draw a row of twelve boxes on the chart.",
    drawing(
      Array.from({ length: 12 }, (_, i) => ({ ...box, kind: "rectangle", x: 220 + 30 * i, x2: 270 + 30 * i })),
      shapeTools,
    ),
  );
  assert.equal(twelve.error, null);
  assert.equal(received.slice(twelveStart).filter(({ name }) => name === "drag").length, 12);
  checked("One step can draw twelve items.");
  const drawnFrame = fixedFrame ?? 0;
  const pressesOf = (from: number) => received.slice(from).filter(({ args }) => args.key === "z").length;
  const undoFrames = [drawnFrame + 1, drawnFrame + 2, drawnFrame - 1];
  const undoNext = () => {
    fixedFrame = undoFrames.shift();
    if (undoFrames.length) events.once("action", undoNext);
  };
  events.once("action", undoNext);
  const undoStart = received.length;
  const undoRequests = requests.length;
  assert.equal((await turn("Undo that.")).error, null);
  assert.equal(pressesOf(undoStart), 3);
  assert.equal(requests.length, undoRequests);
  assert.equal((await turn("Undo.")).error, null);
  assert.equal(pressesOf(undoStart), 4);
  fixedFrame = drawnFrame + 3;
  events.once("action", () => {
    fixedFrame = drawnFrame + 4;
  });
  assert.equal(
    (await turn("Draw a box on the chart.", drawing([{ ...box, kind: "rectangle" }], shapeTools))).error,
    null,
  );
  const stuckStart = received.length;
  assert.equal((await turn("Undo that.", { mode: "done", reply: "It is still there." })).error, null);
  assert.equal(pressesOf(stuckStart), 1);
  assert.match(requests.at(-1) ?? "", /used Undo to remove its last drawing: Connect the labels\./u);
  checked(
    "Undo directly after a drawing presses Undo until the drawing is gone. The next Undo is one step. An Undo without effect goes to the model.",
  );
  const cutStart = received.length;
  const cutRequests = requests.length;
  const cutFrame = (fixedFrame ?? 0) + 1;
  fixedFrame = cutFrame;
  events.once("action", () => {
    fixedFrame = cutFrame + 1;
  });
  plans.push({ ...drawing([{ ...box, kind: "rectangle" }], shapeTools), mode: "continue", nextMs: 0 }, { hold: true });
  say("Draw a box on the chart.", true);
  await until("request", () => requests.length === cutRequests + 2);
  const cutPresses = received.length;
  events.once("action", () => {
    fixedFrame = cutFrame;
  });
  say("Undo that.", true);
  await idle();
  assert.equal(latest().error, null);
  assert.equal(pressesOf(cutPresses), 1);
  assert.equal(requests.length, cutRequests + 2);
  assert.ok(received.slice(cutStart, cutPresses).some(({ name }) => name === "drag"));
  checked("A spoken Undo during the work stops the work and removes the drawing at once.");
  const drawingApp = target.app_name;
  target.app_name = "Google Chrome";
  controls = [{ name: "Undo" }];
  fixedFrame = drawnFrame + 5;
  events.once("action", () => {
    fixedFrame = drawnFrame + 6;
  });
  const lowBox = { ...box, kind: "rectangle", y: 480, y2: 560 };
  assert.equal(
    (await turn("Draw two boxes on the chart.", drawing([{ ...box, kind: "rectangle" }, lowBox], shapeTools))).error,
    null,
  );
  const emptyStart = received.length;
  const emptyRequests = requests.length;
  events.once("action", () => {
    fixedFrame = drawnFrame + 7;
    events.once("action", () => {
      fixedFrame = drawnFrame + 5;
      lowerFrame = drawnFrame + 8;
      controls = [{ name: "Undo", disabled: true }];
    });
  });
  assert.equal((await turn("Undo that.")).error, null);
  assert.equal(received.slice(emptyStart).filter(({ name }) => name === "click").length, 2);
  assert.equal(requests.length, emptyRequests);
  lowerFrame = undefined;
  controls = [];
  target.app_name = drawingApp;
  checked("A disabled Undo button after the removal of a drawing ends the work without a model decision.");
  const blankStart = received.length;
  const blankRequests = requests.length;
  events.once("action", () => {
    fixedFrame = (fixedFrame ?? 0) + 1;
  });
  const blank = await turn(
    "Write a name on the chart.",
    drawing(
      [
        { kind: "label", x: 350, y: 370, text: "" },
        { kind: "label", x: 350, y: 370, text: "Start" },
      ],
      { text: "t" },
    ),
  );
  assert.equal(blank.error, null);
  assert.equal(requests.length, blankRequests + 1);
  assert.deepEqual(
    received.slice(blankStart).flatMap(({ name, args }) => (name === "type_text" ? [args.text] : [])),
    ["Start"],
  );
  checked("A label without text does not make Glide ask the model again.");
  const plainLines = [
    { kind: "line", x: 300, y: 320, x2: 400, y2: 320 },
    { kind: "line", x: 400, y: 320, x2: 400, y2: 420 },
    { kind: "line", x: 400, y: 420, x2: 300, y2: 420 },
  ];
  const uncoverSoon = () => {
    let looks = 0;
    const look = () => {
      if (++looks < 3) return;
      events.off("windows", look);
      switched = false;
    };
    events.on("windows", look);
  };
  const coverAfterDrag = (uncover: boolean) => {
    const covered = () => {
      if (received.at(-1)?.name !== "drag") return;
      events.off("action", covered);
      fixedFrame = (fixedFrame ?? 0) + 1;
      switched = true;
      if (uncover) uncoverSoon();
    };
    events.on("action", covered);
  };
  const drags = (from: number) => received.slice(from).filter(({ name }) => name === "drag").length;
  const briefStart = received.length;
  const briefRequests = requests.length;
  coverAfterDrag(true);
  const uncovered = await turn("Draw three sides on the chart.", drawing(plainLines));
  assert.equal(uncovered.error, null);
  assert.equal(drags(briefStart), 3);
  assert.equal(requests.length, briefRequests + 1);
  const earlyStart = received.length;
  const earlyRequests = requests.length;
  events.once("request", () => {
    switched = true;
    uncoverSoon();
  });
  events.once("action", () => {
    fixedFrame = (fixedFrame ?? 0) + 1;
  });
  const early = await turn("Draw three more sides on the chart.", drawing(plainLines));
  assert.equal(early.error, null);
  assert.equal(drags(earlyStart), 3);
  assert.equal(requests.length, earlyRequests + 1);
  const lostStart = received.length;
  const lostRequests = requests.length;
  coverAfterDrag(false);
  plans.push(drawing(plainLines), { mode: "ask", reply: "Two sides are missing. Should I draw them?" });
  say("Draw three sides on the chart again.");
  await idle();
  switched = false;
  assert.equal(latest().error, null);
  assert.equal(drags(lostStart), 1);
  assert.equal(requests.length, lostRequests + 2);
  assert.match(requests.at(-1) ?? "", /Not drawn yet[^\n]*\[\[400,320,400,420\],\[400,420,300,420\]\]/u);
  checked(
    "A drawing continues after another window covers the app for a moment, also before the first line. If the window stays, the model gets the missing lines.",
  );
  coverAfterDrag(false);
  plans.push(
    drawing([plainLines[0], { kind: "ellipse", ...box }, { kind: "rectangle", ...box }], {
      line: "p",
      ellipse: "o",
    }),
    { mode: "ask", reply: "Two shapes are missing. Should I draw them?" },
  );
  say("Draw a line, a ring and a box on the chart.");
  await idle();
  switched = false;
  assert.match(requests.at(-1) ?? "", /shapes \[kind,x,y,x2,y2\] \[\[\\*"ellipse\\*",300,320,400,420\]\]/u);
  assert.match(requests.at(-1) ?? "", /lines \[x,y,x2,y2\] \[\[300,320,400,320\],\[400,320,400,420\]/u);
  coverAfterDrag(false);
  events.once("request", () => {
    events.once("request", () => {
      switched = false;
    });
  });
  plans.push(
    drawing(plainLines),
    { mode: "continue", summary: "Close a menu.", actions: [{ kind: "key", name: "escape" }], nextMs: 0 },
    { mode: "ask", reply: "Two sides are still missing. Should I draw them?" },
  );
  say("Draw three sides on the chart and wait.");
  await idle();
  switched = false;
  assert.equal(latest().error, null);
  assert.match(requests.at(-1) ?? "", /Not drawn yet[^\n]*\[\[400,320,400,420\],\[400,420,300,420\]\]/u);
  checked(
    "If a drawing stops, the model gets the missing shapes apart from the missing lines, also after another step.",
  );
  const raised = (from: number) => received.slice(from).filter(({ name }) => name === "bring_to_front").length;
  behind = true;
  raises = true;
  const raiseStart = received.length;
  const raiseRequests = requests.length;
  coverAfterDrag(false);
  const back = await turn("Draw three sides on the chart, please.", drawing(plainLines));
  assert.equal(back.error, null);
  assert.equal(drags(raiseStart), 3);
  assert.equal(raised(raiseStart), 1);
  assert.equal(requests.length, raiseRequests + 1);
  const labelStart = received.length;
  const labelRequests = requests.length;
  const coverLabel = () => {
    if (received.at(-1)?.name !== "click") return;
    events.off("action", coverLabel);
    fixedFrame = (fixedFrame ?? 0) + 1;
    switched = true;
  };
  events.on("action", coverLabel);
  const labelled = await turn(
    "Draw one side with a name on the chart.",
    drawing([plainLines[0], { kind: "label", x: 350, y: 370, text: "Start" }], { line: "l", text: "t" }),
  );
  assert.equal(labelled.error, null);
  assert.equal(drags(labelStart), 1);
  assert.equal(raised(labelStart), 1);
  assert.equal(requests.length, labelRequests + 1);
  assert.deepEqual(
    received
      .slice(labelStart)
      .filter(({ name }) => name !== "drag")
      .map(({ name, args }) => args.key ?? args.text ?? name),
    ["escape", "l", "escape", "t", "click", "bring_to_front", "escape", "t", "click", "Start", "escape", "escape"],
  );
  checked("If a window covers a drawing before Glide types a label, Glide starts that label again and loses no text.");
  const twiceStart = received.length;
  let covers = 0;
  const coverEachDrag = () => {
    if (received.at(-1)?.name !== "drag" || ++covers > 2) return;
    fixedFrame = (fixedFrame ?? 0) + 1;
    switched = true;
  };
  events.on("action", coverEachDrag);
  plans.push(drawing(plainLines), { mode: "ask", reply: "One side is missing. Should I draw it?" });
  say("Draw three sides on the chart once more.");
  await idle();
  events.off("action", coverEachDrag);
  switched = false;
  assert.equal(drags(twiceStart), 2);
  assert.equal(raised(twiceStart), 1);
  otherAppInFront = true;
  const clickStart = received.length;
  const clickRequests = requests.length;
  const openGate = await hold("Click the chart.", actions("Click the chart.", { kind: "click", x: 400, y: 220 }));
  switched = true;
  openGate();
  await idle();
  assert.equal(latest().error, null);
  assert.deepEqual(
    received.slice(clickStart).map(({ name, args }) => [name, args.pid, args.window_id]),
    [
      ["bring_to_front", target.pid, target.window_id],
      ["click", target.pid, target.window_id],
    ],
  );
  assert.equal(requests.length, clickRequests + 1);
  const openedStart = received.length;
  events.once("action", () => {
    switched = true;
  });
  await turn(
    "Click the chart and its legend.",
    {
      ...actions("Click the legend.", { kind: "click", x: 400, y: 220 }, { kind: "click", x: 500, y: 260 }),
      mode: "continue",
      nextMs: 0,
    },
    lookAgain,
  );
  switched = false;
  otherAppInFront = false;
  assert.deepEqual(
    received.slice(openedStart).map(({ name }) => name),
    ["click"],
  );
  checked(
    "If another app covers the window before a click, Glide brings the window back once and does the same click. It does not hide an app that its own click opened.",
  );
  const openedPage = async (front: string, comesForward: boolean) => {
    const inputs: FixtureInput[] = [];
    const browser = { pid: 5100, app_name: "Firefox", window_id: 51, bounds: display };
    const other = { pid: 5200, app_name: front, window_id: 52, bounds: display, title: "Other window" };
    let opened = false;
    const desktop = fixtureDesktop({
      inputs,
      windowWidth: () => Effect.die("Unexpected coordinate input."),
      windowElements: () => Effect.die("Unexpected element read."),
      windows: () =>
        Effect.sync(() => {
          const browserInFront = (opened && comesForward) || inputs.length > 0;
          return {
            windows: [
              { ...browser, title: opened ? "New page" : "Old page", z_index: browserInFront ? 3 : 1 },
              { ...other, z_index: 2 },
            ],
          };
        }),
      display,
      nativeButtons: () => false,
      permitted: () => true,
      openPage: () =>
        Effect.sync(() => {
          opened = true;
        }),
      linkBrowser: () => "Firefox",
    });
    await run(desktop.perform({ kind: "open", url: "https://example.com" }, null));
    assert.ok(opened);
    return inputs.map(({ tool, args }) => [tool, args.pid, args.window_id]);
  };
  const [stayedBehind, cameForward, behindPassword] = await Promise.all([
    openedPage("Other app", false),
    openedPage("Other app", true),
    openedPage("1Password", false),
  ]);
  assert.deepEqual(stayedBehind, [["bring_to_front", 5100, 51]]);
  assert.deepEqual(cameForward, []);
  assert.deepEqual(behindPassword, []);
  checked(
    "After Glide opens a page, it waits for the browser. It brings a browser that stays behind another app to the front once, but not over a password manager.",
  );
  const twoDisplays = async (raiseWorks: boolean, windowHere: boolean) => {
    const inputs: FixtureInput[] = [];
    const elsewhere = { ...display, x: display.x + display.width };
    const pages: string[] = [];
    let raisedHere = false;
    const desktop = fixtureDesktop({
      inputs,
      windowWidth: () => Effect.die("Unexpected coordinate input."),
      windowElements: () => Effect.die("Unexpected element read."),
      windows: () =>
        Effect.sync(() => {
          raisedHere = raiseWorks && inputs.length > 0;
          const title = (at: string) => (pages.includes(at) ? "New page" : `Old page ${at}`);
          const browser = { pid: 5100, app_name: "Firefox" };
          return {
            windows: [
              { ...browser, window_id: 53, bounds: elsewhere, title: title("elsewhere"), z_index: 3 },
              { pid: 5200, app_name: "Other app", window_id: 52, bounds: display, title: "Other", z_index: 2 },
              ...(windowHere
                ? [{ ...browser, window_id: 51, bounds: display, title: title("here"), z_index: raisedHere ? 4 : 1 }]
                : []),
            ],
          };
        }),
      display,
      nativeButtons: () => false,
      permitted: () => true,
      openPage: () =>
        Effect.sync(() => {
          pages.push(raisedHere ? "here" : "elsewhere");
        }),
      linkBrowser: () => "Firefox",
    });
    await run(desktop.perform({ kind: "open", url: "https://example.com" }, null));
    return { pages, raises: inputs.map(({ args }) => args.window_id), otherDisplay: desktop.pageOnOtherDisplay };
  };
  const [chosen, stuck, onlyElsewhere] = await Promise.all([
    twoDisplays(true, true),
    twoDisplays(false, true),
    twoDisplays(true, false),
  ]);
  assert.deepEqual(chosen, { pages: ["here"], raises: [51], otherDisplay: false });
  assert.deepEqual(stuck, { pages: ["elsewhere"], raises: [51], otherDisplay: true });
  assert.deepEqual(onlyElsewhere, { pages: ["elsewhere"], raises: [], otherDisplay: true });
  checked(
    "With browser windows on two displays, Glide opens a page in the window on its own display. If the page still opens on the other display, Glide knows it.",
  );
  const passwordStart = received.length;
  const passwordCover = () => {
    if (received.at(-1)?.name !== "drag") return;
    events.off("action", passwordCover);
    fixedFrame = (fixedFrame ?? 0) + 1;
    switched = true;
    passwordInFront = true;
  };
  events.on("action", passwordCover);
  plans.push(drawing(plainLines), { mode: "ask", reply: "Two sides are missing. Should I draw them now?" });
  say("Draw three sides on the chart one last time.");
  await idle();
  switched = false;
  passwordInFront = false;
  behind = false;
  raises = false;
  assert.equal(drags(passwordStart), 1);
  assert.equal(raised(passwordStart), 0);
  checked(
    "If another window stays in front of a drawing, Glide brings the app back once and continues the same plan. It does not do this two times, or when a password app is in front.",
  );
  const longStart = received.length;
  events.once("action", () => {
    fixedFrame = (fixedFrame ?? 0) + 1;
  });
  const long = await turn(
    "Draw a row of rings on the chart.",
    drawing(
      Array.from({ length: 6 }, (_, i) => ({ kind: "ellipse", x: 220 + 60 * i, y: 320, x2: 320 + 60 * i, y2: 420 })),
    ),
  );
  assert.equal(long.error, null);
  assert.equal(received.slice(longStart).filter(({ name }) => name === "drag").length, 96);
  checked(
    "A small ellipse uses fewer and longer lines, measured in display pixels. A drawing with six ellipses is permitted.",
  );
  const actionCount = received.length;
  const edit = drawing([line]);
  const connect = "Connect the two labels.";
  for (const invalid of [
    { ...edit, actions: [{ kind: "click", x: 405, y: 380 }] },
    drawing([line], { line: "cmd" }),
    drawing([line], { text: "n" }),
    drawing([line], { line: "p", text: "p" }),
    drawing([line], { rectangle: "d" }),
    drawing([line], { line: "p", circle: "c" }),
    drawing(Array.from({ length: 13 }, () => line)),
    drawing([line], { line: "p", ellipse: "p" }),
    drawing([{ ...line, kind: "ellipse", y2: 382 }], { ellipse: "o" }),
    drawing([{ ...line, tool: "l" }]),
    drawing([["line", 310, 380, 390, 330, "extra"]]),
    drawing([["label", 350, 415, "Frost", "extra"]], { text: "n" }),
    drawing([
      [
        "path",
        [
          [220, 350],
          [270, 350],
        ],
        "extra",
      ],
    ]),
    drawing([
      [
        "path",
        [
          [220, 350],
          [270, 6400],
        ],
      ],
    ]),
    drawing([["click", 310, 380, 390, 330]]),
    drawing(
      [
        ["line", 310, 380, 390, 330],
        ["label", 350, 415, "A\nB"],
      ],
      { line: "p", text: "n" },
    ),
    { ...edit, edits: { items: [line] } },
    drawing([{ ...line, x: 1002 }]),
    drawing([{ ...line, x: 425, y: 60 }]),
    drawing([{ ...line, x: 425, y: 52, x2: 605, y2: 52 }]),
    drawing([
      {
        kind: "path",
        points: [
          [240, 220],
          [240, 220],
        ],
      },
    ]),
    drawing([{ kind: "label", x: 440, y: 310, text: "secret\nnext" }], { text: "t" }),
    { ...edit, summary: "Send the document." },
    { ...edit, mode: "ask", reply: "Would you like this?" },
    { ...edit, repeat: { count: 2, intervalMs: 500 } },
    { ...write, check: { ...region, x2: 175 } },
    { ...write, check: { ...region, x: 5 } },
    { ...write, check: { ...region, y: 58 } },
    drawing([{ kind: "path", points: Array.from({ length: 13 }, (_, i) => [201 + 9 * i, 339]) }]),
    { ...write, check: { ...region, y: 926 } },
  ]) {
    controls = [{ name: "Search" }];
    const rejected = await rejectedTurn(connect, invalid);
    assert.ok(rejected.error, JSON.stringify(invalid));
    assert.equal(received.length, actionCount, JSON.stringify(invalid));
  }
  const overButton = drawing([{ ...line, x: 570, y: 320 }]);
  const tool = ["escape", "p"];
  nextControls = [];
  events.once("action", () => {
    fixedFrame = (fixedFrame ?? 0) + 1;
    events.once("action", () => {
      events.once("action", () => {
        fixedFrame = (fixedFrame ?? 0) + 1;
      });
    });
  });
  const welcomeRequests = requests.length;
  const welcomed = await turn(connect, overButton);
  assert.equal(welcomed.error, null);
  assert.equal(requests.length, welcomeRequests + 1);
  assert.deepEqual(
    received.slice(actionCount).map(({ name, args }) => args.key ?? name),
    [...tool, ...tool, "drag", "escape"],
  );
  controls = [{ name: "Search" }];
  const coveredStart = received.length;
  const where = { mode: "ask", reply: "Where can I draw it?" };
  const covered = await turn(connect, overButton, overButton, overButton, where);
  assert.equal(covered.error, null);
  assert.equal(covered.reply?.text, where.reply);
  assert.match(requests.at(-3) ?? "", /an empty board hides its welcome buttons/u);
  assert.match(requests.at(-2) ?? "", /writes on a button \(search\)/u);
  assert.match(requests.at(-1) ?? "", /choose a free area/u);
  assert.deepEqual(
    received.slice(coveredStart).map(({ args }) => args.key),
    tool,
  );
  checked(
    "A drawing on a button selects the drawing tool first. When the button is gone, the same plan continues. If the button stays, Glide looks again, draws nothing and asks.",
  );
  controls = [];
  await checkEarlyDrawing();
  const lateStart = received.length;
  const releaseEdit = await hold(connect, edit);
  say("On the left.", true);
  plans.push(lookAgain);
  switched = true;
  releaseEdit();
  await idle();
  switched = false;
  assert.equal(latest().error, null);
  lookedAgain();
  assert.equal(latest().queued, 0);
  assert.equal(received.length, lateStart);
  const releaseStale = await hold(connect, edit);
  fixedFrame = 73;
  plans.push(lookAgain);
  releaseStale();
  await idle();
  assert.equal(latest().error, null);
  lookedAgain();
  assert.equal(received.length, lateStart);
  fixedFrame = undefined;
  checked(
    "Invalid plans, hidden points, stale regions or changed windows stop all edits before input. A changed window or region gets a new look.",
  );
  assistant.command({ kind: "clear" });
  const subject = { kind: "near", x: 740, y: 320, x2: 820, y2: 352, side: "below" };
  const explained = await turn("What is the error in the chart?", {
    mode: "done",
    reply: "Missing label.",
    replyPosition: subject,
  });
  assert.deepEqual(explained.reply?.position, { kind: "near", x: 740, y: 500, x2: 820, y2: 550, side: "below" });
  const pinned = await turn("What is the total? Answer in the upper left corner.", {
    mode: "done",
    reply: "Forty.",
    replyPosition: subject,
  });
  assert.deepEqual(pinned.reply?.position, { kind: "at", x: 0, y: 0 });
  const guide = await turn("Show which part of this diagram to change.", {
    mode: "done",
    reply: "Change this label.",
    marks: [{ id: "focus", kind: "arrow", x: 455, y: 250, x2: 540, y2: 350 }],
  });
  assert.deepEqual(guide.reply?.position, { kind: "mark", id: "focus" });
  const attached = await turn("Explain that arrow.", {
    mode: "done",
    reply: "Follow this arrow.",
    replyPosition: { kind: "mark", id: "focus", side: "left" },
  });
  assert.deepEqual(attached.reply?.position, { kind: "mark", id: "focus", side: "left" });
  const withoutTarget = await turn("Continue without the arrow.", { mode: "done", remove: ["focus"] });
  assert.equal(withoutTarget.reply?.position, undefined);
  assert.equal(withoutTarget.reply?.text, "Follow this arrow.");
  const old = await turn("What is the time?", { mode: "done", reply: "Noon." });
  assert.equal(old.reply?.position, undefined);
  for (const bad of [
    { ...subject, y2: 680 },
    { ...subject, x: -1 },
    { kind: "at", x: 1580, y: 140 },
    { ...subject, actions: [] },
  ]) {
    const kept = await turn("Check the chart again.", {
      mode: "done",
      reply: "Still noon.",
      title: "x".repeat(65),
      size: 900,
      color: "no color",
      replyPosition: bad,
    });
    assert.equal(kept.error, null);
    assert.equal(kept.reply?.text, "Still noon.");
    assert.equal(kept.reply?.position, undefined);
  }
  const ringed = await turn("Which title is the longest?", {
    mode: "done",
    reply: "This one.",
    marks: [["wide", "ring", 800, 400, 800, 400, { size: 240 }]],
  });
  assert.equal(ringed.error, null);
  const enlarged = ringed.marks.find(({ id }) => id === "wide");
  assert.deepEqual(enlarged && [enlarged.kind, enlarged.x, enlarged.y, enlarged.x2, enlarged.y2, enlarged.size], [
    "ellipse",
    680,
    437.5,
    920,
    812.5,
    undefined,
  ]);
  await turn("What is the time?", { mode: "done", reply: "Noon.", remove: ["wide"] });
  assert.equal(received.length, lateStart);
  checked(
    "The client scales answer bounds, honors the requested position and follows a drawing by ID. A bad position, title, size or color does not lose the answer and never triggers input. A ring that is too large becomes an ellipse.",
  );
  {
    const replyOnly = { mode: "done", reply: "Late", replyPosition: subject };
    const draft = await hold("Explain the chart.", replyOnly);
    const showReply = drawings.at(-1);
    assert.ok(showReply);
    const keepReply = (text: string) => text;
    showReply(JSON.stringify(replyOnly).slice(0, -1), keepReply);
    assert.equal(latest().reply?.text, "Noon.");
    showReply(JSON.stringify(replyOnly), keepReply);
    const early = latest();
    assert.ok(early.busy);
    assert.equal(early.reply?.text, "Late");
    assert.deepEqual(early.reply?.position, explained.reply?.position);
    draft();
    await idle();
    assert.deepEqual(latest().reply, early.reply);
    const cancelled = await hold("Explain the next chart.", { mode: "done", reply: "Cancelled." });
    const lateReply = drawings.at(-1);
    lateReply?.('{"mode":"done","reply":"Cancelled."}', keepReply);
    assert.equal(latest().reply?.text, "Cancelled.");
    await run(assistant.stop());
    cancelled();
    lateReply?.(JSON.stringify({ mode: "done", reply: "Stale." }), keepReply);
    assert.deepEqual(latest().reply, early.reply);
    checked("A complete reply appears before the turn ends. Stop restores the earlier answer and rejects late events.");
    const hiddenAnswer = await hold("Explain the chart.", replyOnly);
    const hidePreview = drawings.at(-1);
    hidePreview?.('{"mode":"done","reply":"Hidden."}', keepReply);
    assert.equal(latest().reply?.text, "Hidden.");
    say("Hide the reply.");
    assert.equal(latest().reply, null);
    hidePreview?.(JSON.stringify(replyOnly), keepReply);
    assert.equal(latest().reply, null);
    hiddenAnswer();
    await idle();
    assert.equal(latest().reply, null);
    assert.equal(received.length, lateStart);
    checked("A hidden answer cannot return when the provider completes the current task.");
  }
  await checkEverydayCommands();
  const after = requests.length;
  const revokedAt = received.length;
  lateFrame = true;
  await turn("The display changes during capture.");
  assert.equal(requests.length, after);
  assert.equal(received.length, revokedAt);
  checked("Revocation during a capture or a decision cancels the request and its queue");
  const controlPrompts = requests.filter((prompt) => prompt.includes('"control":true'));
  assert.ok(controlPrompts.length > 0);
  const clickPrompts = requests.filter((prompt) => prompt.startsWith(`${CLICK_RESPONSE_FORMAT}\n`));
  assert.ok(clickPrompts.length > 0);
  for (const prompt of clickPrompts) assert.equal(screenAssistantPrompt("claude", prompt), prompt);
  checked("Claude keeps the object format for one click");
  for (const prompt of requests)
    for (const provider of ["codex", "claude"] as const) {
      const sent = redactMcpValues(screenAssistantPrompt(provider, prompt), ["private-value"], redactSecrets);
      assert.doesNotMatch(sent, /\[redacted-unscanned\]/u);
      assert.ok(sent.endsWith(prompt.slice(prompt.lastIndexOf("\n"))));
    }
  checked(
    "The model receives the decision format and the full session state for point, click, queue, control and drawing requests after the app server mask.",
  );
  await run(assistant.stop());
  assistant.close();
  assert.ok(disposed);
  say("This cannot reach the provider.");
  assert.equal(requests.length, after);
  await observeDisplay();
  report.passed = true;
} finally {
  assistant.close();
  driver.dispose();
  await run(reads.close().pipe(Effect.ignore));
  await run(tap.close());
  for (const socket of sockets) socket.destroy();
  await new Promise<void>((resolve) => daemon.close(() => resolve()));
  rmdirSync(work);
  const path = join(directory, "report.json");
  writeFileSync(
    path,
    `${JSON.stringify(
      {
        ...report,
        screenshots,
        strips,
        steps: requests.length,
        actions: received.map((v) => v.name),
        ended,
        releaseCount,
      },
      null,
      2,
    )}\n`,
  );
  process.stdout.write(`${path}\n`);
}
