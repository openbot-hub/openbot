import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { connect, createServer, type Socket } from "node:net";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { pathToFileURL } from "node:url";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { CLIENT_COMPUTER_LIMITS } from "@openbot/contracts/team-protocol/client-computer-v1";
import { Effect } from "effect";
import { CuaDriverActionTap } from "../src/main/cua-driver-action-tap";
import { CuaDriverFailure } from "../src/main/cua-driver-effects";
import type { OpenFinderFolders } from "../src/main/cua-driver-finder-folders";
import { parseAnswerLine } from "../src/main/cua-driver-structured-text";
import type { OpenWindow, OpenWindows } from "../src/main/windows-open-windows";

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
  "Call list_windows now, after this refusal and before you answer, and read the entry of every password helper, not only of the one that the driver names. Do this after each refusal";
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

const LAUNCH_TIMEOUT =
  'Launch of "C:\\\\Apps\\\\Dynamo.exe" timed out after 15s — the target likely has no registered handler and a blocking shell dialog appeared on the session desktop; aborted to keep the daemon responsive.';
const HELPER_TIMEOUT =
  "the standard-user launch helper did not finish within 12s; a blocking shell dialog likely appeared on the session desktop";
const ADMIN_LAUNCH_TIMEOUT = `Failed to launch: ${HELPER_TIMEOUT}`;
const ADMIN_NAME_TIMEOUT = `App "Dynamo" was not found in shell:AppsFolder or by Windows PATH/association lookup: ${HELPER_TIMEOUT}`;
const LAUNCH_REFUSED = "Failed to launch: The system cannot find the file specified. (0x80070002)";
const LAUNCH_ADVICE = "Do not launch it again before you call list_windows";
const SCRIPT_LAUNCH_ADVICE = "do not run the whole script again";
const FINISH_CHECK_RESULT_CHARS = 240;

function failedLaunch(tool: unknown, reason: string, caught: boolean): DynamicRecord {
  if (tool !== "run_script") return { content: [text(reason)], isError: true };
  const calls = [{ call: 1, op: "launch_app", line: 1, ok: false, ms: 15_030, detail: reason }];
  const log = `calls:\n  1. line 1 launch_app ERROR (15030 ms): ${reason}`;
  if (caught)
    return {
      content: [text(`run_script: ok in 15035 ms, 1 driver call(s)\nreturn value: null\n${log}`)],
      structuredContent: { ok: true, value: null, driver_calls: 1, calls },
    };
  const error = { kind: "exception", message: `launch_app failed: ${reason}`, call: 1, op: "launch_app" };
  return {
    content: [text(`run_script: ERROR (exception) at line 1, call 1 (launch_app): ${error.message}\n${log}`)],
    structuredContent: { code: "tool_invocation_failed", ok: false, driver_calls: 1, calls, error },
    isError: true,
  };
}

async function checkUnfinishedLaunches(client: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, string, DynamicRecord, boolean]> = [
    ["a launch with no answer in time can be open already", "launch_app", { failed_launch: LAUNCH_TIMEOUT }, true],
    ["a script launch with no answer in time says it too", "run_script", { failed_launch: LAUNCH_TIMEOUT }, true],
    ["a script that caught it says it too", "run_script", { failed_launch: LAUNCH_TIMEOUT, caught: true }, true],
    ["an administrator launch can be open already too", "launch_app", { failed_launch: ADMIN_LAUNCH_TIMEOUT }, true],
    ["an administrator launch by name says it too", "launch_app", { failed_launch: ADMIN_NAME_TIMEOUT }, true],
    ["an administrator script launch says it too", "run_script", { failed_launch: ADMIN_LAUNCH_TIMEOUT }, true],
    ["a refused launch keeps the driver answer", "launch_app", { failed_launch: LAUNCH_REFUSED }, false],
    ["a refused script launch keeps the driver answer", "run_script", { failed_launch: LAUNCH_REFUSED }, false],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, tool, args, advised] of cases) {
    const answer = read(await client.call(tool, args));
    const [first = ""] = answer.texts;
    const start = first.slice(0, FINISH_CHECK_RESULT_CHARS);
    assert.equal(answer.isError, args.caught !== true, `${name}: result kind`);
    assert.equal(start.includes(LAUNCH_ADVICE), advised, `${name}: advice comes first`);
    assert.equal(first.includes(SCRIPT_LAUNCH_ADVICE), advised && tool === "run_script", `${name}: script advice`);
    assert.ok(first.includes(String(args.failed_launch)), `${name}: keeps the driver text`);
    assert.equal(String(answer.structured.message).includes(LAUNCH_ADVICE), advised, `${name}: structured message`);
    if (tool === "launch_app") {
      const code = advised ? "effect_unconfirmed" : "tool_invocation_failed";
      assert.equal(answer.structured.code, code, `${name}: code`);
      assert.ok(
        answer.texts.join("\n").length < CLIENT_COMPUTER_LIMITS.error,
        `${name}: fits a shared computer answer`,
      );
    }
    results.push({ name, text: first });
  }
  return results;
}

