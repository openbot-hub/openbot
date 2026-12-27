import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { connect, createServer, type Socket } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { CuaDriverActionTap } from "../src/main/cua-driver-action-tap";
import { CuaDriverFailure } from "../src/main/cua-driver-effects";
import type { OpenFinderFolders } from "../src/main/cua-driver-finder-folders";
import { parseAnswerLine } from "../src/main/cua-driver-structured-text";

const OUT = resolve(import.meta.dirname, "../.openbot-build/computer-use-locked-screen-e2e");
const APP_WINDOW = { pid: 4242, window_id: 131_842 };
const SCREEN_PNG = Buffer.from("lock screen pixels").toString("base64");
const APP_PNG = Buffer.from("app pixels").toString("base64");
const ZOOM_JPEG = Buffer.from("zoomed pixels").toString("base64");
const DESKTOP_PNG = Buffer.from("desktop pixels").toString("base64");
const TREE = '- [0] Window "Orders"\n  - [1] Button "Refresh"';
const FILE = "C:\\captures\\orders.png";
const ZOOM_TEXT = "✅ Zoomed region captured at native resolution. To click a target in this image, use `click`.";

type LockDuringCall = "locked" | "unlocked" | "locks" | "unlocks";

interface Case {
  name: string;
  tool: string;
  args: DynamicRecord;
  lock: LockDuringCall;
  pictures: string[];
  notes: number;
  isError: boolean;
}

const text = (value: string) => ({ type: "text", text: value });
const image = (data: string, mimeType = "image/png") => ({ type: "image", data, mimeType });

function windowRead(args: DynamicRecord): { content: DynamicRecord[]; structuredContent: DynamicRecord } {
  const composited = args.own_pixels !== true;
  const file = typeof args.screenshot_out_file === "string" ? args.screenshot_out_file : null;
  const tree = args.include_accessibility_tree === false ? null : TREE;
  if (args.include_screenshot === false)
    return {
      content: [text(TREE)],
      structuredContent: { ...APP_WINDOW, snapshot_id: "s0000000b", tree_markdown: TREE },
    };
  const picture = file
    ? text(`window_id=${APP_WINDOW.window_id} pid=${APP_WINDOW.pid} size=1280x800 screenshot written to ${file}`)
    : image(composited ? SCREEN_PNG : APP_PNG);
  return {
    content: [...(tree ? [text(tree)] : []), picture],
    structuredContent: {
      pid: APP_WINDOW.pid,
      window_id: typeof args.window_id === "number" ? args.window_id : APP_WINDOW.window_id,
      ...(tree ? { snapshot_id: "s0000000a", tree_markdown: tree } : {}),
      window_title: "Orders",
      screenshot_width: 1280,
      screenshot_height: 800,
      screenshot_original_width: 2560,
      screenshot_frame_valid: true,
      screenshot_mime_type: "image/png",
      frame_scale: 0.5,
      ...(file ? { screenshot_file_path: file } : {}),
      ...(composited ? { screenshot_composited: true } : {}),
    },
  };
}

const DISABLED_REFUSAL =
  "the target reports AXEnabled=false, so the app would ignore it. Nothing was sent. Snapshot again and act once the element reports enabled";
const LINUX_REFUSAL = "refusing click: the target reports that it is disabled. Nothing was sent";
const BACKGROUND_ADVICE =
  '. If the app is in the background, which disables some controls, retry with delivery_mode:"foreground"';
const EARLIER_STEP = "run_steps: step 2 of 2 failed; 1 step(s) ran before it, 0 not run";
const DRIVER_HINT = "Read the window: it usually enables after you select a row or fill a required field.";

function disabledRefusal(tool: string, token: string): DynamicRecord {
  const action = tool === "set_value" ? "set_value" : token === "context" ? "AXShowMenu" : "AXPress";
  const refusal = token === "linux" ? LINUX_REFUSAL : `refusing ${action}: ${DISABLED_REFUSAL}`;
  const line = token === "background" ? `${refusal}${BACKGROUND_ADVICE}` : refusal;
  const code = { code: "element_disabled", hint: DRIVER_HINT, next_call: { tool: "get_window_state", arguments: {} } };
  if (tool === "run_steps") {
    const step = { tool: "click", ok: false, phase: "action", message: line, ...code };
    return {
      content: [text(`${EARLIER_STEP}\n1. click ok\n2. click ERROR (action): ${line}`)],
      structuredContent: { ok: false, failed_step: 1, steps: [{ tool: "click", ok: true }, step] },
      isError: true,
    };
  }
  return {
    content: [text(`${line}\nNext: ${DRIVER_HINT}`)],
    structuredContent: { ...APP_WINDOW, ...code, effect: "refused", action },
    isError: true,
  };
}

const OPEN_AGAIN = "open it again while OpenBot stays open";
const NO_WINDOW = "No windows found for pid 7. Provide window_id.";
const TOGGLE_BUTTON_CLICK = "click the toggle button once";
const POSITION_CLICK = "call click once with the x,y of the control in that picture";

function failedElementClick(tool: string, failure: string): DynamicRecord {
  const sequence = failure === "later request" ? 4 : 1;
  const request = failure === "other request" ? "QueryTree" : "GetWindowAttributes";
  const line = `AT-SPI element click failed: X11 error X11Error { error_kind: Window, error_code: 3, sequence: ${sequence}, bad_value: 6, minor_opcode: 0, major_opcode: 3, extension_name: None, request_name: Some("${request}") }`;
  if (tool === "run_steps") {
    const step = { tool: "click", ok: false, phase: "action", message: line };
    return {
      content: [text(`${EARLIER_STEP}\n1. click ok\n2. click ERROR (action): ${line}`), text(TREE)],
      structuredContent: { ok: false, failed_step: 1, steps: [{ tool: "click", ok: true }, step] },
      isError: true,
    };
  }
  return { content: [text(line)], isError: true };
}

const KDE_HELPER = "polkit-kde-authentication-agent-1";
const PROMPT_HINT = "tell the user what it asks and wait.";
const HELPER_ADVICE =
  "Call list_windows now, after this refusal and before you answer, and read the entry of the helper. Do this after each refusal";
const HELPER_LATER_ADVICE = "asks about this later, call list_windows again before you answer";

function promptRefusal(tool: string, owner: string): DynamicRecord {
  const message = `That window is a system security or consent prompt (${owner}), so nothing was sent. Answering it grants or refuses access on the user's behalf: leave it to the user.`;
  if (tool === "run_steps") {
    const step = { index: 1, tool: "click", ok: false, phase: "action", message, hint: PROMPT_HINT };
    return {
      content: [text(`${EARLIER_STEP}\n1. click ok\n2. click ERROR (action): ${message}`), text(TREE)],
      structuredContent: { ok: false, failed_step: 1, steps: [{ tool: "click", ok: true }, step] },
      isError: true,
    };
  }
  const refusal = { code: "security_prompt_protected", message, owner };
  return {
    content: [text(`${message}\nNext: ${PROMPT_HINT}`)],
    structuredContent: { status: "refused", hint: PROMPT_HINT, refusal },
    isError: true,
  };
}

const MENU_STOP = "input interrupted: target opened a menu";
const SECOND_PRESS_STOP = `double_click failed: ${MENU_STOP}`;
const PLACED_CLICK_STOP = `${MENU_STOP} [window_point=(240, 246) screen_point=(340, 306)]`;
const MODAL_STOP = "input interrupted: target opened a modal window";
const MENU_ADVICE = "choose the item in a separate call";

function interruptedInput(tool: string, reason: string, caught: boolean): DynamicRecord {
  if (tool === "run_steps") {
    const steps = [
      { index: 0, tool: "right_click", ok: true, message: "Sent" },
      { index: 1, tool: "click", ok: false, phase: "action", code: "input_interrupted", message: reason },
    ];
    return {
      content: [text(`${EARLIER_STEP}\n1. right_click ok: Sent\n2. click ERROR (action): ${reason}`), text(TREE)],
      structuredContent: { code: "tool_invocation_failed", ok: false, executed: 2, failed_step: 1, steps },
      isError: true,
    };
  }
  const calls = [
    { call: 1, op: "right_click", line: 1, ok: true, ms: 122, detail: "Sent" },
    { call: 2, op: "click", line: 1, ok: false, ms: 0, detail: reason },
  ];
  const log = `calls:\n  1. line 1 right_click ok (122 ms): Sent\n  2. line 1 click ERROR (0 ms): ${reason}`;
  if (caught)
    return {
      content: [text(`run_script: ok in 125 ms, 2 driver call(s)\nreturn value: 3\n${log}`)],
      structuredContent: { ok: true, value: 3, driver_calls: 2, calls },
    };
  const error = {
    kind: "exception",
    message: `click failed: ${reason}`,
    call: 2,
    op: "click",
    code: "input_interrupted",
  };
  return {
    content: [text(`run_script: ERROR (exception) at line 1, call 2 (click): click failed: ${reason}\n${log}`)],
    structuredContent: { code: "tool_invocation_failed", ok: false, driver_calls: 2, calls, error },
    isError: true,
  };
}

const NO_BACKGROUND_INPUT =
  "Background delivery is not available: the requested target has no focus-free input backend; the remaining input route can only deliver to the globally focused widget.";
const NO_POINTER_FALLBACK =
  "foreground_unavailable: this Wayland element has no pointer fallback. Use invoke_menu for a menu command or click a verified pixel with x and y.";
const RETRY_FOREGROUND = "Retry this action with delivery_mode:foreground.";

