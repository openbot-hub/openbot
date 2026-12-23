import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import type { ScreenAssistantView } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { Effect } from "effect";
import { type AppMenus, macAppMenus } from "../src/main/mac-app-menu";
import { ScreenAssistant } from "../src/main/screen-assistant";
import { writeReport } from "./channel-e2e-support";
import { buttonTree, type FixtureInput, fixtureDesktop, untilEvent } from "./screen-assistant-e2e-support";

const events = new EventEmitter();
const display = { width: 1000, height: 500, x: 0, y: 0 };
const pid = process.pid + 1;
const title = "Fixture";
const commands = [
  ["File", "Export as PDF…"],
  ["File", "Print…"],
  ["File", "Share"],
  ["File", "Archive Messages"],
  ["File", "Sync Now"],
  ["File", "Move to Trash"],
  ["File", "Close Window"],
  ["Edit", "Paste"],
  ["Edit", "Find & Replace…"],
  ["View", "Outline"],
  ["View", "Show Ruler"],
  ["Format", "Outline"],
  ["Help", "What's New"],
];
const inputs: FixtureInput[] = [];
const pressed: string[] = [];
const checks: string[] = [];
let appName = "Canvas";
let windowId = 12;
let buttonNames = ["Search"];
let accepts = true;
let menuReads = 0;
let modelRequests = 0;
let view: ScreenAssistantView | undefined;

const menus: AppMenus = {
  find: (_, matches) =>
    Effect.sync(() => {
      menuReads++;
      const found = commands.filter(matches);
      return found.length === 1 ? (found[0] ?? null) : null;
    }),
  press: (_, path) =>
    Effect.sync(() => {
      if (accepts) pressed.push(path.join(" > "));
      return accepts;
    }),
};
const assistant = new ScreenAssistant({
  desktop: fixtureDesktop({
    inputs,
    menus,
    windowWidth: () => Effect.succeed(display.width),
    windowElements: () =>
      Effect.sync(() =>
        buttonTree({
          pid,
          windowId,
          title,
          bounds: display,
          revision: 1,
          buttons: buttonNames.map((name, index) => ({
            title: name,
            enabled: true,
            frame: { x: 100 + index * 100, y: 100, w: 80, h: 36 },
          })),
        }),
      ),
    windows: () =>
      Effect.succeed({
        windows: [{ pid, title, window_id: windowId, app_name: appName, bounds: display, z_index: 1 }],
      }),
    display,
    nativeButtons: () => true,
    permitted: () => true,
  }),
  surface: { display, panel: () => null, cursor: () => ({ x: 400, y: 130 }) },
  translate: translateFor("en"),
  sharing: () => true,
  observe: () => true,
  capture: () => Effect.sync(() => ({ ...display, bgra: new Uint8Array(display.width * display.height * 4) })),
  encode: () => ({ size: display, jpeg: "fixture" }),
  step: () => {
    modelRequests++;
    return Effect.succeed({ model: "fixture", text: JSON.stringify({ mode: "done", reply: "The model answered." }) });
  },
  preview: () => {},
  publish: (next) => {
    view = next;
    events.emit("view");
  },
  dispose: () => {},
});

async function say(text: string) {
  const previous = view;
  const before = { pressed: pressed.length, inputs: inputs.length, models: modelRequests, reads: menuReads };
  const start = performance.now();
  assistant.command({ kind: "say", text, voice: true });
  await untilEvent(events, "view", () => !!view && view !== previous && !view.busy, 4000);
  return {
    pressed: pressed.slice(before.pressed),
    tools: inputs.slice(before.inputs).map(({ tool }) => tool),
    models: modelRequests - before.models,
    reads: menuReads - before.reads,
    error: view?.error ?? null,
    ms: Math.round(performance.now() - start),
  };
}

const timings: Record<string, number> = {};
async function runs(text: string, path: string) {
  const result = await say(text);
  assert.deepEqual(result.pressed, [path], text);
  assert.deepEqual(result.tools, [], text);
  assert.equal(result.models, 0, text);
  assert.equal(result.error, null, text);
  timings[text] = result.ms;
}
async function asksModel(text: string, reads?: number) {
  const result = await say(text);
  assert.deepEqual(result.pressed, [], text);
  assert.deepEqual(result.tools, [], text);
  assert.equal(result.models, 1, text);
  if (reads !== undefined) assert.equal(result.reads, reads, text);
}