const STUDIO = "C:\\Apps\\studio.exe";
const LISTED_STUDIO = { name: "Dynamo Studio", kind: "desktop", bundle_id: STUDIO, launch_path: STUDIO };

async function checkRepeatedLaunches(client: LineClient, launches: DynamicRecord[]): Promise<DynamicRecord[]> {
  const cases: Array<[string, string, number]> = [
    ["a changed launch with no answer in time is not sent again", LAUNCH_TIMEOUT, 1],
    ["a changed administrator launch with no answer in time is not sent again", ADMIN_LAUNCH_TIMEOUT, 1],
    ["a changed launch that started nothing is sent as asked", LAUNCH_REFUSED, 2],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, reason, sent] of cases) {
    launches.length = 0;
    const answer = read(await client.call("launch_app", { name: "dynamo.exe", failed_launch: reason }));
    assert.equal(launches[0]?.path, "dynamo.exe", `${name}: the tap changed the target`);
    assert.equal(launches.length, sent, `${name}: launches`);
    assert.equal(answer.isError, true, `${name}: stays an error`);
    results.push({ name, launches: launches.length });
  }
  return results;
}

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

const YANDEX_WINDOW = { pid: 4242, window_id: 901 };
const OPEN_WINDOWS: Record<number, OpenWindow> = {
  901: { pid: 4242, app: "browser.exe", windowClass: "YandexBrowser_WidgetWin_1", title: "Корзина — Яндекс Браузер" },
  902: { pid: 4343, app: "chrome.exe", windowClass: "Chrome_WidgetWin_1", title: "Browser notes for Yandex" },
  903: { pid: 4444, app: "notepad.exe", windowClass: "Notepad", title: "todo" },
  904: { pid: 4545, app: "player.exe", windowClass: "CefBrowserWindow", title: "Player" },
};

function openWindows(shown: () => OpenWindow[]): OpenWindows {
  return { classOf: (windowId) => OPEN_WINDOWS[windowId]?.windowClass ?? null, visible: shown };
}

const INTERRUPTED = "input interrupted: desktop changed after target validation";
const INTERRUPTED_BY_MENU = "input interrupted: target opened a menu";
const POSTED_DRAG =
  "Sent, effect not verified: Posted drag to pid 4242 from window-pixel (214, 30) → (214, 30), screen (231, 51) → (231, 51) in 0ms / 1 steps.";
const DRAG_NOT_CONFIRMED =
  "The drag was posted but no drop was confirmed. Read what changed before repeating. If nothing moved, start the press inside the item (pixels of the latest screenshot) or use a Move control or menu instead.";
const DRAG_ON_TITLE_BAR =
  'the drag starts on the window\'s title bar (WM_NCHITTEST), and moving or resizing a top-level window requires the OS interactive move/resize loop, which posted mouse messages cannot drive. Re-issue the same drag with delivery_mode:"foreground".';