function refusedWaylandInput(tool: string, args: DynamicRecord): DynamicRecord {
  const foreground = args.wayland_refusal === "foreground";
  const message = foreground ? NO_POINTER_FALLBACK : NO_BACKGROUND_INPUT;
  const report = {
    code: foreground ? "foreground_unavailable" : "background_unavailable",
    hint: RETRY_FOREGROUND,
    next_call: { tool: "list_windows", arguments: {} },
  };
  if (tool !== "run_steps")
    return { content: [text(message)], structuredContent: { ...report, suggestion: RETRY_FOREGROUND }, isError: true };
  const target = typeof args.element === "string" ? { target: { element: args.element } } : {};
  const step = { tool: args.failed_tool, ok: false, phase: "action", message, ...report, ...target };
  return {
    content: [text(`run_steps: step 1 of 1 failed\n1. ${args.failed_tool} ERROR (action): ${message}`)],
    structuredContent: { ok: false, failed_step: 0, steps: [step] },
    isError: true,
  };
}

const RETRY_REST = "retry only the remaining suffix";
const RESEND_REST = "Read the field to confirm, then type only the missing rest; do not resend it all.";

const HIDDEN_WINDOW_RULE =
  "Do not type or set this text again while its window is not on the screen. The text can be there already, and an empty read of a hidden window proves nothing. If the window cannot be made visible, tell the user to look at it.";
const FINISH_CHECK_ERROR_CHARS = 230;
const TYPED_WINDOW = { ...APP_WINDOW, session: "memo" };
const READ_CHANGES = { tool: "get_window_state", arguments: { ...TYPED_WINDOW, since: "latest" } };

function incompleteTyping(tool: string, delivered: number, namesWindow: boolean): DynamicRecord {
  const line = `type_text incomplete: delivered ${delivered} of 651 character(s) via foreground keystrokes (0ms delay); ${RETRY_REST}`;
  const hint = `Only the first ${delivered} characters landed. ${RESEND_REST}`;
  const code = { code: "type_text_incomplete", hint, ...(namesWindow ? { next_call: READ_CHANGES } : {}) };
  if (tool === "run_steps") {
    const step = { tool: "type_text", ok: false, phase: "action", message: line, ...code };
    return {
      content: [text(`${EARLIER_STEP}\n1. click ok\n2. type_text ERROR (action): ${line}`), text(TREE)],
      structuredContent: { ok: false, failed_step: 1, steps: [{ tool: "click", ok: true }, step] },
      isError: true,
    };
  }
  const counts = { requested_chars: 651, delivered_chars: delivered, retryable: true, retry_from_character: delivered };
  return {
    content: [text(`${line}\nNext: ${hint}`)],
    structuredContent: { ...code, path: "key_events_fg", effect: "partial", ...counts },
    isError: true,
  };
}

const FINDER_TIMEOUT =
  "Launch failed: Timed out waiting for Finder folder handoff on the AppKit main queue: timed out waiting on channel";
const FINDER = { bundle_id: "com.apple.finder" };

function launchResult(args: DynamicRecord): DynamicRecord {
  const opensFolder = Array.isArray(args.urls) && args.urls.length > 0;
  if (opensFolder) return { content: [text(FINDER_TIMEOUT)], structuredContent: { ok: false }, isError: true };
  return { content: [text("Launched Finder")], structuredContent: { pid: 501, args } };
}

async function checkFinderFolders(
  client: LineClient,
  plainClient: LineClient,
  work: string,
  opened: string[][],
  failNextOpen: () => void,
): Promise<DynamicRecord[]> {
  const folder = join(work, "Müller & Co #1 100%");
  const dotted = join(work, "report.v2");
  const bundle = join(work, "Tool.app");
  const file = join(work, "notes.txt");
  await mkdir(folder);
  await mkdir(dotted);
  await mkdir(join(bundle, "Contents"), { recursive: true });
  await writeFile(join(bundle, "Contents", "Info.plist"), "");
  await writeFile(file, "");
  const url = pathToFileURL(folder).href;
  const opens: Array<[string, DynamicRecord, string[]]> = [
    ["absolute path", { ...FINDER, urls: [folder] }, [folder]],
    ["file address", { ...FINDER, urls: [url] }, [folder]],
    ["file address with localhost", { ...FINDER, urls: [url.replace("file://", "file://localhost")] }, [folder]],
    ["home folder", { ...FINDER, urls: ["~"] }, [homedir()]],
    ["two folders", { ...FINDER, urls: [folder, dotted] }, [folder, dotted]],
    ["Finder by name", { name: "Finder", urls: [folder] }, [folder]],
    ["Finder by app path", { name: "/System/Library/CoreServices/Finder.app", urls: [folder] }, [folder]],
    ["named session", { ...FINDER, urls: [folder], session: "files" }, [folder]],
    ["empty options", { ...FINDER, urls: [folder], additional_arguments: [] }, [folder]],
  ];
  const results: DynamicRecord[] = [];
  const before = read(await plainClient.call("launch_app", { ...FINDER, urls: [folder] }));
  assert.ok(before.isError && before.texts.includes(FINDER_TIMEOUT), "without the repair the folder does not open");
  assert.equal(opened.length, 0);
  results.push({ name: "no Finder repair: the folder call times out", isError: true });
  for (const [name, args, folders] of opens) {
    opened.length = 0;
    const answer = read(await client.call("launch_app", args));
    const { urls, ...rest } = args;
    assert.ok(urls);
    assert.equal(answer.isError, false, `Finder folder, ${name}: isError`);
    assert.deepEqual(opened, [folders], `Finder folder, ${name}: opened once`);
    assert.deepEqual(answer.structured.args, rest, `Finder folder, ${name}: the driver gets the call with no folder`);
    results.push({ name: `Finder folder opens: ${name}`, opened: folders.length });
  }
  const unchanged: Array<[string, DynamicRecord, boolean]> = [
    ["missing folder", { ...FINDER, urls: [join(work, "missing")] }, true],
    ["one missing of two", { ...FINDER, urls: [folder, join(work, "missing")] }, true],
    ["file", { ...FINDER, urls: [file] }, true],
    ["app bundle", { ...FINDER, urls: [bundle] }, true],
    ["web address", { ...FINDER, urls: ["https://example.com"] }, true],
    ["broken file address", { ...FINDER, urls: ["file:///tmp/%E0%A4%A"] }, true],
    ["relative path", { ...FINDER, urls: ["src"] }, true],
    ["option-like path", { ...FINDER, urls: ["-R"] }, true],
    ["new instance", { ...FINDER, urls: [folder], creates_new_application_instance: true }, true],
    ["other app", { bundle_id: "com.apple.TextEdit", urls: [folder] }, true],
    ["bundle ID wins over the name", { bundle_id: "com.apple.TextEdit", name: "Finder", urls: [folder] }, true],
    ["Finder with no folder", FINDER, false],
  ];
  for (const [name, args, isError] of unchanged) {
    opened.length = 0;
    const answer = read(await client.call("launch_app", args));
    assert.equal(answer.isError, isError, `launch left to the driver, ${name}: isError`);
    assert.deepEqual(opened, [], `launch left to the driver, ${name}: nothing opened`);
    results.push({ name: `launch left to the driver: ${name}`, isError });
  }
  failNextOpen();
  const failed = read(await client.call("launch_app", { ...FINDER, urls: [folder] }));
  assert.ok(failed.isError && failed.texts.includes(FINDER_TIMEOUT), "a failed open shows the driver error");
  results.push({ name: "launch left to the driver: the open fails", isError: true });
  const [launched, state] = await Promise.all([
    client.call("launch_app", { ...FINDER, urls: [folder] }),
    client.call("get_window_state", APP_WINDOW),
  ]);
  assert.equal(read(launched).structured.pid, 501, "the launch gets its own answer");
  assert.equal(read(state).structured.window_id, APP_WINDOW.window_id, "the next call gets its own answer");
  results.push({ name: "a call after a Finder folder keeps its order" });
  return results;
}

const GUEST = { pid: 6161, window_id: 601 };
const FRONT_POINT = 'x: 1, y: 1, delivery_mode: "foreground"';
const GUEST_TOKEN = "s0000060a:1";
const FRONT = { ...GUEST, delivery_mode: "foreground" };
const NOTHING_SENT = "OpenBot sent nothing: ";
const HIDDEN_ACTIVATION =
  "bring_to_front: exact window 601 for pid 6161 was not verified as the frontmost process's focused window and the front window of that process on its display (request_accepted=true, process_activated=true, focused=true, front_in_process_on_display=false).";

const VISIBLE = { is_on_screen: true, on_current_space: true };

class GuestDesktop {
  shown: unknown = false;
  listed = true;
  readable = true;
  activationShows = false;
  keyForwarder = "";
  spaces = [4];
  windowReads = 0;
  readonly received: string[] = [];
  lastArgs: DynamicRecord = {};

  answer(tool: string, args: DynamicRecord, fromAgent: boolean): DynamicRecord {
    if (tool === "list_windows") {
      this.windowReads += 1;
      return this.#windows(args);
    }
    if (fromAgent) {
      this.received.push(tool);
      this.lastArgs = args;
    }
    if (tool === "get_window_state")
      return {
        content: [text(`window_id=${GUEST.window_id} pid=${GUEST.pid} elements=2 snapshot_id=s0000060a`)],
        structuredContent: { ...GUEST, snapshot_id: "s0000060a", window_title: "Guest" },
      };
    if (tool !== "bring_to_front") return { content: [text("Posted")], structuredContent: { args } };
    if (this.activationShows) this.shown = true;
    const visible = this.shown === true;
    return {
      content: [text(visible ? "Brought exact window 601 for pid 6161 to the foreground." : HIDDEN_ACTIVATION)],
      structuredContent: {
        code: visible ? "bring_to_front_exact_window_verified" : "bring_to_front_exact_window_unverified",
        exact_window_effect: { focused: true, target_visible_ordinary: visible, unobstructed: visible },
      },
      isError: !visible,
    };
  }