async function checkRules() {
  await runs("Export as PDF.", "File > Export as PDF…");
  await runs("Okay, please export as a PDF for me", "File > Export as PDF…");
  await runs("choose print", "File > Print…");
  await runs("Find and replace", "Edit > Find & Replace…");
  await runs("view outline", "View > Outline");
  await runs("show the ruler", "View > Show Ruler");
  await runs("again", "View > Show Ruler");
  checks.push("The exact name of a command runs it with no model request and no pointer or driver input.");

  windowId++;
  await runs("Print", "File > Print…");
  checks.push("A command works in a new window.");

  await asksModel("Outline", 1);
  await asksModel("Export as");
  await asksModel("Export as PDF and tell me where the file is now", 0);
  await asksModel("What's new", 0);
  await asksModel("Print?", 0);
  checks.push("A name of two commands, a part of a name, a longer request and a question go to the model.");

  for (const name of ["Share", "Move to trash", "Close window", "Paste", "Archive messages", "Sync now"])
    await asksModel(name);
  checks.push("Only known safe commands and commands that open a dialog run directly. Others go to the model.");

  buttonNames = ["Print"];
  await asksModel("Print");
  buttonNames = ["Search"];
  checks.push("A button with the same name goes to the model.");

  appName = "1Password";
  assert.equal((await say("Print")).reads, 0);
  assert.deepEqual(pressed.slice(-1), ["File > Print…"]);
  appName = "Canvas";
  windowId++;
  checks.push("Glide does not read the menus of a password app.");

  accepts = false;
  const refused = await say("Print");
  accepts = true;
  assert.deepEqual(refused.tools, ["invoke_menu"]);
  assert.deepEqual(inputs.at(-1)?.args.path, ["File", "Print…"]);
  assert.equal(refused.models, 0);
  checks.push("When the silent press is not possible, the driver chooses the same command.");
}

async function startTarget(binary: string, ...args: string[]) {
  const target = spawn(binary, args, { stdio: ["pipe", "pipe", "inherit"] });
  const lines: string[] = [];
  const output = new EventEmitter();
  createInterface({ input: target.stdout }).on("line", (line) => {
    lines.push(line);
    output.emit("line");
  });
  await untilEvent(output, "line", () => lines.includes("ready"), 10_000);
  assert.ok(target.pid);
  return {
    pid: target.pid,
    lines,
    until: (line: string) => untilEvent(output, "line", () => lines.includes(line), 4000),
    stop: () => target.stdin.end("quit\n"),
  };
}

const named = (name: string) => (path: readonly string[]) => path.at(-1) === name;
async function checkMac() {
  const folder = join(process.cwd(), ".openbot-build", "screen-assistant-menus");
  mkdirSync(folder, { recursive: true });
  const binary = join(folder, "menu-target");
  execFileSync("swiftc", ["-O", "scripts/screen-assistant-menu-target.swift", "-o", binary]);
  const target = await startTarget(binary);
  try {
    const find = (name: string) => Effect.runPromise(macAppMenus.find(target.pid, named(name)));
    const start = performance.now();
    assert.deepEqual(await find("Export as PDF…"), ["File", "Export as PDF…"]);
    timings.nativeFirstRead = Math.round(performance.now() - start);
    const again = performance.now();
    assert.deepEqual(await find("Page Break"), ["Insert", "Page Break"]);
    timings.nativeNextRead = Math.round(performance.now() - again);
    for (const name of ["Rotate Left", "Share", "Page Setup", "Outline", "Bookmark 1", ""])
      assert.equal(await find(name), null, name);
    assert.ok(!target.lines.includes("read Share"));
    for (const path of [
      ["File", "Rotate Left"],
      ["File", "Share"],
      ["File", "Missing"],
    ])
      assert.equal(await Effect.runPromise(macAppMenus.press(target.pid, path)), false);
    for (const path of [
      ["File", "Export as PDF…"],
      ["Insert", "Page Break"],
      ["View", "Outline"],
      ["File", "Long Export"],
    ]) {
      assert.equal(await Effect.runPromise(macAppMenus.press(target.pid, path)), true);
      await target.until(`picked ${path[1]}`);
    }
    assert.equal(target.lines.filter((line) => line.startsWith("picked")).length, 4);
    checks.push("On Mac, a background app gets each command. Disabled items and submenus get no press.");
    checks.push("A command that keeps the app busy counts as done, so it cannot run twice.");
  } finally {
    target.stop();
  }
  const slow = await startTarget(binary, "--slow");
  try {
    const start = performance.now();
    assert.equal(await Effect.runPromise(macAppMenus.find(slow.pid, named("Export as PDF…"))), null);
    timings.nativeSlowApp = Math.round(performance.now() - start);
    assert.ok(timings.nativeSlowApp < 600);
    checks.push("An app that does not answer stops the read, and the request goes to the model.");
  } finally {
    slow.stop();
  }
}

let passed = false;
try {
  await checkRules();
  if (process.platform === "darwin") await checkMac();
  passed = true;
} finally {
  await Effect.runPromise(assistant.stop());
  assistant.close();
  writeReport("screen-assistant-menus", { passed, checks, timings });
}
process.stdout.write(`${JSON.stringify({ passed, checks: checks.length, timings })}\n`);