function browserStep(raw: unknown, index: number): DynamicRecord {
  const step = isDynamicRecord(raw) ? raw : {};
  const tool = typeof step.tool === "string" ? step.tool : (Object.keys(step)[0] ?? "");
  const args = isDynamicRecord(step.args) ? step.args : step[tool];
  const from = tool === "drag" && isDynamicRecord(args) ? args.from_y : null;
  if (from === 3) return { index, tool, ok: false, phase: "action", message: INTERRUPTED };
  if (from === 4) return { index, tool, ok: false, phase: "action", message: INTERRUPTED_BY_MENU };
  const refused = from === 1;
  return {
    index,
    tool,
    ok: !refused,
    message: tool !== "drag" ? "clicked" : refused ? DRAG_ON_TITLE_BAR : POSTED_DRAG,
  };
}

function browserInput(tool: unknown, args: DynamicRecord): DynamicRecord {
  if (tool === "run_steps") {
    const planned = Array.isArray(args.steps) ? args.steps.map(browserStep) : [];
    const stopped = planned.findIndex((step) => !step.ok);
    const steps = stopped < 0 ? planned : planned.slice(0, stopped + 1);
    const lines = steps.map(
      (step, at) => `${at + 1}. ${step.tool} ${step.ok ? "ok" : "ERROR (action)"}: ${step.message}`,
    );
    const ok = steps.every((step) => step.ok);
    return {
      content: [text(["run_steps: done", ...lines].join("\n"))],
      structuredContent: { ok, steps },
      isError: !ok,
    };
  }
  if (tool !== "drag") return { content: [text("clicked")], structuredContent: { effect: "unverifiable" } };
  if (args.from_y === 3) return { content: [text(INTERRUPTED)], isError: true };
  if (args.from_y === 1)
    return {
      content: [text(DRAG_ON_TITLE_BAR)],
      structuredContent: { code: "background_unavailable", cause: DRAG_ON_TITLE_BAR },
      isError: true,
    };
  return {
    content: [text(POSTED_DRAG)],
    structuredContent: { effect: "unverifiable", hint: DRAG_NOT_CONFIRMED, summary: POSTED_DRAG },
  };
}