  #windows(args: DynamicRecord): DynamicRecord {
    if (!this.readable) return { content: [text("Window list failed")], isError: true };
    if (args.app === "com.apple.ScreenSharing" || args.app === "com.apple.iphonesimulator")
      return this.#list(args.app === this.keyForwarder ? [this.#guest()] : []);
    if (args.app === "com.utmapp.UTM") return this.#list([this.#guest()]);
    const sibling = { ...GUEST, app_name: "UTM", window_id: 602, title: "Library", ...VISIBLE };
    return this.#list(this.listed ? [sibling, this.#guest()] : [sibling]);
  }

  #guest(): DynamicRecord {
    const window = { ...GUEST, app_name: "UTM", title: "Guest" };
    return { ...window, is_on_screen: this.shown === true, on_current_space: this.shown, space_ids: this.spaces };
  }

  #list(windows: DynamicRecord[]): DynamicRecord {
    return { content: [text("Windows")], structuredContent: { windows } };
  }
}

async function checkOtherDesktop(mac: LineClient, linux: LineClient, desktop: GuestDesktop): Promise<DynamicRecord[]> {
  const results: DynamicRecord[] = [];
  const steps = (list: DynamicRecord[], extra: DynamicRecord = {}) => ({ ...GUEST, ...extra, steps: list });
  const pixel = { x: 10, y: 10 };
  const script = (app: string, mode: string) =>
    `const app = await cua.getApp(${app}); await app.click([10, 10], { delivery_mode: "${mode}" });`;
  await mac.call("get_window_state", GUEST);
  const withheld: Array<[string, string, DynamicRecord]> = [
    ["click at a point", "click", { ...FRONT, ...pixel }],
    ["double click at a point", "double_click", { ...FRONT, ...pixel }],
    ["right click at a point", "right_click", { ...FRONT, ...pixel }],
    ["drag", "drag", { ...FRONT, from_x: 1, from_y: 1, to_x: 9, to_y: 9 }],
    ["key", "press_key", { ...FRONT, key: "return" }],
    ["shortcut", "hotkey", { ...FRONT, keys: ["cmd", "a"] }],
    ["key on an element", "press_key", { element_token: GUEST_TOKEN, key: "return", delivery_mode: "foreground" }],
    ["element click with a modifier key", "click", { ...FRONT, element_token: GUEST_TOKEN, modifier: ["cmd"] }],
    ["step list", "run_steps", steps([{ tool: "click", args: { ...FRONT, ...pixel } }])],
    [
      "second window of a step list",
      "run_steps",
      { steps: [{ click: { ...FRONT, window_id: 602, ...pixel } }, { press_key: { ...FRONT, key: "tab" } }] },
    ],
    [
      "key that names the window and an unknown element",
      "press_key",
      { ...FRONT, element_token: "s0000099f:1", key: "a" },
    ],
    ["typing at a point", "type_text", { ...FRONT, ...pixel, text: "a" }],
    [
      "typing step at a point",
      "run_steps",
      steps([{ type: { ...pixel, text: "a" } }], { delivery_mode: "foreground" }),
    ],
    ["triple click step", "run_steps", steps([{ triple_click: pixel }], { delivery_mode: "foreground" })],
    ["key step in capitals", "run_steps", steps([{ tool: "Enter" }], { delivery_mode: "foreground" })],
    ["step with an empty field", "run_steps", steps([{ click: pixel, note: null }], { delivery_mode: "foreground" })],
    ["step with an unknown name", "run_steps", steps([{ tap: pixel }], { delivery_mode: "foreground" })],
    [
      "step that takes the window of an earlier check",
      "run_steps",
      {
        steps: [
          { expect: [{ ...GUEST, text: "Continue" }] },
          { press_key: { key: "tab", delivery_mode: "foreground" } },
        ],
      },
    ],
    ["script with a window ID", "run_script", { script: script("{ pid: 6161, windowId: 601 }", "foreground") }],
    [
      "script with its window in variables",
      "run_script",
      { script: `const pid = 6161, window_id = 601; await cua.call("click", { pid, window_id, ${FRONT_POINT} });` },
    ],
    [
      "script with an unclear window",
      "run_script",
      { script: `for (const id of [601]) await cua.call("click", { pid: 6161, window_id: id, ${FRONT_POINT} });` },
    ],
    [
      "script with an app in a variable",
      "run_script",
      { script: `const name = "UTM"; ${script("name", "foreground")}` },
    ],
    ["script with an app ID", "run_script", { script: script('"com.utmapp.UTM"', "foreground") }],
    [
      "script that calls a tool",
      "run_script",
      {
        script: 'await cua.call("click", { "pid": 6161, "window_id": 601, x: 1, y: 1, delivery_mode: "foreground" });',
      },
    ],
    ["step named after a key", "run_steps", steps([{ tool: "tab" }], { delivery_mode: "foreground" })],
    [
      "step list that names the window title",
      "run_steps",
      { app: "UTM", window: "guest", delivery_mode: "foreground", steps: [{ click: pixel }] },
    ],
    [
      "step list that names the app by its ID",
      "run_steps",
      { app: "com.utmapp.UTM", steps: [{ press_key: { key: "tab", delivery_mode: "foreground" } }] },
    ],
    [
      "step that takes the window of its wait",
      "run_steps",
      {
        steps: [{ wait_for: { ...GUEST, text: "Continue" }, press_key: { key: "tab", delivery_mode: "foreground" } }],
      },
    ],
    ["numbers sent as text", "click", { ...pixel, pid: "6161", window_id: "601", delivery_mode: "Foreground" }],
    ["step list with one mode for all", "run_steps", steps([{ click: pixel }], { delivery_mode: "foreground" })],
    [
      "second step",
      "run_steps",
      steps([
        { set_value: { element_token: GUEST_TOKEN, value: "a" } },
        { press_key: { key: "tab", delivery_mode: "foreground" } },
      ]),
    ],
  ];
  const forwarded: Array<[string, string, DynamicRecord]> = [
    ["background click", "click", { ...GUEST, ...pixel }],
    ["background key", "press_key", { ...GUEST, key: "return" }],
    ["element press", "click", { ...FRONT, element_token: GUEST_TOKEN }],
    ["scroll", "scroll", { ...FRONT, ...pixel, direction: "down" }],
    ["typing", "type_text", { ...FRONT, text: "a" }],
    [
      "press step on an element",
      "run_steps",
      steps([{ press: { element_token: GUEST_TOKEN } }], { delivery_mode: "foreground" }),
    ],
    [
      "steps that go to the app",
      "run_steps",
      steps([{ scroll: { direction: "down" } }, { set: { element_token: GUEST_TOKEN, value: "a" } }], {
        delivery_mode: "foreground",
      }),
    ],
    [
      "step list that names an app with a visible window",
      "run_steps",
      { app: "UTM", delivery_mode: "foreground", steps: [{ press_key: { key: "tab" } }] },
    ],
    ["background script", "run_script", { script: script("{ pid: 6161, windowId: 601 }", "background") }],
    ["script for a visible window", "run_script", { script: script("{ pid: 6161, windowId: 602 }", "foreground") }],
    ["script for an app with a visible window", "run_script", { script: script('"UTM"', "foreground") }],
    ["desktop click", "click", { ...pixel, scope: "desktop" }],
    ["click on the desktop target", "click", { ...FRONT, ...pixel, target: { kind: "desktop" } }],
    [
      "key with an unknown element",
      "press_key",
      { element_token: "s0000099f:1", key: "a", delivery_mode: "foreground" },
    ],
    [
      "step list that uses the desktop first",
      "run_steps",
      steps([{ click: { ...pixel, scope: "desktop" } }, { press_key: { ...FRONT, key: "tab" } }]),
    ],
  ];
  const send = async (client: LineClient, name: string, tool: string, args: DynamicRecord, passes: boolean) => {
    desktop.received.length = 0;
    const answer = await client.call(tool, args);
    assert.deepEqual(desktop.received, passes ? [tool] : [], `other desktop, ${name}: what the driver got`);
    if (passes) assert.equal(read(answer).isError, false, `other desktop, ${name}: isError`);
    else {
      assert.equal(answer.ok, false, `other desktop, ${name}: refused`);
      const error = String(answer.error);
      assert.ok(error.startsWith(NOTHING_SENT), `other desktop, ${name}: says that nothing was sent`);
      for (const part of ["bring_to_front once", "list_windows", "ask the user", "scope desktop", "as numbers"])
        assert.ok(error.includes(part), `other desktop, ${name}: ${part}`);
    }
    results.push({ name: `other desktop, ${name}: ${passes ? "sent" : "withheld"}` });
  };
  for (const [name, tool, args] of withheld) await send(mac, name, tool, args, false);
  for (const [name, tool, args] of forwarded) await send(mac, name, tool, args, true);
  const click = { ...FRONT, ...pixel };
  for (const app of ["com.apple.ScreenSharing", "com.apple.iphonesimulator"]) {
    desktop.keyForwarder = app;
    await send(mac, `typing into ${app}`, "type_text", { ...FRONT, text: "a" }, false);
  }
  desktop.keyForwarder = "";
  const fallback = steps([{ click: pixel }], { foreground_fallback: true });
  const sentFallback = async (name: string, args: DynamicRecord, allowed: boolean) => {
    await mac.call("run_steps", args);
    assert.deepEqual(desktop.lastArgs, { ...args, foreground_fallback: allowed }, name);
    results.push({ name: `other desktop, ${name}` });
  };
  await sentFallback("a background step list keeps no foreground retry", fallback, false);
  const presses = steps([{ click: { element_token: GUEST_TOKEN } }], { foreground_fallback: true });
  const tripleClick = steps([{ triple_click: pixel }], { foreground_fallback: true });
  await sentFallback("a background triple click keeps no foreground retry", tripleClick, false);
  await sentFallback("an element press keeps its foreground retry", presses, true);
  desktop.shown = true;
  desktop.windowReads = 0;
  const keys = Array.from({ length: 20 }, () => ({ press_key: { key: "down" } }));
  await send(mac, "20 keys in one step list", "run_steps", steps(keys, { delivery_mode: "foreground" }), true);
  assert.equal(desktop.windowReads, 1, "one window read for a step list with one window");
  const unclear = { script: script("name", "foreground") };
  await send(mac, "script with an unclear window, no hidden window", "run_script", unclear, true);
  await sentFallback("a visible window keeps the foreground retry", fallback, true);
  desktop.shown = false;
  await send(linux, "click on another system", "click", click, true);
  desktop.spaces = [];
  await send(mac, "minimized window with no desktop", "click", click, true);
  await send(mac, "script with an unclear window, one closed window", "run_script", unclear, true);
  desktop.spaces = [4];
  desktop.shown = null;
  await send(mac, "desktop not known", "click", click, true);
  desktop.shown = false;
  desktop.listed = false;
  await send(mac, "window not in the list", "click", click, true);
  desktop.listed = true;
  desktop.readable = false;
  await send(mac, "window list fails", "click", click, true);
  desktop.readable = true;

  const hidden = read(await mac.call("bring_to_front", GUEST));
  assert.ok(hidden.isError && hidden.texts[0]?.startsWith("The window is not visible"), "a hidden window says so");
  assert.ok(hidden.texts[0]?.includes(HIDDEN_ACTIVATION), "the driver message stays");
  assert.ok(String(hidden.structured.message).startsWith("The window is not visible"), "the report says so too");
  results.push({ name: "other desktop, bring_to_front that shows nothing: tells the agent to ask the user" });

  desktop.activationShows = true;
  desktop.received.length = 0;
  const [front, clicked, after] = await Promise.all([
    mac.call("bring_to_front", GUEST),
    mac.call("click", click),
    mac.call("get_window_state", GUEST),
  ]);
  assert.deepEqual(desktop.received, ["bring_to_front", "click", "get_window_state"], "the calls keep their order");
  assert.equal(read(front).texts[0], "Brought exact window 601 for pid 6161 to the foreground.");
  assert.deepEqual(read(clicked).texts[0], "Posted", "a click right after a successful bring_to_front is sent");
  assert.equal(read(after).structured.window_id, GUEST.window_id, "the next call gets its own answer");
  results.push({ name: "other desktop, bring_to_front that shows the window: the waiting click is sent" });
  await send(mac, "window on the visible desktop", "click", click, true);
  return results;
}

const CALENDAR = { pid: 5151, window_id: 501, title: "Calendar" };
const SAVE_WINDOW = { pid: 5151, window_id: 502, title: "Save As" };
const UNTITLED = { pid: 5151, window_id: 503, title: "" };
const CALENDAR_TREE = '- [0] frame "Calendar" [actions=[doDefault]]\n  - [1] push button "New event" [actions=[press]]';
const NO_CHANGE = "no change since s0000000b. Use snapshot_id s0000000c in element_tokens (s0000000c:N).";
const CALENDAR_ELEMENTS = [
  { depth: 0, element_index: 0, element_token: "s0000000b:0", label: "Calendar", role: "frame" },
  { depth: 1, element_index: 1, element_token: "s0000000b:1", label: "New event", role: "push button" },
  { depth: 1, element_index: 2, element_token: "s0000000b:2", role: "panel" },
];

const TREES: Record<string, DynamicRecord> = {
  tree: { tree_markdown: CALENDAR_TREE },
  since: { tree_diff: NO_CHANGE, since: "s0000000b", since_status: "no_change" },
  elements: { elements: CALENDAR_ELEMENTS, observations: [] },
  gtk: { tree_markdown: '- frame = "Calendar"\n  - [0] push button "New event" [actions=[press]]' },
  nested: { tree_markdown: `${CALENDAR_TREE}\n  - [2] dialog "Save As" [actions=[doDefault]]` },
  own: { tree_markdown: '- [0] dialog "Save As" [actions=[doDefault]]\n  - [1] push button "Save" [actions=[press]]' },
  popup: { tree_markdown: CALENDAR_TREE, popup: true },
  every: { tree_markdown: `${CALENDAR_TREE}\n- [2] frame "Save As (Private)" [actions=[doDefault]]` },
  unnamed: { tree_markdown: `${CALENDAR_TREE}\n- [2] frame "" [actions=[doDefault]]` },
  unlabeled: { elements: [...CALENDAR_ELEMENTS, { depth: 0, element_index: 3, role: "frame" }] },
  chooser: { tree_markdown: `${CALENDAR_TREE}\n- color chooser = "Save As"` },
};

function appWindowRead(tool: unknown, args: DynamicRecord): DynamicRecord {
  const { title, ...address } = args.window_id === CALENDAR.window_id ? CALENDAR : SAVE_WINDOW;
  const tree = TREES[String(args.linux_tree)] ?? {};
  const header = `window_id=${address.window_id} pid=${address.pid} elements=2 walk_ms=9 snapshot_id=s0000000b`;
  const picture = args.include_screenshot === true ? { screenshot_width: 1280, screenshot_height: 800 } : {};
  const state = {
    ...address,
    window_title: title,
    element_count: 2,
    elements_complete: true,
    snapshot_id: "s0000000b",
    ...tree,
    ...picture,
  };
  const content = [
    text(`${header}\n\n${String(tree.tree_markdown ?? tree.tree_diff ?? "(tree is in structuredContent.elements)")}`),
    ...(args.include_screenshot === true ? [image(APP_PNG)] : []),
    ...(typeof args.screenshot_out_file === "string"
      ? [text(`window_id=${address.window_id} pid=${address.pid} size=1280x800 screenshot written to ${FILE}`)]
      : []),
  ];
  if (tool !== "run_steps") return { content, structuredContent: state };
  return {
    content: [text("run_steps: 1/1 steps ok"), ...content],
    structuredContent: { ok: true, observation: { ok: true, state } },
  };
}

async function checkWindowControls(client: LineClient, otherClient: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, string, DynamicRecord, "removed" | "kept"]> = [
    ["tree of another window", "get_window_state", { linux_tree: "tree" }, "removed"],
    ["no change after that read", "get_window_state", { linux_tree: "since" }, "removed"],
    ["element list of another window", "get_window_state", { linux_tree: "elements" }, "removed"],
    ["GTK tree of another window", "get_window_state", { linux_tree: "gtk" }, "removed"],
    ["tree with a picture", "get_window_state", { linux_tree: "tree", include_screenshot: true }, "removed"],
    ["read after a batch", "run_steps", { linux_tree: "tree", include_screenshot: true }, "removed"],
    ["dialog inside the tree of the main window", "get_window_state", { linux_tree: "nested" }, "kept"],
    ["no change after a correct read", "get_window_state", { linux_tree: "since" }, "kept"],
    ["own tree of the dialog", "get_window_state", { linux_tree: "own" }, "kept"],
    ["trees of all windows, own title with a suffix", "get_window_state", { linux_tree: "every" }, "kept"],
    ["trees of all windows, own title on another role", "get_window_state", { linux_tree: "chooser" }, "kept"],
    ["trees of all windows, own title empty", "get_window_state", { linux_tree: "unnamed" }, "kept"],
    ["elements of all windows, own label missing", "get_window_state", { linux_tree: "unlabeled" }, "kept"],
    ["tree with a picture file", "get_window_state", { linux_tree: "tree", screenshot_out_file: FILE }, "removed"],
    ["open menu", "get_window_state", { linux_tree: "popup" }, "kept"],
    ["main window", "get_window_state", { linux_tree: "tree", window_id: CALENDAR.window_id }, "kept"],
  ];
  const { title: _title, ...address } = SAVE_WINDOW;
  const unlisted = read(await client.call("get_window_state", { ...address, linux_tree: "tree" }));
  assert.ok(unlisted.texts.join().includes("New event"), "a title that no known window has changes nothing");
  await client.call("list_windows", { linux_windows: "untitled" });
  for (const tap of [client, otherClient]) await tap.call("list_windows", { linux_windows: true });
  const other = read(await otherClient.call("get_window_state", { ...address, linux_tree: "tree" }));
  assert.ok(other.texts.join().includes("New event"), "other platforms keep the driver answer");
  const results: DynamicRecord[] = [];
  for (const [name, tool, args, controls] of cases) {
    const answer = read(await client.call(tool, { ...address, ...args }));
    const { observation } = answer.structured;
    const state =
      isDynamicRecord(observation) && isDynamicRecord(observation.state) ? observation.state : answer.structured;
    const removed = controls === "removed";
    const said = JSON.stringify(answer);
    assert.equal(/New event|s0000000[bc]/u.test(said), !removed, `${name}: controls`);
    assert.equal(state.elements_complete, !removed, `${name}: complete`);
    assert.equal(typeof state.message, removed ? "string" : "undefined", `${name}: note in the structured result`);
    assert.deepEqual(answer.pictures, args.include_screenshot === true ? [APP_PNG] : [], `${name}: picture`);
    if (removed)
      assert.equal(
        said.includes("Use the picture in this answer"),
        args.include_screenshot === true,
        `${name}: advice`,
      );
    const captions = answer.texts.filter((value) => value.includes("screenshot written to")).length;
    assert.equal(captions, args.screenshot_out_file ? 1 : 0, `${name}: picture file`);
    assert.equal(answer.isError, false, `${name}: isError`);
    results.push({ name, controls });
  }
  return results;
}

function windowSearch(tool: unknown, args: DynamicRecord): DynamicRecord {
  if (tool !== "list_windows")
    return { content: [text(NO_WINDOW)], isError: true, structuredContent: { code: "tool_invocation_failed" } };
  const windows = args.app === "Orders" ? [APP_WINDOW] : [];
  return { content: [text(`Found ${windows.length} windows:`)], structuredContent: { windows } };
}