async function checkPointClicks(
  client: LineClient,
  otherClient: LineClient,
  calls: DynamicRecord[],
  showWindows: (windowIds: number[]) => void,
): Promise<DynamicRecord[]> {
  const results: DynamicRecord[] = [];
  const point = { x: 214, y: 30 };
  const press = { button: "left", from_x: 214, from_y: 30, to_x: 214, to_y: 30, duration_ms: 0, steps: 1 };
  const sent = async (name: string, from: LineClient, tool: string, args: DynamicRecord, expected: DynamicRecord) => {
    const answer = read(await from.call(tool, args));
    const { name: sentTool, args: sentArgs } = calls.at(-1) ?? {};
    assert.deepEqual({ name: sentTool, args: sentArgs }, expected, name);
    results.push({ name, sent: sentTool });
    return answer;
  };
  const session = { session: "tabs" };
  const click = { ...YANDEX_WINDOW, ...session, ...point };
  const observe = { include_screenshot: false };

  const pressed: Array<[string, DynamicRecord, DynamicRecord]> = [
    ["a click that names only the process", { pid: 4242, ...point }, { pid: 4242, ...press }],
    [
      "a click with numbers as text",
      { pid: 4242, window_id: "901", x: "214", y: "30", count: "1" },
      { pid: 4242, window_id: "901", ...press },
    ],
    ["a click in an unknown browser is one press at the point", click, { ...YANDEX_WINDOW, ...session, ...press }],
    [
      "the defaults of a click are the same press",
      { ...click, button: "left", count: 1, modifier: [], delivery_mode: "background", scope: "window" },
      { ...YANDEX_WINDOW, ...session, delivery_mode: "background", scope: "window", ...press },
    ],
    [
      "a click in a zoom picture keeps the zoom",
      { ...click, from_zoom: true },
      { ...YANDEX_WINDOW, ...session, from_zoom: true, ...press },
    ],
    [
      "a click with a window target",
      { target: { kind: "window", ...YANDEX_WINDOW }, ...point },
      { target: { kind: "window", ...YANDEX_WINDOW }, ...press },
    ],
  ];
  for (const [name, args, expected] of pressed) {
    const answer = await sent(name, client, "click", args, { name: "drag", args: expected });
    const said = JSON.stringify(answer);
    assert.equal(
      answer.texts[0]?.includes("Posted click to pid 4242 at window-pixel (214, 30)"),
      true,
      `${name}: text`,
    );
    assert.ok(!/drag|drop/iu.test(said), `${name}: the answer names no drag`);
    assert.equal(answer.structured.effect, "unverifiable", `${name}: the effect stays unverified`);
  }

  const refused = await sent(
    "a click on the title bar",
    client,
    "click",
    { ...click, y: 1 },
    {
      name: "drag",
      args: { ...YANDEX_WINDOW, ...session, ...press, from_y: 1, to_y: 1 },
    },
  );
  assert.equal(refused.isError, true, "a click on the title bar stays refused");
  assert.equal(refused.structured.code, "background_unavailable", "the refusal keeps its code");
  assert.ok(
    refused.texts[0]?.includes('Send the same click with delivery_mode:"foreground"'),
    "the refusal names a click",
  );
  assert.ok(!/drag/iu.test(JSON.stringify(refused)), "the refusal names no drag");

  const realDrag = { drag: { from_x: 1, from_y: 2, to_x: 9, to_y: 9 } };
  const expect = [{ text: "Closed" }];
  const batch = {
    ...session,
    ...YANDEX_WINDOW,
    observe,
    steps: [{ click: point }, realDrag, { tool: "click", ...point, expect }, { tool: "click", args: click }],
  };
  const answer = await sent("each step shape is one press", client, "run_steps", batch, {
    name: "run_steps",
    args: {
      ...batch,
      steps: [
        { tool: "drag", args: press },
        realDrag,
        { expect, tool: "drag", args: press },
        { tool: "drag", args: { ...YANDEX_WINDOW, ...session, ...press } },
      ],
    },
  });
  const steps = Array.isArray(answer.structured.steps) ? answer.structured.steps.filter(isDynamicRecord) : [];
  assert.deepEqual(
    steps.map((step) => step.tool),
    ["click", "drag", "click", "click"],
    "only the changed steps say click",
  );
  assert.ok(answer.texts[0]?.includes("\n1. click ok: ") && answer.texts[0].includes("\n2. drag ok: "), "step labels");

  const refusedDrag = { drag: { from_x: 1, from_y: 1, to_x: 9, to_y: 9 } };
  const refusedClick = { click: { x: 214, y: 1 } };
  for (const [name, asked, changed, kept] of [
    ["a refused drag after a click stays a drag", refusedDrag, refusedDrag, true],
    [
      "a refused click after a click says click",
      refusedClick,
      { tool: "drag", args: { ...press, from_y: 1, to_y: 1 } },
      false,
    ],
  ] as const) {
    const mixed = await sent(
      name,
      client,
      "run_steps",
      { ...YANDEX_WINDOW, observe, steps: [{ click: point }, asked] },
      { name: "run_steps", args: { ...YANDEX_WINDOW, observe, steps: [{ tool: "drag", args: press }, changed] } },
    );
    const line = mixed.texts[0]?.split("\n")[2] ?? "";
    assert.equal(line.includes(DRAG_ON_TITLE_BAR), kept, `${name}: text`);
    assert.equal(line.startsWith(kept ? "2. drag ERROR" : "2. click ERROR"), true, `${name}: label`);
    assert.equal(line.includes("Send the same click"), !kept, `${name}: advice`);
    assert.equal(JSON.stringify(mixed.structured.steps).includes("Re-issue the same drag"), kept, `${name}: report`);
  }

  const wait = { ...YANDEX_WINDOW, text: "Cart" };
  const elsewhere = { pid: 4242, window_id: 902 };
  const target = { kind: "window", ...YANDEX_WINDOW };
  const inherited: Array<[string, DynamicRecord, DynamicRecord[], DynamicRecord[]]> = [
    [
      "a step takes the window of its wait",
      elsewhere,
      [{ wait_for: wait, click: point }],
      [{ wait_for: wait, tool: "drag", args: press }],
    ],
    [
      "a step takes the window of an earlier check",
      elsewhere,
      [{ expect: [wait] }, { click: point }],
      [{ expect: [wait] }, { tool: "drag", args: press }],
    ],
    [
      "a press step at a point is a click",
      YANDEX_WINDOW,
      [{ press: point }, { press: { key: "a" } }],
      [{ tool: "drag", args: press }, { press: { key: "a" } }],
    ],
    [
      "a background step in a foreground batch",
      { ...YANDEX_WINDOW, delivery_mode: "foreground" },
      [{ click: { ...point, delivery_mode: "background" } }, { click: point }],
      [{ tool: "drag", args: { delivery_mode: "background", ...press } }, { click: point }],
    ],
    [
      "a step takes the window of the first target",
      {},
      [{ click: { target, ...point } }, { click: point }],
      [
        { tool: "drag", args: { target, ...press } },
        { tool: "drag", args: press },
      ],
    ],
  ];
  for (const [name, window, asked, changed] of inherited)
    await sent(
      name,
      client,
      "run_steps",
      { ...window, observe, steps: asked },
      { name: "run_steps", args: { ...window, observe, steps: changed } },
    );

  for (const [name, args, endsCall] of [
    ["a click that opens a list", { ...click, y: 3 }, true],
    ["a last step that opens a list", { ...YANDEX_WINDOW, observe, steps: [{ click: { x: 214, y: 3 } }] }, true],
    [
      "a step that opens a list before another step",
      { ...YANDEX_WINDOW, observe, steps: [{ click: { x: 214, y: 3 } }, { press_key: { key: "Down" } }] },
      false,
    ],
    [
      "a last step with a check that opens a list",
      { ...YANDEX_WINDOW, observe, steps: [{ click: { x: 214, y: 3 }, expect }] },
      false,
    ],
  ] as const) {
    const opened = read(await client.call("steps" in args ? "run_steps" : "click", args));
    assert.equal(opened.isError, !endsCall, `${name}: isError`);
    if (!("steps" in args))
      assert.deepEqual(
        Object.keys(opened.structured).toSorted(),
        ["delivery", "effect", "hint", "route"],
        `${name}: only the fields that the click answer of the driver permits`,
      );
    assert.ok(opened.texts[0]?.startsWith("The desktop changed at this click"), `${name}: first words`);
    assert.equal(opened.texts[0]?.includes("did not run"), !endsCall, `${name}: rest of the list`);
    const step = Array.isArray(opened.structured.steps) ? opened.structured.steps[0] : opened.structured;
    assert.ok(isDynamicRecord(step) && step.effect === "unverifiable", `${name}: effect`);
    results.push({ name, isError: opened.isError });
  }

  for (const [name, y, first] of [
    ["a click after a step that opened a menu", 4, "The app opened a menu"],
    ["a click that is interrupted after another step", 3, "The desktop changed at this click"],
  ] as const) {
    const steps = [{ right_click: point }, { click: { x: 214, y } }];
    const stopped = read(await client.call("run_steps", { ...YANDEX_WINDOW, observe, steps }));
    const step = Array.isArray(stopped.structured.steps) ? stopped.structured.steps[1] : null;
    assert.equal(stopped.isError, true, `${name}: isError`);
    assert.ok(stopped.texts[0]?.startsWith(first), `${name}: first words`);
    assert.ok(isDynamicRecord(step) && step.ok === false, `${name}: no report of a sent click`);
    results.push({ name, isError: stopped.isError });
  }

  const refusedCalls: Array<[string, string, DynamicRecord, string]> = [
    ["a step names the browser by app", "run_steps", { app: "Yandex", steps: [{ click: point }] }, "window_id"],
    [
      "a step names the browser by title",
      "run_steps",
      { steps: [{ click: { window: "корзина", ...point } }] },
      "window_id",
    ],
    [
      "a step names the browser by its process",
      "run_steps",
      { app: "browser", steps: [{ click: point }] },
      "window_id",
    ],
    [
      "a step after an element step names no window",
      "run_steps",
      { steps: [{ click: { element_token: "s1:7" } }, { click: point }] },
      "window_id",
    ],
    ["a click with a capture ID", "click", { ...click, capture_id: "c1" }, "capture_id"],
  ];
  for (const [name, tool, args, advice] of refusedCalls) {
    const before = calls.length;
    const answer = await client.call(tool, args);
    const said = String(answer.error);
    assert.equal(answer.ok, false, `${name}: refused`);
    assert.ok(said.startsWith("OpenBot sent nothing") && said.includes(advice), `${name}: text`);
    assert.equal(calls.length, before, `${name}: the driver gets nothing`);
    results.push({ name: `refused: ${name}` });
  }
  showWindows([902, 903]);
  const byApp = { app: "Yandex", observe, steps: [{ click: point }] };
  await sent("a step by app stays when no such browser is open", client, "run_steps", byApp, {
    name: "run_steps",
    args: byApp,
  });
  showWindows([901, 902, 903, 904]);

  const other = (windowId: number) => ({ ...click, window_id: windowId });
  const unchanged: Array<[string, LineClient, string, DynamicRecord]> = [
    ["Chrome keeps its click", client, "click", other(902)],
    ["another app keeps its click", client, "click", other(903)],
    ["a CEF window keeps its click", client, "click", other(904)],
    ["a window with no class keeps its click", client, "click", other(999)],
    ["another platform keeps its click", otherClient, "click", click],
    ["a foreground click stays", client, "click", { ...click, delivery_mode: "foreground" }],
    ["a right button stays", client, "click", { ...click, button: "right" }],
    ["two clicks stay", client, "click", { ...click, count: 2 }],
    ["a click with a key stays", client, "click", { ...click, modifier: ["ctrl"] }],
    ["an element click stays", client, "click", { ...YANDEX_WINDOW, ...session, element_token: "s1:7" }],
    ["a desktop click stays", client, "click", { ...point, scope: "desktop" }],
    [
      "a step with a desktop target stays",
      client,
      "run_steps",
      { observe, steps: [{ click: { target: { kind: "desktop" }, ...point } }] },
    ],
    ["a click that names only another process stays", client, "click", { pid: 4444, ...point }],
    [
      "a step that names another title stays",
      client,
      "run_steps",
      { window: "notes", observe, steps: [{ click: point }] },
    ],
    [
      "a step that names another app stays",
      client,
      "run_steps",
      { app: "Notepad", observe, steps: [{ click: point }] },
    ],
    ["a foreground batch stays", client, "run_steps", { delivery_mode: "foreground", observe, steps: [{ click }] }],
    [
      "a step in Chrome stays in a batch for the unknown browser",
      client,
      "run_steps",
      { ...YANDEX_WINDOW, observe, steps: [{ click: other(902) }, { click: point }] },
    ],
    [
      "a step after a wait for Chrome stays",
      client,
      "run_steps",
      { ...YANDEX_WINDOW, observe, steps: [{ wait_for: { ...elsewhere, text: "Cart" }, click: point }] },
    ],
  ];
  for (const [name, from, tool, args] of unchanged) await sent(name, from, tool, args, { name: tool, args });
  return results;
}