function driverResult(tool: unknown, args: DynamicRecord): DynamicRecord {
  if (args.window_search === true) return windowSearch(tool, args);
  if (args.linux_windows === "untitled")
    return { content: [text("1 window")], structuredContent: { windows: [{ ...SAVE_WINDOW, title: "" }] } };
  if (args.linux_windows === true)
    return { content: [text("2 windows")], structuredContent: { windows: [CALENDAR, SAVE_WINDOW, UNTITLED] } };
  if (typeof args.linux_tree === "string") return appWindowRead(tool, args);
  if (typeof tool === "string" && typeof args.typed === "number")
    return incompleteTyping(tool, args.typed, args.unnamed !== true);
  if (tool === "launch_app") return launchResult(args);
  if (typeof tool === "string" && typeof args.disabled === "string") return disabledRefusal(tool, args.disabled);
  if (typeof tool === "string" && typeof args.prompt_owner === "string") return promptRefusal(tool, args.prompt_owner);
  if (typeof tool === "string" && typeof args.failed_click === "string")
    return failedElementClick(tool, args.failed_click);
  if (typeof tool === "string" && typeof args.interrupted === "string")
    return interruptedInput(tool, args.interrupted, args.caught === true);
  if (typeof tool === "string" && typeof args.wayland_refusal === "string") return refusedWaylandInput(tool, args);
  if (tool === "get_window_state") return windowRead(args);
  if (tool === "zoom")
    return {
      content: [image(ZOOM_JPEG, "image/jpeg"), text(ZOOM_TEXT)],
      structuredContent: { width: 400, height: 200, format: "jpeg", mime_type: "image/jpeg" },
    };
  if (tool === "verify_state")
    return {
      content: [
        text("verify_state: satisfied after 2 sample(s) in 210 ms"),
        ...(args.include_screenshot === true ? [image(SCREEN_PNG)] : []),
      ],
      structuredContent: { status: "satisfied", stable: true, samples: 2 },
    };
  if (tool === "run_script")
    return {
      content: [
        text('run_script: ok in 90 ms, 2 driver call(s)\nreturn value: {"orders":3}'),
        ...(String(args.script).includes("getState()") ? [image(SCREEN_PNG), image(APP_PNG)] : []),
      ],
      structuredContent: { ok: true, value: { orders: 3 }, driver_calls: 2 },
    };
  if (tool === "get_desktop_state")
    return { content: [text("desktop"), image(DESKTOP_PNG)], structuredContent: { screenshot_width: 1920 } };
  if (tool === "run_steps") {
    const read = windowRead(isDynamicRecord(args.observe) ? args.observe : {});
    return {
      content: [
        text("1 step ok\nobservation: get_window_state ok (below)"),
        ...read.content,
        image(ZOOM_JPEG, "image/jpeg"),
        text(ZOOM_TEXT),
        image(DESKTOP_PNG),
      ],
      structuredContent: {
        steps: [{ tool: "press_key", ok: true }],
        observation: { ok: true, tool: "get_window_state", state: read.structuredContent },
      },
      isError: isDynamicRecord(args.observe) && args.observe.include_accessibility_tree === false,
    };
  }
  return { content: [text("clicked")], structuredContent: { effect: "confirmed" } };
}

class LineClient {
  readonly #socket: Socket;
  readonly #waiting: Array<(answer: DynamicRecord) => void> = [];

  constructor(address: string) {
    this.#socket = connect(address);
    createInterface({ input: this.#socket }).on("line", (line) => {
      const answer = parseAnswerLine(line);
      assert.ok(answer);
      this.#waiting.shift()?.(answer);
    });
  }

  call(name: string, args: DynamicRecord): Promise<DynamicRecord> {
    return new Promise((resolveAnswer) => {
      this.#waiting.push(resolveAnswer);
      this.#socket.write(`${JSON.stringify({ method: "call", name, args, session_id: "e2e" })}\n`);
    });
  }

  close(): void {
    this.#socket.destroy();
  }
}

const AGENT = "agent";
const PICTURE_ONLY = { include_accessibility_tree: false, include_screenshot: true };

async function checkRecoveryReads(
  windowsClient: LineClient,
  otherClient: LineClient,
  batches: DynamicRecord[],
): Promise<DynamicRecord[]> {
  const results: DynamicRecord[] = [];
  const click = { tool: "click", args: { ...APP_WINDOW, x: 300, y: 200 } };
  const check = async (name: string, client: LineClient, args: DynamicRecord, observe: unknown) => {
    await client.call("run_steps", args);
    const sent = batches.at(-1);
    assert.deepEqual(sent, observe === undefined ? args : { ...args, observe }, name);
    results.push({ name });
  };
  const session = (label: string) => ({ session: label });

  await check("a click with no picture gets a picture only", windowsClient, { steps: [click] }, PICTURE_ONLY);
  await check("the picture of that read is known", windowsClient, { steps: [click] }, undefined);
  await check("another session has no picture", windowsClient, { ...session("b"), steps: [click] }, PICTURE_ONLY);
  await check("another platform stays as it is", otherClient, { steps: [click] }, undefined);

  await windowsClient.call("get_window_state", { ...APP_WINDOW, ...session("c") });
  await check("a read with a picture is enough", windowsClient, { ...session("c"), steps: [click] }, undefined);
  await windowsClient.call("get_window_state", { ...APP_WINDOW, ...session("c"), include_screenshot: false });
  await check("a read with no picture drops it", windowsClient, { ...session("c"), steps: [click] }, PICTURE_ONLY);
  await windowsClient.call("end_session", session("c"));
  await check("an ended session has no picture", windowsClient, { ...session("c"), steps: [click] }, PICTURE_ONLY);

  const inherited = { ...session("d"), ...APP_WINDOW, steps: [{ press_key: { key: "a" } }, { click: { x: 1, y: 2 } }] };
  await check("a step takes the window of the batch", windowsClient, inherited, PICTURE_ONLY);
  const drag = { drag: { ...APP_WINDOW, from_x: 1, from_y: 2, to_x: 3, to_y: 4 } };
  await check("a drag needs a picture", windowsClient, { ...session("e"), steps: [drag] }, PICTURE_ONLY);
  await check(
    "a refused observe is no observe",
    windowsClient,
    { ...session("f"), steps: [click], observe: false },
    PICTURE_ONLY,
  );

  const unchanged: Array<[string, DynamicRecord]> = [
    ["an own observe stays", { steps: [click], observe: { query: "Save" } }],
    ["a key press needs no picture", { steps: [{ press_key: { ...APP_WINDOW, key: "a" } }] }],
    ["a desktop click needs no window picture", { steps: [{ click: { x: 1, y: 2, scope: "desktop" } }] }],
    ["a click in a zoom stays", { steps: [{ click: { ...click.args, from_zoom: true } }] }],
    ["a named element stays", { steps: [{ click: { ...APP_WINDOW, name: "Save" } }, click] }],
    ["a check stays", { steps: [{ ...click, expect: [{ text: "Saved" }] }] }],
    ["a read step stays", { steps: [click, { tool: "get_window_state", args: APP_WINDOW }] }],
  ];
  for (const [name, args] of unchanged) await check(name, windowsClient, { ...session(name), ...args }, undefined);
  return results;
}

const FRONT_CLICK = "call bring_to_front with its pid and window_id";
const ELEMENT_CLICK = "call click with its element_token";

async function checkDisabledControls(client: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, string, string, string | null]> = [
    ["a disabled press names the front click", "click", "press", FRONT_CLICK],
    ["a disabled press in a batch names the front click", "run_steps", "press", FRONT_CLICK],
    ["a disabled value names no front click", "set_value", "press", ELEMENT_CLICK],
    ["a control disabled only in the background keeps the driver answer", "click", "background", null],
    ["a batch step disabled only in the background keeps the driver answer", "run_steps", "background", null],
    ["another refused action keeps the driver answer", "click", "context", null],
    ["a refusal of another platform keeps the driver answer", "click", "linux", null],
    ["another tool keeps the driver answer", "double_click", "press", null],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, tool, disabled, advice] of cases) {
    const answer = read(await client.call(tool, { disabled }));
    const steps = Array.isArray(answer.structured.steps) ? answer.structured.steps.filter(isDynamicRecord) : [];
    const step = steps.find((item) => item.ok === false);
    const { code, hint, next_call: nextCall } = step ?? answer.structured;
    const [first = ""] = answer.texts;
    assert.equal(answer.isError, true, `${name}: stays an error`);
    assert.equal(code, "element_disabled", `${name}: keeps the code`);
    assert.ok(String(answer.structured.message).startsWith(first), `${name}: the message has the same text`);
    assert.equal(first.startsWith("The driver sent nothing to this control."), advice !== null, `${name}: first words`);
    assert.equal(hint === DRIVER_HINT, advice === null, `${name}: hint`);
    assert.equal(nextCall === undefined, advice !== null, `${name}: next call`);
    if (advice !== null) {
      assert.ok(first.includes(advice), `${name}: advice`);
      assert.equal(first.split(DRIVER_HINT).length - 1, 1, `${name}: keeps the advice of the driver once`);
      assert.equal(first.includes(FRONT_CLICK), advice === FRONT_CLICK, `${name}: front click`);
      assert.ok(first.includes("Driver message: ") && first.includes(DISABLED_REFUSAL), `${name}: driver text`);
    }
    if (step) {
      assert.ok(first.includes(EARLIER_STEP), `${name}: says that an earlier step ran`);
      assert.deepEqual(steps[0], { tool: "click", ok: true }, `${name}: keeps the earlier step`);
    }
    results.push({ name, text: first });
  }
  return results;
}