function windowSearch(tool: unknown, args: DynamicRecord): DynamicRecord {
  if (tool !== "list_windows")
    return { content: [text(NO_WINDOW)], isError: true, structuredContent: { code: "tool_invocation_failed" } };
  const windows = args.app === "Orders" ? [APP_WINDOW] : [];
  return { content: [text(`Found ${windows.length} windows:`)], structuredContent: { windows } };
}

const DRIVER_BIND_HINT = "Several browser pages match this window, so none was chosen.";
const CLOSE_ADVICE = "give the window a distinct title or frame, or close the extra windows, then bind again";
const READ_ONLY_MESSAGE = "this binding is heuristic (title-only) — mutations require an exact binding";
const READ_ONLY_REST = "If the task only reads, continue with it and move nothing.";
const MOVE_WINDOW = "move it with set_window_frame to a place fully on the main display";

function browserBinding(answer: string): DynamicRecord {
  if (answer === "exact" || answer === "heuristic")
    return {
      content: [text(`bound target bt-1 (${answer}) with 1 tab(s)`)],
      structuredContent: { status: "ok", binding_quality: answer, mutation_allowed: answer === "exact", tabs: [] },
    };
  const readOnly = answer === "read-only";
  const code = readOnly ? "browser_wrong_target_refused" : "browser_binding_ambiguous";
  const message = readOnly ? READ_ONLY_MESSAGE : `several windows hold a tab with its title; ${CLOSE_ADVICE}`;
  const refusal = readOnly ? { code, message } : { code, message, detail: { candidate_count: 2, cause: answer } };
  return {
    content: [text(`refused (${code}): ${message}\nNext: ${DRIVER_BIND_HINT}`)],
    structuredContent: { status: "refused", hint: DRIVER_BIND_HINT, refusal, next_call: { tool: "get_browser_state" } },
  };
}