async function checkRefusedWaylandInput(client: LineClient): Promise<DynamicRecord[]> {
  const token = { element_token: "s00000001:7" };
  const element = '[7] button "Main Menu"';
  const background = { wayland_refusal: "background" };
  const foreground = { wayland_refusal: "foreground" };
  const cases: Array<[string, string, DynamicRecord, boolean]> = [
    ["a refused background element click names the toggle button", "click", { ...background, ...token }, true],
    ["a refused foreground element click names the toggle button", "click", { ...foreground, ...token }, true],
    ["a refused background click at a point keeps the driver answer", "click", { ...background, x: 5, y: 5 }, false],
    ["refused background typing keeps the driver answer", "type_text", { ...background, text: "a" }, false],
    [
      "a refused background element click in a batch names the toggle button",
      "run_steps",
      { ...background, failed_tool: "click", element },
      true,
    ],
    [
      "a refused foreground element click in a batch names the toggle button",
      "run_steps",
      { ...foreground, failed_tool: "click", element },
      true,
    ],
    [
      "a refused background click at a point in a batch keeps the driver answer",
      "run_steps",
      { ...background, failed_tool: "click" },
      false,
    ],
    [
      "refused background typing in a batch keeps the driver answer",
      "run_steps",
      { ...background, failed_tool: "type_text", element },
      false,
    ],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, tool, args, advised] of cases) {
    const answer = read(await client.call(tool, args));
    const [first = ""] = answer.texts;
    const [step] = Array.isArray(answer.structured.steps) ? answer.structured.steps.filter(isDynamicRecord) : [];
    const report = step ?? answer.structured;
    assert.equal(answer.isError, true, `${name}: stays an error`);
    assert.equal(first.startsWith("The driver sent no pointer click"), advised, `${name}: first words`);
    assert.equal(first.includes(TOGGLE_BUTTON_CLICK), advised, `${name}: advice`);
    assert.equal(report.hint === RETRY_FOREGROUND, !advised, `${name}: hint`);
    assert.equal(Object.hasOwn(report, "next_call"), !advised, `${name}: next call`);
    results.push({ name, text: first });
  }
  return results;
}

async function checkUnlistedApps(gnome: LineClient, other: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, LineClient, string, DynamicRecord, boolean]> = [
    ["an empty window list on GNOME Wayland says to open the app again", gnome, "list_windows", { app: "none" }, true],
    ["a window list with a window on GNOME Wayland stays the same", gnome, "list_windows", { app: "Orders" }, false],
    ["a process with no window on GNOME Wayland says to open the app again", gnome, "press_key", { pid: 7 }, true],
    ["an empty window list on another desktop stays the same", other, "list_windows", { app: "none" }, false],
    ["a process with no window on another desktop stays the same", other, "press_key", { pid: 7 }, false],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, client, tool, args, advised] of cases) {
    const answer = read(await client.call(tool, { ...args, window_search: true }));
    const [first = ""] = answer.texts;
    const failed = tool !== "list_windows";
    const driverText = failed ? NO_WINDOW : args.app === "none" ? "Found 0 windows:" : "Found 1 windows:";
    assert.equal(answer.isError, failed, `${name}: result kind`);
    assert.equal(first.includes(OPEN_AGAIN), advised, `${name}: advice`);
    assert.ok(advised ? first.endsWith(`\nDriver message: ${driverText}`) : first === driverText, `${name}: text`);
    assert.equal(String(answer.structured.message).includes(OPEN_AGAIN), advised, `${name}: structured message`);
    if (!failed) assert.ok(Array.isArray(answer.structured.windows), `${name}: keeps the window list`);
    results.push({ name, text: first });
  }
  return results;
}

async function checkPasswordHelper(kde: LineClient, other: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, LineClient, string, string, boolean]> = [
    ["a click that the KDE password helper stops says how to check it", kde, "click", KDE_HELPER, true],
    ["typing that the KDE password helper stops says it too", kde, "type_text", `org.kde.${KDE_HELPER}`, true],
    ["a step that the KDE password helper stops says it too", kde, "run_steps", KDE_HELPER, true],
    ["another password window on KDE keeps the driver answer", kde, "click", "pinentry-qt", false],
    ["another desktop keeps the driver answer", other, "click", KDE_HELPER, false],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, client, tool, owner, advised] of cases) {
    const answer = read(await client.call(tool, { prompt_owner: owner, text: "a" }));
    const steps = Array.isArray(answer.structured.steps) ? answer.structured.steps.filter(isDynamicRecord) : [];
    const [first = ""] = answer.texts;
    assert.equal(answer.isError, true, `${name}: stays an error`);
    assert.equal(first.includes(HELPER_ADVICE), advised, `${name}: advice`);
    assert.equal(first.includes(HELPER_LATER_ADVICE), advised, `${name}: advice for a later question`);
    assert.ok(first.includes(`consent prompt (${owner}), so nothing was sent`), `${name}: keeps the driver text`);
    assert.ok(String(answer.structured.message).startsWith(first), `${name}: the message has the same text`);
    assert.equal((steps[1] ?? answer.structured).hint === PROMPT_HINT, !advised, `${name}: hint`);
    const { refusal } = answer.structured;
    if (steps.length > 0) assert.deepEqual(steps[0], { tool: "click", ok: true }, `${name}: keeps the earlier step`);
    else assert.ok(isDynamicRecord(refusal) && refusal.owner === owner, `${name}: keeps the refusal`);
    results.push({ name, text: first });
  }
  return results;
}

async function checkUnsentClicks(client: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, string, string, boolean]> = [
    ["a click that X11 refused names the toggle button", "click", "first request", true],
    ["a click that X11 refused in a batch names the toggle button", "run_steps", "first request", true],
    ["a click that failed after an earlier request keeps the driver answer", "click", "later request", false],
    ["a batch click that failed after an earlier request keeps the driver answer", "run_steps", "later request", false],
    ["another X11 error keeps the driver answer", "click", "other request", false],
    ["another tool keeps the driver answer of a refused click", "double_click", "first request", false],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, tool, failure, advised] of cases) {
    const answer = read(await client.call(tool, { failed_click: failure }));
    const steps = Array.isArray(answer.structured.steps) ? answer.structured.steps.filter(isDynamicRecord) : [];
    const [first = ""] = answer.texts;
    assert.equal(answer.isError, true, `${name}: stays an error`);
    assert.equal(first.startsWith("The driver sent no pointer click"), advised, `${name}: first words`);
    assert.equal(first.includes(TOGGLE_BUTTON_CLICK), advised, `${name}: advice`);
    assert.equal(first.includes(POSITION_CLICK), advised, `${name}: advice with no toggle button`);
    assert.ok(first.includes("AT-SPI element click failed"), `${name}: keeps the driver text`);
    assert.ok(String(answer.structured.message).startsWith(first), `${name}: the message has the same text`);
    if (tool === "run_steps") {
      assert.ok(first.includes(EARLIER_STEP), `${name}: says that an earlier step ran`);
      assert.deepEqual(steps[0], { tool: "click", ok: true }, `${name}: keeps the earlier step`);
      const said = String(steps[1]?.message);
      assert.equal(said.startsWith("The driver sent no pointer click"), advised, `${name}: step message`);
      assert.ok(answer.texts.includes(TREE), `${name}: keeps the window text`);
    }
    results.push({ name, text: first });
  }
  return results;
}

async function checkMenuStops(client: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, string, DynamicRecord, boolean]> = [
    ["a script that a menu stopped says how to continue", "run_script", { interrupted: MENU_STOP }, true],
    ["a step list that a menu stopped says how to continue", "run_steps", { interrupted: MENU_STOP }, true],
    ["a script that caught the menu stop says it too", "run_script", { interrupted: MENU_STOP, caught: true }, true],
    ["a second press that a menu stopped says it too", "run_steps", { interrupted: SECOND_PRESS_STOP }, true],
    ["a click by position that a menu stopped says it too", "run_steps", { interrupted: PLACED_CLICK_STOP }, true],
    ["a script click by position that a menu stopped says it", "run_script", { interrupted: PLACED_CLICK_STOP }, true],
    ["a script that a dialog stopped keeps the driver answer", "run_script", { interrupted: MODAL_STOP }, false],
    ["a step list that a dialog stopped keeps the driver answer", "run_steps", { interrupted: MODAL_STOP }, false],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, tool, args, advised] of cases) {
    const caught = args.caught === true;
    const answer = read(await client.call(tool, args));
    const [first = ""] = answer.texts;
    assert.equal(answer.isError, !caught, `${name}: result kind`);
    assert.equal(first.startsWith("The app opened a menu"), advised, `${name}: first words`);
    assert.equal(first.includes(MENU_ADVICE), advised, `${name}: advice`);
    assert.ok(first.includes(String(args.interrupted)), `${name}: keeps the driver text`);
    assert.equal(String(answer.structured.message).includes(MENU_ADVICE), advised, `${name}: structured message`);
    if (caught) assert.equal(answer.structured.value, 3, `${name}: keeps the script result`);
    if (tool === "run_steps") assert.ok(answer.texts.includes(TREE), `${name}: keeps the window text`);
    results.push({ name, text: first });
  }
  return results;
}

async function checkIncompleteTyping(client: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, string, number, boolean]> = [
    ["typing with no visible change asks for the window list", "type_text", 0, true],
    ["typing with no visible change in a batch asks for the window list", "run_steps", 0, true],
    ["typing with no visible change and no window IDs names no next call", "type_text", 0, false],
    ["typing with no visible change and no window IDs in a batch names no next call", "run_steps", 0, false],
    ["a partly typed text keeps the driver answer", "type_text", 7, true],
    ["a partly typed text in a batch keeps the driver answer", "run_steps", 7, true],
  ];
  const results: DynamicRecord[] = [];
  const listWindows = { tool: "list_windows", arguments: { pid: APP_WINDOW.pid, session: "memo" } };
  for (const [name, tool, typed, namesWindow] of cases) {
    const answer = read(await client.call(tool, { typed, unnamed: !namesWindow }));
    const steps = Array.isArray(answer.structured.steps) ? answer.structured.steps.filter(isDynamicRecord) : [];
    const report = steps.find((item) => item.ok === false) ?? answer.structured;
    const serialized = JSON.stringify(answer);
    const [first = ""] = answer.texts;
    assert.equal(answer.isError, true, `${name}: stays an error`);
    const nextCall = typed > 0 ? READ_CHANGES : namesWindow ? listWindows : undefined;
    assert.deepEqual(report.next_call, nextCall, `${name}: next call`);
    if (typed === 0) {
      assert.equal(report.code, "effect_unconfirmed", `${name}: code`);
      assert.equal(report.retryable, false, `${name}: retryable`);
      assert.ok(String(report.message).includes("sent the keys for 651 character(s)"), `${name}: message`);
      assert.ok(HIDDEN_WINDOW_RULE.length <= FINISH_CHECK_ERROR_CHARS, "the finish check sees the whole rule");
      for (const said of [first, String(answer.structured.message), String(report.message)])
        assert.ok(said.startsWith(HIDDEN_WINDOW_RULE), `${name}: starts with the rule`);
      const target = namesWindow ? `window_id ${APP_WINDOW.window_id}` : "the window that you typed in";
      for (const said of [first, String(report.message)])
        for (const fact of [
          "Do not type the text again now",
          `find ${target}`,
          "is_on_screen",
          "call bring_to_front",
          "after the result of the first call",
          "two new reads of the visible window, both made after this answer",
          "A read from before you typed does not count",
          "it can then be there twice",
          "tell the user",
        ])
          assert.ok(said.includes(fact), `${name}: says "${fact}"`);
      assert.ok(String(report.hint).startsWith("Call list_windows"), `${name}: hint`);
      for (const wrong of [RETRY_REST, RESEND_REST, "delivered_chars", "retry_from_character", "delivered 0"])
        assert.ok(!serialized.includes(wrong), `${name}: no "${wrong}"`);
    } else {
      assert.equal(report.code, "type_text_incomplete", `${name}: code`);
      assert.ok(first.includes(`delivered ${typed} of 651`) && first.includes(RETRY_REST), `${name}: text`);
      assert.ok(String(report.hint).includes(RESEND_REST), `${name}: hint`);
      if (tool === "type_text") assert.equal(report.retry_from_character, typed, `${name}: offset`);
    }
    if (tool === "run_steps") {
      assert.ok(first.includes(EARLIER_STEP), `${name}: says that an earlier step ran`);
      assert.deepEqual(steps[0], { tool: "click", ok: true }, `${name}: keeps the earlier step`);
      assert.ok(answer.texts.includes(TREE), `${name}: keeps the window text`);
    }
    results.push({ name, text: first });
  }
  return results;
}

async function checkLateReadAfterStop(
  tap: CuaDriverActionTap,
  client: LineClient,
  batches: DynamicRecord[],
  holdRead: () => { held: Promise<void>; release: () => void },
): Promise<DynamicRecord> {
  const name = "a read that ends after a stop gives no picture to the next session";
  const steps = [{ tool: "click", args: { ...APP_WINDOW, x: 300, y: 200 } }];
  tap.turnStarted(AGENT, "thread");
  const { held, release } = holdRead();
  const read = client.call("get_window_state", APP_WINDOW);
  await held;
  await Effect.runPromise(tap.stopAgent(AGENT));
  release();
  await read;
  tap.turnEnded(AGENT, "thread");
  await client.call("run_steps", { steps });
  assert.deepEqual(batches.at(-1), { steps, observe: PICTURE_ONLY }, name);
  return { name };
}

async function checkStopDuringDesktopRead(
  tap: CuaDriverActionTap,
  client: LineClient,
  desktop: GuestDesktop,
  holdRead: (tool?: string) => { held: Promise<void>; release: () => void },
): Promise<DynamicRecord> {
  const name = "a stop during the desktop check sends nothing";
  desktop.shown = true;
  desktop.received.length = 0;
  tap.turnStarted(AGENT, "thread");
  const { held, release } = holdRead("list_windows");
  const click = client.call("click", { ...FRONT, x: 10, y: 10 });
  await held;
  await Effect.runPromise(tap.stopAgent(AGENT));
  release();
  const answer = await click;
  tap.turnEnded(AGENT, "thread");
  assert.equal(answer.ok, false, name);
  assert.ok(!String(answer.error).startsWith(NOTHING_SENT), `${name}: the answer is the stop answer`);
  assert.ok(!desktop.received.includes("click"), name);
  return { name };
}

async function checkDesktopAfterTypingWait(
  typist: LineClient,
  waiting: LineClient,
  other: LineClient,
  desktop: GuestDesktop,
  holdRead: (tool?: string) => { held: Promise<void>; release: () => void },
): Promise<DynamicRecord> {
  const name = "a desktop change while a call waits to type sends nothing";
  const typing = { ...FRONT, text: "a" };
  desktop.shown = true;
  const { held, release } = holdRead("type_text");
  const typed = typist.call("type_text", typing);
  await held;
  desktop.received.length = 0;
  const batch = waiting.call("run_steps", {
    ...FRONT,
    steps: [{ press_key: { key: "tab" } }, { type_text: { text: "b" } }],
  });
  for (let turn = 0; turn < 5; turn += 1) await other.call("get_window_state", GUEST);
  desktop.shown = false;
  release();
  await typed;
  const answer = await batch;
  assert.ok(!desktop.received.includes("run_steps"), name);
  assert.ok(String(answer.error).startsWith(NOTHING_SENT), name);
  assert.equal(read(await typist.call("type_text", typing)).isError, false, `${name}: the next agent can type`);
  return { name };
}

const CASES: Case[] = [
  {
    name: "unlocked read keeps a screen copy",
    tool: "get_window_state",
    args: APP_WINDOW,
    lock: "unlocked",
    pictures: [SCREEN_PNG],
    notes: 0,
    isError: false,
  },
  {
    name: "locked read drops a screen copy",
    tool: "get_window_state",
    args: APP_WINDOW,
    lock: "locked",
    pictures: [],
    notes: 1,
    isError: false,
  },
  {
    name: "lock that starts during the read",
    tool: "get_window_state",
    args: APP_WINDOW,
    lock: "locks",
    pictures: [],
    notes: 1,
    isError: false,
  },
  {
    name: "lock that ends during the read",
    tool: "get_window_state",
    args: APP_WINDOW,
    lock: "unlocks",
    pictures: [],
    notes: 1,
    isError: false,
  },
  {
    name: "locked read keeps the app's own pixels",
    tool: "get_window_state",
    args: { ...APP_WINDOW, own_pixels: true },
    lock: "locked",
    pictures: [APP_PNG],
    notes: 0,
    isError: false,
  },
  {
    name: "locked picture-only read is an error",
    tool: "get_window_state",
    args: { ...APP_WINDOW, include_accessibility_tree: false },
    lock: "locked",
    pictures: [],
    notes: 1,
    isError: true,
  },
  {
    name: "locked read to a file names no file",
    tool: "get_window_state",
    args: { ...APP_WINDOW, screenshot_out_file: FILE },
    lock: "locked",
    pictures: [],
    notes: 1,
    isError: false,
  },
  {
    name: "locked picture-only read to a file is an error",
    tool: "get_window_state",
    args: { ...APP_WINDOW, include_accessibility_tree: false, screenshot_out_file: FILE },
    lock: "locked",
    pictures: [],
    notes: 1,
    isError: true,
  },
  {
    name: "locked batch drops the end read and the zoom only",
    tool: "run_steps",
    args: { ...APP_WINDOW, steps: [], observe: {} },
    lock: "locked",
    pictures: [DESKTOP_PNG],
    notes: 1,
    isError: false,
  },
  {
    name: "locked batch keeps the app's own pixels and drops the zoom",
    tool: "run_steps",
    args: { ...APP_WINDOW, steps: [], observe: { own_pixels: true } },
    lock: "locked",
    pictures: [APP_PNG, DESKTOP_PNG],
    notes: 1,
    isError: false,
  },
  {
    name: "unlocked batch keeps all pictures",
    tool: "run_steps",
    args: { ...APP_WINDOW, steps: [], observe: {} },
    lock: "unlocked",
    pictures: [SCREEN_PNG, ZOOM_JPEG, DESKTOP_PNG],
    notes: 0,
    isError: false,
  },
  {
    name: "locked zoom is refused",
    tool: "zoom",
    args: APP_WINDOW,
    lock: "locked",
    pictures: [],
    notes: 1,
    isError: true,
  },
  {
    name: "unlocked zoom passes",
    tool: "zoom",
    args: APP_WINDOW,
    lock: "unlocked",
    pictures: [ZOOM_JPEG],
    notes: 0,
    isError: false,
  },
  {
    name: "locked check with a picture keeps its result only",
    tool: "verify_state",
    args: { ...APP_WINDOW, expect: [], include_screenshot: true },
    lock: "locked",
    pictures: [],
    notes: 1,
    isError: false,
  },
  {
    name: "locked check with no picture has no note",
    tool: "verify_state",
    args: { ...APP_WINDOW, expect: [] },
    lock: "locked",
    pictures: [],
    notes: 0,
    isError: false,
  },
  {
    name: "unlocked check keeps its picture",
    tool: "verify_state",
    args: { ...APP_WINDOW, expect: [], include_screenshot: true },
    lock: "unlocked",
    pictures: [SCREEN_PNG],
    notes: 0,
    isError: false,
  },
  {
    name: "locked script keeps its result only",
    tool: "run_script",
    args: { script: "const s = await app.getState(); return { orders: 3 }" },
    lock: "locked",
    pictures: [],
    notes: 1,
    isError: false,
  },
  {
    name: "locked script that saves a picture gets the note",
    tool: "run_script",
    args: { script: "await app.getState({ screenshot_out_file: path })" },
    lock: "locked",
    pictures: [],
    notes: 1,
    isError: false,
  },
  {
    name: "locked script with no picture has no note",
    tool: "run_script",
    args: { script: "return await app.query({ role: 'button' })" },
    lock: "locked",
    pictures: [],
    notes: 0,
    isError: false,
  },
  {
    name: "unlocked script keeps its pictures",
    tool: "run_script",
    args: { script: "await app.getState()" },
    lock: "unlocked",
    pictures: [SCREEN_PNG, APP_PNG],
    notes: 0,
    isError: false,
  },
  {
    name: "locked desktop picture passes",
    tool: "get_desktop_state",
    args: {},
    lock: "locked",
    pictures: [DESKTOP_PNG],
    notes: 0,
    isError: false,
  },
  {
    name: "locked click passes",
    tool: "click",
    args: { ...APP_WINDOW, x: 10, y: 10 },
    lock: "locked",
    pictures: [],
    notes: 0,
    isError: false,
  },
];