async function checkBrowserBindings(windows: LineClient, other: LineClient): Promise<DynamicRecord[]> {
  const cases: Array<[string, LineClient, string, boolean]> = [
    [
      "a browser window with no matching position on Windows moves to the main display",
      windows,
      "titles_ambiguous",
      true,
    ],
    ["a refused action on a read-only connection on Windows says it too", windows, "read-only", true],
    ["a read-only connection on Windows says it too", windows, "heuristic", true],
    ["a full connection on Windows stays the same", windows, "exact", false],
    ["browser windows at the same position keep the driver hint", windows, "windows_share_frame", false],
    ["another system keeps the driver hint", other, "titles_ambiguous", false],
    ["a read-only connection on another system stays the same", other, "heuristic", false],
  ];
  const results: DynamicRecord[] = [];
  for (const [name, client, binding, advised] of cases) {
    const answer = read(await client.call("get_browser_state", { ...APP_WINDOW, binding }));
    const [first = ""] = answer.texts;
    const refused = isDynamicRecord(answer.structured.refusal);
    assert.equal(answer.isError, false, `${name}: result kind`);
    assert.equal(first.includes(MOVE_WINDOW), advised, `${name}: advice`);
    assert.equal(String(answer.structured.hint).includes(MOVE_WINDOW), advised, `${name}: structured hint`);
    assert.equal(first.includes(READ_ONLY_REST), advised && !refused, `${name}: reading needs no move`);
    assert.equal(first.includes(DRIVER_BIND_HINT), refused && !advised, `${name}: driver hint`);
    if (advised) assert.ok(!JSON.stringify(answer).includes(CLOSE_ADVICE), `${name}: closes no window`);
    assert.equal("next_call" in answer.structured, refused && !advised, `${name}: driver call`);
    results.push({ name, text: first });
  }
  return results;
}

function driverResult(tool: unknown, args: DynamicRecord): DynamicRecord {
  if (typeof args.binding === "string") return browserBinding(args.binding);
  if (args.window_search === true) return windowSearch(tool, args);
  if (args.linux_windows === "untitled")
    return { content: [text("1 window")], structuredContent: { windows: [{ ...SAVE_WINDOW, title: "" }] } };
  if (args.linux_windows === true)
    return { content: [text("2 windows")], structuredContent: { windows: [CALENDAR, SAVE_WINDOW, UNTITLED] } };
  if (typeof args.linux_tree === "string") return appWindowRead(tool, args);
  if (typeof tool === "string" && typeof args.typed === "number")
    return incompleteTyping(tool, args.typed, args.unnamed !== true);
  if (tool === "list_apps") return { content: [text("1 app")], structuredContent: { apps: [LISTED_STUDIO] } };
  if (typeof args.failed_launch === "string") return failedLaunch(tool, args.failed_launch, args.caught === true);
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
    ["a click that the KDE wallet service stops says how to check it", kde, "click", "ksecretd", true],
    ["a step that the older KDE wallet service stops says it too", kde, "run_steps", "kwalletd6", true],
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
  const launches: DynamicRecord[] = [];
  let heldRead: ((answer: () => void) => void) | null = null;
  const holdRead = () => {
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
      if (request.name === "launch_app") launches.push(args);
      const answer = () => {
        socket.write(`${JSON.stringify({ ok: true, result: driverResult(request.name, args) })}\n`);
      };
      if (heldRead && request.name === "get_window_state") {
        heldRead(answer);
        heldRead = null;
      } else answer();
    });
  });
  const browserCalls: DynamicRecord[] = [];
  const browserDriver = createServer((socket) => {
    socket.on("error", () => undefined);
    createInterface({ input: socket }).on("line", (line) => {
      const request = parseAnswerLine(line);
      assert.ok(request);
      if (["click", "drag", "run_steps"].includes(String(request.name))) browserCalls.push(request);
      const args = isDynamicRecord(request.args) ? request.args : {};
      socket.write(`${JSON.stringify({ ok: true, result: browserInput(request.name, args) })}\n`);
    });
  });
  let shownWindows = Object.values(OPEN_WINDOWS);
  const open = openWindows(() => shownWindows);
  const showWindows = (windowIds: number[]) => {
    shownWindows = windowIds.flatMap((windowId) => OPEN_WINDOWS[windowId] ?? []);
  };
  const browserTaps = {
    "browser-tap": new CuaDriverActionTap(Date.now, null, false, "win32", undefined, null, null, undefined, open),
    "mac-browser-tap": new CuaDriverActionTap(Date.now, null, false, "darwin", undefined, null, null, undefined, open),
  };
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
    results.push(...(await checkBrowserBindings(windowsClient, linuxClient)));
    results.push(...(await checkRecoveryReads(windowsClient, linuxClient, batches)));
    results.push(...(await checkWindowControls(linuxClient, windowsClient)));
    await Effect.runPromise(macTap.listen({ upstream: address("driver"), tap: address("mac-tap") }));
    const macClient = new LineClient(address("mac-tap"));
    clients.push(macClient);
    results.push(
      ...(await checkFinderFolders(macClient, linuxClient, work, opened, () => {
        openFails = true;
      })),
    );
    await new Promise<void>((listening) => browserDriver.listen(address("browser-driver"), listening));
    for (const [name, tap] of Object.entries(browserTaps))
      await Effect.runPromise(tap.listen({ upstream: address("browser-driver"), tap: address(name) }));
    const browserClient = new LineClient(address("browser-tap"));
    const macBrowserClient = new LineClient(address("mac-browser-tap"));
    clients.push(browserClient, macBrowserClient);
    results.push(...(await checkPointClicks(browserClient, macBrowserClient, browserCalls, showWindows)));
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
    results.push(...(await checkUnfinishedLaunches(windowsClient)));
    results.push(...(await checkRepeatedLaunches(windowsClient, launches)));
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
    for (const tap of Object.values(browserTaps)) await Effect.runPromise(tap.close());
    await new Promise<void>((closed) => driver.close(() => closed()));
    if (browserDriver.listening) await new Promise<void>((closed) => browserDriver.close(() => closed()));
    await rm(work, { recursive: true, force: true });
    writeFileSync(join(OUT, "report.json"), `${JSON.stringify({ passed, results }, null, 2)}\n`);
  }
  process.stdout.write(`${results.length} checks passed. Report: ${join(OUT, "report.json")}\n`);
}

await main();