function read(answer: DynamicRecord) {
  assert.ok(isDynamicRecord(answer.result) && Array.isArray(answer.result.content));
  const items = answer.result.content.filter(isDynamicRecord);
  const texts = items.flatMap((item) => (typeof item.text === "string" ? [item.text] : []));
  return {
    pictures: items.flatMap((item) => (item.type === "image" ? [String(item.data)] : [])),
    texts,
    notes: texts.filter((value) => value.startsWith("screenshot unavailable: Windows is locked")).length,
    isError: answer.result.isError === true,
    structured: isDynamicRecord(answer.result.structuredContent) ? answer.result.structuredContent : {},
  };
}

async function main(): Promise<void> {
  mkdirSync(OUT, { recursive: true });
  const work = await mkdtemp(join(tmpdir(), "openbot-locked-screen-e2e-"));
  const address = (name: string) =>
    process.platform === "win32" ? `\\\\.\\pipe\\openbot-locked-${process.pid}-${name}` : join(work, `${name}.sock`);
  let locked = false;
  let lockAtAnswer = false;
  const batches: DynamicRecord[] = [];
  const guestDesktop = new GuestDesktop();
  let onGuestDesktop = false;
  let heldRead: ((answer: () => void) => void) | null = null;
  let heldTool = "get_window_state";
  const holdRead = (tool = "get_window_state") => {
    heldTool = tool;
    let release: () => void = () => undefined;
    const held = new Promise<void>((reached) => {
      heldRead = (answer) => {
        release = answer;
        reached();
      };
    });
    return { held, release: () => release() };
  };
  const driver = createServer((socket) => {
    socket.on("error", () => undefined);
    createInterface({ input: socket }).on("line", (line) => {
      const request = parseAnswerLine(line);
      assert.ok(request);
      locked = lockAtAnswer;
      const args = isDynamicRecord(request.args) ? request.args : {};
      if (request.name === "run_steps") batches.push(args);
      const answer = () => {
        const result = onGuestDesktop
          ? guestDesktop.answer(String(request.name), args, request.session_id === "e2e")
          : driverResult(request.name, args);
        socket.write(`${JSON.stringify({ ok: true, result })}\n`);
      };
      if (heldRead && request.name === heldTool) {
        heldRead(answer);
        heldRead = null;
      } else answer();
    });
  });
  const guarded = new CuaDriverActionTap(Date.now, null, false, process.platform, () => locked);
  const unguarded = new CuaDriverActionTap();
  const windowsTap = new CuaDriverActionTap(Date.now, null, false, "win32");
  const linuxTap = new CuaDriverActionTap(Date.now, null, false, "linux");
  const gnomeTap = new CuaDriverActionTap(Date.now, null, false, "linux", undefined, null, "gnome");
  const kdeTap = new CuaDriverActionTap(Date.now, null, false, "linux", undefined, null, "kde");
  const opened: string[][] = [];
  let openFails = false;
  const recordOpen: OpenFinderFolders = (folders) => {
    if (openFails) {
      openFails = false;
      return Effect.fail(new CuaDriverFailure({ cause: new Error("open failed") }));
    }
    return Effect.sync(() => {
      opened.push([...folders]);
    });
  };
  const macTap = new CuaDriverActionTap(Date.now, null, false, "darwin", undefined, recordOpen);
  const clients: LineClient[] = [];
  const results: DynamicRecord[] = [];
  let passed = false;
  try {
    await new Promise<void>((listening) => driver.listen(address("driver"), listening));
    await Effect.runPromise(guarded.listen({ upstream: address("driver"), tap: address("tap") }));
    await Effect.runPromise(unguarded.listen({ upstream: address("driver"), tap: address("plain-tap") }));
    await Effect.runPromise(
      windowsTap.listen({ upstream: address("driver"), tap: address("windows-tap"), agentAddress: address }),
    );
    await Effect.runPromise(linuxTap.listen({ upstream: address("driver"), tap: address("linux-tap") }));
    await Effect.runPromise(gnomeTap.listen({ upstream: address("driver"), tap: address("gnome-tap") }));
    await Effect.runPromise(kdeTap.listen({ upstream: address("driver"), tap: address("kde-tap") }));
    const gnomeClient = new LineClient(address("gnome-tap"));
    const kdeClient = new LineClient(address("kde-tap"));
    const windowsClient = new LineClient(address("windows-tap"));
    const linuxClient = new LineClient(address("linux-tap"));
    clients.push(gnomeClient, kdeClient, windowsClient, linuxClient);
    results.push(...(await checkUnlistedApps(gnomeClient, linuxClient)));
    results.push(...(await checkPasswordHelper(kdeClient, linuxClient)));
    results.push(...(await checkRecoveryReads(windowsClient, linuxClient, batches)));
    results.push(...(await checkWindowControls(linuxClient, windowsClient)));
    await Effect.runPromise(
      macTap.listen({
        upstream: address("driver"),
        tap: address("mac-tap"),
        agentAddress: (id) => address(`mac-${id}`),
      }),
    );
    const macClient = new LineClient(address("mac-tap"));
    clients.push(macClient);
    results.push(
      ...(await checkFinderFolders(macClient, linuxClient, work, opened, () => {
        openFails = true;
      })),
    );
    onGuestDesktop = true;
    results.push(...(await checkOtherDesktop(macClient, linuxClient, guestDesktop)));
    const macAgentAddress = macTap.addressFor(AGENT);
    assert.ok(macAgentAddress);
    while (!macTap.openAddresses().includes(macAgentAddress)) await new Promise(setImmediate);
    const macAgentClient = new LineClient(macAgentAddress);
    clients.push(macAgentClient);
    results.push(await checkDesktopAfterTypingWait(macClient, macAgentClient, linuxClient, guestDesktop, holdRead));
    results.push(await checkStopDuringDesktopRead(macTap, macAgentClient, guestDesktop, holdRead));
    onGuestDesktop = false;
    const agentAddress = windowsTap.addressFor(AGENT);
    assert.ok(agentAddress);
    while (!windowsTap.openAddresses().includes(agentAddress)) await new Promise(setImmediate);
    const agentClient = new LineClient(agentAddress);
    clients.push(agentClient);
    results.push(await checkLateReadAfterStop(windowsTap, agentClient, batches, holdRead));

    const client = new LineClient(address("tap"));
    const plainClient = new LineClient(address("plain-tap"));
    clients.push(client, plainClient);
    results.push(...(await checkDisabledControls(plainClient)));
    results.push(...(await checkUnsentClicks(plainClient)));
    results.push(...(await checkMenuStops(plainClient)));
    results.push(...(await checkRefusedWaylandInput(plainClient)));
    results.push(...(await checkIncompleteTyping(plainClient)));

    locked = true;
    lockAtAnswer = true;
    const before = read(await plainClient.call("get_window_state", APP_WINDOW));
    assert.deepEqual(before.pictures, [SCREEN_PNG], "without the lock check the wrong picture reaches the agent");
    results.push({ name: "no lock check: the screen copy reaches the agent", pictures: before.pictures.length });

    for (const { name, tool, args, lock, pictures, notes, isError } of CASES) {
      locked = lock === "locked" || lock === "unlocks";
      lockAtAnswer = lock === "locked" || lock === "locks";
      const answer = read(await client.call(tool, args));
      assert.deepEqual(answer.pictures, pictures, `${name}: pictures`);
      assert.equal(answer.notes, notes, `${name}: notes`);
      assert.equal(answer.isError, isError, `${name}: isError`);
      const serialized = JSON.stringify(answer);
      if (notes > 0 && !pictures.includes(APP_PNG)) {
        assert.ok(!serialized.includes("screenshot_width"), `${name}: no picture size`);
        assert.ok(!serialized.includes("orders.png"), `${name}: no picture file`);
      }
      if (tool === "get_window_state" && args.include_accessibility_tree !== false) {
        assert.ok(answer.texts.includes(TREE), `${name}: the window text stays`);
        assert.equal(answer.structured.snapshot_id, "s0000000a", `${name}: the snapshot stays`);
      }
      if (tool === "run_script") {
        assert.deepEqual(answer.structured.value, { orders: 3 }, `${name}: the script result stays`);
        const savesPicture = String(args.script).includes("screenshot_out_file");
        assert.equal(serialized.includes("The image file that this call wrote"), savesPicture, `${name}: file note`);
      }
      if (tool === "verify_state")
        assert.equal(answer.structured.status, "satisfied", `${name}: the check result stays`);
      results.push({ name, pictures: answer.pictures.length, notes: answer.notes, isError: answer.isError });
    }

    const fresh = { pid: 4242, window_id: 777 };
    locked = true;
    lockAtAnswer = true;
    await client.call("get_window_state", fresh);
    await client.call("click", { ...fresh, x: 1, y: 1 });
    assert.equal(guarded.lastPointer(60_000), null, "a removed picture places no cursor");
    await client.call("get_window_state", { ...fresh, own_pixels: true });
    await client.call("click", { ...fresh, x: 1, y: 1 });
    assert.equal(guarded.lastPointer(60_000)?.screenshotWidth, 1280, "the app's own picture places the cursor");
    results.push({ name: "only a kept picture places the cursor" });
    passed = true;
  } finally {
    for (const client of clients) client.close();
    await Effect.runPromise(guarded.close());
    await Effect.runPromise(unguarded.close());
    await Effect.runPromise(windowsTap.close());
    await Effect.runPromise(linuxTap.close());
    await Effect.runPromise(gnomeTap.close());
    await Effect.runPromise(kdeTap.close());
    await Effect.runPromise(macTap.close());
    await new Promise<void>((closed) => driver.close(() => closed()));
    await rm(work, { recursive: true, force: true });
    writeFileSync(join(OUT, "report.json"), `${JSON.stringify({ passed, results }, null, 2)}\n`);
  }
  process.stdout.write(`${results.length} checks passed. Report: ${join(OUT, "report.json")}\n`);
}

await main();
