import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { redactSecretsKeepingUnscanned } from "@openbot/logging";
import { jsonWithoutBinaryText } from "../backend/mcp-result-text";
import { withBrowserSetupHint } from "./cua-driver-browser-setup";
import type { LinuxDesktopShell } from "./linux-desktop-entry";

const CLICK_TOOL = "click";
const RUN_STEPS_TOOL = "run_steps";
const SET_VALUE_TOOL = "set_value";
const UNCONFIRMED_CODE = "effect_unconfirmed";
const UNCONFIRMED_PRESS = /(?:^|: )AX action failed: AXUIElementPerformAction\(AXPress\) returned (-25204|-25205)$/u;
const FAILED_ACTION_LINE = "ERROR (action): ";

const STRUCTURED_TEXT_LABEL = "structuredContent JSON:";

const MAX_STRUCTURED_TEXT_CHARS = 24_576;

const ELEMENT_ADDRESS_NOTE = "element_token is snapshot_id:row";

const MENU_STOPPED_REPORT = "input interrupted: target opened a menu";

const MENU_STOPPED_LEAD =
  "The app opened a menu, so the driver stopped the remaining steps; earlier ones ran, so do not run this step list again. Call get_window_state (or get_desktop_state if no menu shows). If open, choose the item in a separate call with the same pid and window_id, not run_steps; if closed or clicking fails, call invoke_menu with the full path. Handle later menus in separate calls.";

const FRONT_TIME_REPORT = "input interrupted: borrowed focus expired";

const FRONT_TIME_LEAD =
  "The calls before the failed one took effect; do not rerun the full list. Call get_window_state for the same window and see if the failed call did something. Then call bring_to_front with the same pid and window_id, and send all actions that are missing in one call (without it, focus expires after 2s total or 250ms idle). If bring_to_front is disallowed or refused, send each missing action separately.";

const FOCUS_LEFT_REPORT = "foreground_unavailable: focus left the guarded window";

const FOCUS_LEFT_LEAD =
  "Driver refused input: could not confirm window focus (in run_steps, earlier steps ran; do not rerun them). Call get_window_state to see what is missing. Call bring_to_front with the same pid and window_id, then send only the first missing action again once. If refused again, stop targeting this window. Then use desktop input for it, with each action in its own call and not in run_steps: call get_desktop_state, and if the control is unobstructed, click with scope desktop and x,y (no pid/window_id/element_token). To type, click the field first, verify focus in a new screenshot, then call type_text with scope desktop (no pid/window_id). Check each result; if occluded or refused, tell the user.";

const LAUNCH_TOOL = "launch_app";
const UNFINISHED_LAUNCH =
  /Launch of "[^\n]*" timed out after \d+s — the target likely has no registered handler|the standard-user launch helper did not finish within \d+s/u;
const UNREPORTED_LAUNCH = /the standard-user launch helper exited with code 0x[\da-f]+ without a result/u;

const STOPPED_WAITING = "The driver only stopped waiting for Windows, so its message does not prove launch failure.";
const LOST_LAUNCH_REPORT =
  "The launch helper exited without reporting, so launch may have succeeded; kill_app can refuse to close it (close the app window or ask the user).";

const unknownLaunchLead = (reason: string) =>
  `Launch outcome is unknown: the app may already be open or still opening. Do not launch it again before you call list_windows with no app/pid. ${reason} If a newly opened window appears (not a pre-existing one), use it. Otherwise call get_desktop_state for a Windows prompt; if one is open, ask the user to handle it and do not relaunch. If none, call list_windows once more; if still missing, launch at most once more, then tell the user.`;

const DISPLAY_TOOL = "agent_display";
const LOST_DISPLAY = /restore display \d+ mirroring: 1001(?!\d)/u;

const LOST_DISPLAY_LEAD =
  "No virtual display was added. Do not call agent_display create again now: it will probably fail in the same way until the monitors of this Mac change. Continue on the normal desktop, where Computer Use works without this display. The driver could not restore a display that was there before the call. A possible cause is that no monitor is connected, or that the monitor sleeps, but this answer does not prove it, so do not tell the user that it is so. If the user asked for a separate display, or if the task cannot continue without one, tell them in plain words, with no error text or error number, that you could not add it, and ask if the monitor of this Mac is connected and on. Only when they say that they connected it or switched it on, try one more time. If that fails too, stop and offer to work on the normal desktop.";

const ACTIVATED_WINDOW_CODE = "bring_to_front_exact_window_verified";

const COVERED_WINDOW_LEAD =
  "Window is active but occluded (observed.occluding_window); do not claim it is visible or in front. Call get_desktop_state to inspect. Avoid foreground/desktop clicks on covered points (element actions or background clicks with pid/window_id still work). Move it via set_window_frame or ask the user to uncover it.";

const DISABLED_CODE = "element_disabled";
const DISABLED_CONTROL_TOOLS: ReadonlySet<string> = new Set([CLICK_TOOL, RUN_STEPS_TOOL, SET_VALUE_TOOL]);
const DISABLED_CONTROL = /refusing (AXPress|set_value): the target reports AXEnabled=false/u;
const BACKGROUND_ONLY_DISABLED = 'retry with delivery_mode:"foreground"';

const DISABLED_CONTROL_FACTS =
  "The driver sent nothing to this control. It reports disabled, though some apps (e.g. Logic Pro) still allow interaction. Check the screenshot: if dimmed or missing required input, follow the driver message.";

const DISABLED_PRESS_LEAD = `${DISABLED_CONTROL_FACTS} If usable, do not click by element again. Once: call bring_to_front with its pid and window_id, call get_window_state, then click at its x,y with same pid/window_id, delivery_mode foreground, no element_token. Then call get_desktop_state (menus open as separate windows). If off the main display or ineffective, ask the user in one sentence.`;

const DISABLED_VALUE_LEAD = `${DISABLED_CONTROL_FACTS} If usable, do not retry set_value. If it is a button/picker, call click with its element_token; otherwise ask the user in one sentence to set it.`;

const MESSAGE_HINT = "Follow the message before the driver message.";

const UNSENT_CLICK_TOOLS: ReadonlySet<string> = new Set([CLICK_TOOL, RUN_STEPS_TOOL]);
const UNSENT_CLICK =
  /AT-SPI element click failed: X11 error X11Error \{ error_kind: Window, error_code: 3, sequence: 1,[^\n]*request_name: Some\("GetWindowAttributes"\) \}/u;
const NO_POINTER_FALLBACK = "foreground_unavailable: this Wayland element has no pointer fallback";
const NO_BACKGROUND_INPUT = "the requested target has no focus-free input backend";

const UNSENT_CLICK_LEAD =
  "The driver sent no pointer click: the element lacks a usable click action or its window closed (in run_steps, earlier steps ran). Do not retry clicking by element_token, role, or name. Call get_window_state first. For a GNOME menu button (parent button + inner toggle button with click), click the toggle button once and reread. Otherwise, call click once with the x,y of the control in that picture (same pid/window_id, delivery_mode foreground, no element_token) and reread. If still refused or unchanged, ask the user in one sentence.";

const UNSENT_CLICK_STEP_LEAD = "The driver sent no pointer click in this step. Follow the message above.";

const INCOMPLETE_TYPING_CODE = "type_text_incomplete";
const NO_TYPING_PROGRESS =
  /type_text incomplete: delivered 0 of (\d+) character\(s\)([^;\n]*); retry only the remaining suffix/u;
const RESEND_HINT =
  "Only the first 0 characters landed. Read the field to confirm, then type only the missing rest; do not resend it all.";
const LIST_WINDOWS_TOOL = "list_windows";
const HIDDEN_WINDOW_TYPING_RULE =
  "Do not type or set this text again while its window is not on the screen. The text can be there already, and an empty read of a hidden window proves nothing. If the window cannot be made visible, tell the user to look at it.";
const UNCONFIRMED_TYPING_HINT = "Call list_windows to check visibility before typing again; follow the message.";
const UNCONFIRMED_TYPING_FACTS =
  "but the field did not show it in time; it may arrive late (it can then be there twice) or read empty while hidden/on another Space. Do not type the text again now.";
const VISIBLE_WINDOW_STEPS =
  "If is_on_screen is true, call get_window_state without since (do not raise). If false, call bring_to_front (same pid/window_id), then get_window_state without since. If missing, call get_window_state once more after the result of the first call. Type only what two new reads of the visible window, both made after this answer, show as missing (A read from before you typed does not count). If unlisted, hidden, or raising is disallowed, tell the user.";

const NO_WINDOW_FOR_PID = /No windows found for pid \d+\. Provide window_id\./u;
const UNLISTED_APP_LEAD =
  "An app missing from the full window list (common on this desktop for apps like Chrome/Chromium opened before Computer Use started) cannot be reached by any Computer Use tool; empty results do not prove it is closed. First call list_windows with no app/pid to check alternate names. If still missing while running, ask the user to save work, fully quit it (e.g. Chrome three-dots menu -> Exit, not just closing the window), and open it again while OpenBot stays open. Never close/restart/duplicate it yourself. Once reopened, look it up by app name (new pid); if still missing, tell the user.";

const PASSWORD_HELPER_REFUSAL =
  /security or consent prompt \((?:(?:org\.kde\.)?polkit-kde-authentication-agent-1|ksecretd|kwalletd[56])\), so nothing was sent/u;
const PASSWORD_HELPER_LEAD =
  "The driver sent nothing (in run_steps, earlier steps ran). A background KDE password helper (polkit-kde-authentication-agent-1, ksecretd, kwalletd) blocked all app input, sometimes falsely when no prompt is open, and the named helper may not own the open prompt. Call list_windows now, after this refusal and before you answer, and read the entry of every password helper, not only of the one that the driver names. Do this after each refusal. If any has width and height > 0, a prompt is open: ask the user to answer it and wait. If all are 0, tell the user a KDE helper is blocking input and no prompt is visible; ask them to answer any prompt or do this step manually. Do not retry input, stop helpers, or change driver settings. If the user retries or asks about this later, call list_windows again before you answer.";

const REPEATED_TEXT_MIN_CHARS = 40;
const OMIT_IF_IN_TEXT_KEYS: ReadonlySet<string> = new Set(["tree_markdown", "tree_diff", "tree_markdown_bounds"]);
const ALWAYS_OMIT_KEYS: ReadonlySet<string> = new Set([
  "walk_ms",
  "capture_id",
  "screenshot_composited",
  "screenshot_mime_type",
]);
const OMIT_WHEN_TRUE_KEYS: ReadonlySet<string> = new Set([
  "screenshot_frame_valid",
  "elements_complete",
  "bounds_complete",
]);
const EMPTY_OMIT_ARRAY_KEYS: ReadonlySet<string> = new Set(["observations", "dialogs", "warnings"]);
const PRESERVED_OBJECT_KEYS: ReadonlySet<string> = new Set([
  "next_call",
  "refusal",
  "window_bounds",
  "screenshot_error",
  "occluding_window",
]);
const PRESERVED_METADATA_KEYS: ReadonlySet<string> = new Set([
  "screenshot_width",
  "screenshot_height",
  "screenshot_original_width",
  "frame_scale",
  "screenshot_file_path",
  "degraded",
  "degraded_reason",
  "since",
  "since_status",
  "code",
  "hint",
  "message",
  "popup",
  "snapshot_id",
  "element_token",
  "effect",
  "status",
  "retryable",
]);
const TRIVIAL_STEP_KEYS: ReadonlySet<string> = new Set([
  "index",
  "tool",
  "ok",
  "phase",
  "duration_ms",
  "elapsed_ms",
  "delivery_mode",
  "path",
]);

export function rewriteCallAnswerRecord(
  parsed: DynamicRecord,
  tool?: string,
  atPoint = false,
  waylandShell: LinuxDesktopShell | null = null,
  onWindows = false,
): DynamicRecord | null {
  if (parsed.ok === false) return refusalRecord(parsed);
  if (parsed.ok !== true) return null;
  const changed =
    withUnconfirmedPress(parsed.result, tool) ??
    withBrowserSetupHint(parsed.result, onWindows) ??
    withDisabledControlLead(parsed.result, tool) ??
    withUnsentClickLead(parsed.result, tool, atPoint) ??
    withUnconfirmedTyping(parsed.result) ??
    withStoppedInputLead(parsed.result, tool, MENU_STOPPED_REPORT, MENU_STOPPED_LEAD) ??
    withStoppedInputLead(parsed.result, tool, FRONT_TIME_REPORT, FRONT_TIME_LEAD) ??
    withStoppedInputLead(parsed.result, tool, FOCUS_LEFT_REPORT, FOCUS_LEFT_LEAD) ??
    withRefusedInputLead(parsed.result, FOCUS_LEFT_REPORT, FOCUS_LEFT_LEAD) ??
    withUnfinishedLaunchLead(parsed.result, tool) ??
    withLostDisplayLead(parsed.result, tool) ??
    withCoveredWindowLead(parsed.result) ??
    (waylandShell === "gnome" ? withUnlistedAppLead(parsed.result, tool) : null) ??
    (waylandShell === "kde" ? withPasswordHelperLead(parsed.result) : null);
  const copied = withStructuredText(changed ?? parsed.result, tool) ?? changed;
  const result = withErrorReason(copied ?? parsed.result) ?? copied;
  return result ? { ...parsed, result } : null;
}

function withUnconfirmedPress(result: unknown, tool: string | undefined): DynamicRecord | null {
  if (!isDynamicRecord(result) || result.isError !== true || !Array.isArray(result.content)) return null;
  if (tool === CLICK_TOOL) return unconfirmedClick(result, result.content);
  if (tool === RUN_STEPS_TOOL) return unconfirmedStep(result, result.content);
  return null;
}

function unconfirmedClick(result: DynamicRecord, content: readonly unknown[]): DynamicRecord | null {
  const structured = result.structuredContent ?? {};
  if (!isDynamicRecord(structured) || Object.hasOwn(structured, "code")) return null;
  const [driverText] = textItems(content);
  const press = driverText === undefined ? null : unconfirmedPress(driverText);
  if (!press) return null;
  return {
    ...result,
    content: content.map((item) =>
      isDynamicRecord(item) && item.text === driverText ? { ...item, text: press.message } : item,
    ),
    structuredContent: { ...structured, code: UNCONFIRMED_CODE, ax_error: press.axError, message: press.message },
  };
}

function unconfirmedStep(result: DynamicRecord, content: readonly unknown[]): DynamicRecord | null {
  const structured = result.structuredContent;
  if (!isDynamicRecord(structured) || Object.hasOwn(structured, "code") || !Array.isArray(structured.steps))
    return null;
  const { failed_step: index } = structured;
  if (typeof index !== "number") return null;
  return unconfirmedStepAt({ ...result, structuredContent: structured }, content, structured.steps, index);
}

function unconfirmedStepAt(
  result: DynamicRecord & { structuredContent: DynamicRecord },
  content: readonly unknown[],
  steps: readonly unknown[],
  index: number,
): DynamicRecord | null {
  const step = steps[index];
  if (!isDynamicRecord(step) || step.phase !== "action" || Object.hasOwn(step, "code")) return null;
  const driverText = typeof step.message === "string" ? step.message : null;
  const press = driverText === null ? null : unconfirmedPress(driverText);
  if (!press) return null;
  const failedLine = `${FAILED_ACTION_LINE}${driverText}`;
  return {
    ...result,
    content: content.map((item) =>
      isDynamicRecord(item) && typeof item.text === "string" && item.text.includes(failedLine)
        ? { ...item, text: item.text.replace(failedLine, () => `${FAILED_ACTION_LINE}${press.message}`) }
        : item,
    ),
    structuredContent: {
      ...result.structuredContent,
      code: UNCONFIRMED_CODE,
      steps: steps.map((item, at) =>
        at === index ? { ...step, code: UNCONFIRMED_CODE, ax_error: press.axError, message: press.message } : item,
      ),
    },
  };
}

function unconfirmedPress(driverText: string): { axError: number; message: string } | null {
  const detail = driverText.trim();
  const axError = UNCONFIRMED_PRESS.exec(detail)?.[1];
  if (axError === undefined) return null;
  return { axError: Number(axError), message: sourceText("error.computerUse.pressUnconfirmed", { detail }) };
}

export function parseAnswerLine(line: string): DynamicRecord | null {
  let unsafeInteger = false;
  let parsed: unknown;
  try {
    parsed = JSON.parse(line, (_key, value: unknown) => {
      if (typeof value === "number" && Number.isInteger(value) && !Number.isSafeInteger(value)) unsafeInteger = true;
      return value;
    });
  } catch {
    return null;
  }
  return !unsafeInteger && isDynamicRecord(parsed) ? parsed : null;
}

function withStoppedInputLead(
  result: unknown,
  tool: string | undefined,
  report: string,
  lead: string,
): DynamicRecord | null {
  if (!isDynamicRecord(result) || !Array.isArray(result.content)) return null;
  const structured = result.structuredContent;
  if (!isDynamicRecord(structured) || !stoppedWith(report, structured, tool)) return null;
  if (result.isError === true) return withDriverText(result, (text) => afterLead(lead, text));
  return withSuccessLead({ ...result, structuredContent: structured }, result.content, lead);
}

function stoppedWith(report: string, { steps }: DynamicRecord, tool: string | undefined): boolean {
  if (tool !== RUN_STEPS_TOOL || !Array.isArray(steps)) return false;
  return steps.some(
    (step) =>
      isDynamicRecord(step) && step.ok === false && typeof step.message === "string" && step.message.includes(report),
  );
}

function withRefusedInputLead(result: unknown, report: string, lead: string): DynamicRecord | null {
  if (!isDynamicRecord(result) || !isDynamicRecord(result.structuredContent)) return null;
  const { refusal } = result.structuredContent;
  if (!isDynamicRecord(refusal) || typeof refusal.message !== "string" || !refusal.message.includes(report))
    return null;
  return withDriverText(result, (text) => afterLead(lead, text));
}

export function isUnfinishedLaunch(driverText: string): boolean {
  return unfinishedLaunchLead(driverText) !== null;
}

function unfinishedLaunchLead(driverText: string): string | null {
  if (UNFINISHED_LAUNCH.test(driverText)) return unknownLaunchLead(STOPPED_WAITING);
  return UNREPORTED_LAUNCH.test(driverText) ? unknownLaunchLead(LOST_LAUNCH_REPORT) : null;
}

function withUnfinishedLaunchLead(result: unknown, tool: string | undefined): DynamicRecord | null {
  if (tool !== LAUNCH_TOOL) return null;
  const led = withDriverText(result, (text) => {
    const lead = unfinishedLaunchLead(text);
    return lead === null ? null : afterLead(lead, text);
  });
  if (!led) return null;
  const structured = isDynamicRecord(led.structuredContent) ? led.structuredContent : {};
  return {
    ...led,
    structuredContent: { ...structured, code: UNCONFIRMED_CODE, effect: "unverifiable", retryable: false },
  };
}

function withLostDisplayLead(result: unknown, tool: string | undefined): DynamicRecord | null {
  if (tool !== DISPLAY_TOOL) return null;
  return withDriverText(result, (text) => (LOST_DISPLAY.test(text) ? afterLead(LOST_DISPLAY_LEAD, text) : null));
}

function withDisabledControlLead(result: unknown, tool: string | undefined): DynamicRecord | null {
  if (tool === undefined || !DISABLED_CONTROL_TOOLS.has(tool) || !isDynamicRecord(result)) return null;
  const structured = result.structuredContent;
  const led = withDriverText(result, (text) => {
    const lead = disabledControlLead(text);
    return lead === null ? null : afterLead(lead, withDriverAdvice(text, structured));
  });
  if (!led || !isDynamicRecord(structured)) return led;
  const steps = Array.isArray(structured.steps) ? { steps: structured.steps.map(withDisabledHint) } : {};
  return { ...led, structuredContent: { ...withDisabledHint(structured), ...steps } };
}

function disabledControlLead(driverText: string): string | null {
  const action = DISABLED_CONTROL.exec(driverText)?.[1];
  if (action === undefined || driverText.includes(BACKGROUND_ONLY_DISABLED)) return null;
  return action === SET_VALUE_TOOL ? DISABLED_VALUE_LEAD : DISABLED_PRESS_LEAD;
}

function withDriverAdvice(driverText: string, structured: unknown): string {
  const steps = isDynamicRecord(structured) && Array.isArray(structured.steps) ? structured.steps : [];
  const refused = steps.find((step) => isDynamicRecord(step) && step.code === DISABLED_CODE);
  const advice = isDynamicRecord(refused) ? refused.hint : undefined;
  if (typeof advice !== "string" || driverText.includes(advice)) return driverText;
  return `${driverText}\nNext: ${advice}`;
}

function withDisabledHint<T>(value: T): T | DynamicRecord {
  if (!isDynamicRecord(value) || value.code !== DISABLED_CODE) return value;
  const { next_call: _driverCall, ...rest } = value;
  return { ...rest, hint: MESSAGE_HINT };
}

function withUnsentClickLead(result: unknown, tool: string | undefined, atPoint: boolean): DynamicRecord | null {
  if (tool === undefined || !UNSENT_CLICK_TOOLS.has(tool) || !isDynamicRecord(result)) return null;
  const { structuredContent: structured } = result;
  const steps = isDynamicRecord(structured) && Array.isArray(structured.steps) ? structured.steps : [];
  const onElement = tool === CLICK_TOOL ? !atPoint : steps.some(isRefusedElementStep);
  const led = withDriverText(result, (text) =>
    isUnsentClick(text, onElement) ? afterLead(UNSENT_CLICK_LEAD, text) : null,
  );
  if (!led || !isDynamicRecord(structured)) return led;
  const reported = steps.length > 0 ? { steps: steps.map(withUnsentClickStep) } : {};
  return { ...led, structuredContent: { ...withoutRetryAdvice(structured), ...reported } };
}

function isUnsentClick(driverText: string, onElement: boolean): boolean {
  if (UNSENT_CLICK.test(driverText) || driverText.includes(NO_POINTER_FALLBACK)) return true;
  return onElement && driverText.includes(NO_BACKGROUND_INPUT);
}

function isRefusedElementStep(step: unknown): boolean {
  if (!isDynamicRecord(step) || step.tool !== CLICK_TOOL || step.ok !== false) return false;
  return isDynamicRecord(step.target) && typeof step.target.element === "string";
}

function withUnsentClickStep<T>(step: T): T | DynamicRecord {
  if (!isDynamicRecord(step) || typeof step.message !== "string") return step;
  if (!isUnsentClick(step.message, isRefusedElementStep(step))) return step;
  return { ...withoutRetryAdvice(step), message: afterLead(UNSENT_CLICK_STEP_LEAD, step.message) };
}

function withoutRetryAdvice(value: DynamicRecord): DynamicRecord {
  if (typeof value.hint !== "string") return value;
  const { next_call: _driverCall, suggestion: _retry, escalation: _foreground, ...rest } = value;
  return { ...rest, hint: MESSAGE_HINT };
}

function withUnconfirmedTyping(result: unknown): DynamicRecord | null {
  if (!isDynamicRecord(result) || !isDynamicRecord(result.structuredContent)) return null;
  const { structuredContent: structured } = result;
  const steps = Array.isArray(structured.steps) ? structured.steps : [];
  const unconfirmed = [structured, ...steps].find(isUnconfirmedTyping);
  if (!unconfirmed) return null;
  const corrected = withDriverText(result, (text) => unconfirmedTypingText(text, typedWindow(unconfirmed)));
  if (!corrected) return null;
  const reported = steps.length > 0 ? { steps: steps.map(withUnconfirmedTypingReport) } : {};
  return { ...corrected, structuredContent: { ...withUnconfirmedTypingReport(structured), ...reported } };
}

function isUnconfirmedTyping(value: unknown): value is DynamicRecord {
  if (!isDynamicRecord(value) || value.code !== INCOMPLETE_TYPING_CODE) return false;
  return value.delivered_chars === 0 || (typeof value.message === "string" && NO_TYPING_PROGRESS.test(value.message));
}

function typedWindow({ next_call: driverCall }: DynamicRecord): DynamicRecord | null {
  return isDynamicRecord(driverCall) && isDynamicRecord(driverCall.arguments) ? driverCall.arguments : null;
}

function withUnconfirmedTypingReport<T>(value: T): T | DynamicRecord {
  if (!isUnconfirmedTyping(value)) return value;
  const { delivered_chars: _count, retry_from_character: _offset, next_call: _driverCall, message, ...rest } = value;
  const window = typedWindow(value);
  const said = typeof message === "string" ? { message: unconfirmedTypingText(message, window) ?? message } : {};
  return {
    ...rest,
    ...said,
    ...windowListCall(window),
    code: UNCONFIRMED_CODE,
    effect: "unverifiable",
    retryable: false,
    hint: UNCONFIRMED_TYPING_HINT,
  };
}

function windowListCall(window: DynamicRecord | null): DynamicRecord {
  if (typeof window?.pid !== "number") return {};
  const session = typeof window.session === "string" ? { session: window.session } : {};
  return { next_call: { tool: LIST_WINDOWS_TOOL, arguments: { pid: window.pid, ...session } } };
}

function unconfirmedTypingText(driverText: string, window: DynamicRecord | null): string | null {
  if (!NO_TYPING_PROGRESS.test(driverText)) return null;
  const target =
    typeof window?.window_id === "number" ? `window_id ${window.window_id}` : "the window that you typed in";
  const corrected = driverText
    .replace(
      NO_TYPING_PROGRESS,
      (_sentence, requested: string, route: string) =>
        `type_text sent the keys for ${requested} character(s)${route}, ${UNCONFIRMED_TYPING_FACTS} First call list_windows with the same pid and find ${target}. ${VISIBLE_WINDOW_STEPS}`,
    )
    .replace(RESEND_HINT, () => UNCONFIRMED_TYPING_HINT);
  return `${HIDDEN_WINDOW_TYPING_RULE}\n${corrected}`;
}

function afterLead(lead: string, driverText: string): string {
  return `${lead}\nDriver message: ${driverText}`;
}

function withDriverText(result: unknown, rewrite: (driverText: string) => string | null): DynamicRecord | null {
  if (!isDynamicRecord(result) || result.isError !== true || !Array.isArray(result.content)) return null;
  for (const [at, item] of result.content.entries()) {
    if (!isDynamicRecord(item) || item.type !== "text" || typeof item.text !== "string") continue;
    const text = rewrite(item.text);
    if (text !== null) return { ...result, content: result.content.with(at, { ...item, text }) };
  }
  return null;
}

function withCoveredWindowLead(result: unknown): DynamicRecord | null {
  if (!isDynamicRecord(result) || result.isError === true || !Array.isArray(result.content)) return null;
  const structured = result.structuredContent;
  if (!isDynamicRecord(structured) || structured.code !== ACTIVATED_WINDOW_CODE) return null;
  const effect = structured.exact_window_effect;
  if (!isDynamicRecord(effect) || effect.unobstructed !== false) return null;
  return withSuccessLead({ ...result, structuredContent: structured }, result.content, COVERED_WINDOW_LEAD);
}

function withUnlistedAppLead(result: unknown, tool: string | undefined): DynamicRecord | null {
  if (tool !== LIST_WINDOWS_TOOL)
    return withDriverText(result, (text) => (NO_WINDOW_FOR_PID.test(text) ? afterLead(UNLISTED_APP_LEAD, text) : null));
  if (!isDynamicRecord(result) || result.isError === true || !Array.isArray(result.content)) return null;
  const structured = result.structuredContent;
  if (!isDynamicRecord(structured) || !Array.isArray(structured.windows) || structured.windows.length > 0) return null;
  return withSuccessLead({ ...result, structuredContent: structured }, result.content, UNLISTED_APP_LEAD);
}

function withPasswordHelperLead(result: unknown): DynamicRecord | null {
  const led = withDriverText(result, (text) =>
    PASSWORD_HELPER_REFUSAL.test(text) ? afterLead(PASSWORD_HELPER_LEAD, text) : null,
  );
  if (!led || !isDynamicRecord(led.structuredContent)) return led;
  const { steps, ...structured } = led.structuredContent;
  const reported = Array.isArray(steps) ? { steps: steps.map(withPasswordHelperHint) } : {};
  return { ...led, structuredContent: { ...withPasswordHelperHint(structured), ...reported } };
}

function withPasswordHelperHint<T>(value: T): T | DynamicRecord {
  if (!isDynamicRecord(value) || typeof value.hint !== "string") return value;
  const said = isDynamicRecord(value.refusal) ? value.refusal.message : value.message;
  return typeof said === "string" && PASSWORD_HELPER_REFUSAL.test(said) ? { ...value, hint: MESSAGE_HINT } : value;
}

function withSuccessLead(
  result: DynamicRecord & { structuredContent: DynamicRecord },
  content: readonly unknown[],
  lead: string,
): DynamicRecord | null {
  const [driverText] = textItems(content);
  if (driverText === undefined) return null;
  return {
    ...result,
    content: content.map((item) =>
      isDynamicRecord(item) && item.text === driverText ? { ...item, text: afterLead(lead, driverText) } : item,
    ),
    structuredContent: { message: lead, ...result.structuredContent },
  };
}

function withErrorReason(result: unknown): DynamicRecord | null {
  if (!isDynamicRecord(result) || result.isError !== true || !Array.isArray(result.content)) return null;
  const structured = result.structuredContent ?? {};
  if (!isDynamicRecord(structured) || Object.hasOwn(structured, "message")) return null;
  const message = textItems(result.content).find((text) => text.length > 0 && !text.startsWith(STRUCTURED_TEXT_LABEL));
  if (message === undefined) return null;
  const marked = ["code", "refusal", "status"].some((key) => Object.hasOwn(structured, key));
  const code = marked ? {} : { code: "tool_invocation_failed" };
  return { ...result, structuredContent: { ...structured, ...code, message } };
}

function refusalRecord(answer: DynamicRecord): DynamicRecord | null {
  const { error, exit_code: exitCode } = answer;
  if (typeof error !== "string" || error.length === 0) return null;
  return {
    ok: true,
    result: {
      content: [{ type: "text", text: error }],
      isError: true,
      structuredContent: {
        exit_code: typeof exitCode === "number" ? exitCode : 1,
        code: "tool_invocation_failed",
        message: error,
      },
    },
  };
}

function withStructuredText(result: unknown, tool?: string): DynamicRecord | null {
  if (!isDynamicRecord(result) || !Array.isArray(result.content)) return null;
  const structured = result.structuredContent;
  if (!isDynamicRecord(structured)) return null;
  const texts = textItems(result.content);
  if (texts.some((text) => text.startsWith(STRUCTURED_TEXT_LABEL))) return null;
  const copy = compactCopy(structured, texts, tool);
  if (Object.keys(copy).length === 0) return null;
  return { ...result, content: [...result.content, { type: "text", text: structuredText(copy) }] };
}

function textItems(content: readonly unknown[]): string[] {
  return content.flatMap((item) =>
    isDynamicRecord(item) && item.type === "text" && typeof item.text === "string" ? [item.text] : [],
  );
}

function compactCopyArray(items: readonly unknown[], texts: readonly string[]): readonly unknown[] {
  return items.map((entry) => {
    if (isRepeatedText(entry, texts)) return "[see above]";
    if (Array.isArray(entry)) return compactCopyArray(entry, texts);
    if (isDynamicRecord(entry)) return compactCopy(entry, texts, undefined);
    return entry;
  });
}

function isTrivialRunStep(step: unknown, texts: readonly string[]): boolean {
  if (!isDynamicRecord(step) || step.ok !== true) return false;
  for (const [key, value] of Object.entries(step)) {
    if (TRIVIAL_STEP_KEYS.has(key)) continue;
    if (key === "effect" && value === "confirmed") continue;
    if (
      key === "message" &&
      typeof value === "string" &&
      (value === "Sent" || value.length === 0 || isInTexts(value, texts))
    )
      continue;
    return false;
  }
  return true;
}

function compactRunSteps(steps: readonly unknown[], texts: readonly string[]): readonly unknown[] | null {
  const summarized = texts.some((text) => /\bsteps?\b|\bok\b/u.test(text));
  if (!summarized) return compactCopyArray(steps, texts);
  if (steps.length > 0 && steps.every((step) => isTrivialRunStep(step, texts))) return null;
  const kept: unknown[] = [];
  let omittedAny = false;
  for (const [index, step] of steps.entries()) {
    if (isTrivialRunStep(step, texts)) {
      omittedAny = true;
      continue;
    }
    const compacted = isDynamicRecord(step)
      ? compactCopy(step, texts, undefined)
      : Array.isArray(step)
        ? compactCopyArray(step, texts)
        : step;
    if (omittedAny && isDynamicRecord(compacted) && !Object.hasOwn(compacted, "index")) {
      kept.push({ index, ...compacted });
    } else {
      kept.push(compacted);
    }
  }
  return kept.length > 0 ? kept : null;
}

function compactCopy(
  structured: DynamicRecord,
  texts: readonly string[],
  tool: string | undefined,
  isObservation = false,
): DynamicRecord {
  const elements = structured.elements;
  const hasElements = Array.isArray(elements);
  const fields: Array<[string, unknown]> = [];
  for (const [key, rawValue] of Object.entries(structured)) {
    if (hasElements && (key === "elements" || key === "_note")) continue;
    if (ALWAYS_OMIT_KEYS.has(key)) continue;
    if (OMIT_WHEN_TRUE_KEYS.has(key) && rawValue === true) continue;
    if (key === "degraded" && rawValue === false) continue;
    if (key === "returned_element_count" && typeof rawValue === "number" && rawValue === structured.element_count)
      continue;
    if (EMPTY_OMIT_ARRAY_KEYS.has(key) && Array.isArray(rawValue) && rawValue.length === 0) continue;
    if (isObservation && key === "ok" && rawValue === true && texts.some((text) => /\bok\b/iu.test(text))) continue;
    if (
      isObservation &&
      key === "tool" &&
      typeof rawValue === "string" &&
      rawValue.length > 0 &&
      isInTexts(rawValue, texts)
    )
      continue;
    if (
      OMIT_IF_IN_TEXT_KEYS.has(key) &&
      typeof rawValue === "string" &&
      rawValue.length > 0 &&
      isInTexts(rawValue, texts)
    )
      continue;
    if (isVerbatimHeaderField(key, rawValue, texts)) continue;
    if (PRESERVED_OBJECT_KEYS.has(key)) {
      fields.push([key, rawValue]);
      continue;
    }
    if (!PRESERVED_METADATA_KEYS.has(key) && isRepeatedText(rawValue, texts)) continue;
    if (tool === RUN_STEPS_TOOL && key === "steps" && Array.isArray(rawValue)) {
      const steps = compactRunSteps(rawValue, texts);
      if (steps !== null) fields.push([key, steps]);
      continue;
    }
    if (key === "observation" && isDynamicRecord(rawValue)) {
      const observation = compactCopy(rawValue, texts, undefined, true);
      if (Object.keys(observation).length > 0) fields.push([key, observation]);
      continue;
    }
    if (isObservation && key === "state" && isDynamicRecord(rawValue)) {
      const state = compactCopy(rawValue, texts, undefined, false);
      if (Object.keys(state).length > 0) fields.push([key, state]);
      continue;
    }
    const nextValue = Array.isArray(rawValue)
      ? compactCopyArray(rawValue, texts)
      : isDynamicRecord(rawValue)
        ? compactCopy(rawValue, texts, undefined, false)
        : rawValue;
    fields.push([key, nextValue]);
  }
  const address = hasElements && elements.length > 0 ? elementAddress(elements, structured.snapshot_id) : {};
  return { ...Object.fromEntries(fields), ...address };
}

function isVerbatimHeaderField(key: string, value: unknown, texts: readonly string[]): boolean {
  if (key === "pid" && (typeof value === "number" || (typeof value === "string" && value.length > 0)))
    return hasKeyValueInTexts(texts, "pid", value);
  if (key === "window_id" && (typeof value === "number" || (typeof value === "string" && value.length > 0)))
    return hasKeyValueInTexts(texts, "window_id", value);
  if (key === "snapshot_id" && typeof value === "string" && value.length > 0)
    return hasKeyValueInTexts(texts, "snapshot_id", value);
  if (key === "element_count" && typeof value === "number")
    return hasKeyValueInTexts(texts, "elements", value) || hasKeyValueInTexts(texts, "element_count", value);
  return false;
}

function isKeyChar(code: number): boolean {
  return (
    (code >= 0x30 && code <= 0x39) || (code >= 0x41 && code <= 0x5a) || (code >= 0x61 && code <= 0x7a) || code === 0x5f
  );
}

function isValueChar(code: number): boolean {
  return isKeyChar(code) || code === 0x2d;
}

function hasBoundedToken(
  text: string,
  token: string,
  isBeforeChar: (code: number) => boolean,
  isAfterChar: (code: number) => boolean,
): boolean {
  let at = text.indexOf(token);
  while (at >= 0) {
    const beforeOk = at === 0 || !isBeforeChar(text.charCodeAt(at - 1));
    const end = at + token.length;
    const afterOk = end === text.length || !isAfterChar(text.charCodeAt(end));
    if (beforeOk && afterOk) return true;
    at = text.indexOf(token, at + 1);
  }
  return false;
}

function hasKeyValueInTexts(texts: readonly string[], label: string, value: string | number): boolean {
  const token = `${label}=${String(value)}`;
  return texts.some((text) => hasBoundedToken(text, token, isKeyChar, isValueChar));
}

function elementAddress(elements: readonly unknown[], snapshotId: unknown): DynamicRecord {
  if (typeof snapshotId === "string") return { element_address: ELEMENT_ADDRESS_NOTE };
  const tokens: Record<string, string> = {};
  for (const element of elements) {
    if (!isDynamicRecord(element)) continue;
    const { element_index: index, element_token: token } = element;
    if (typeof index === "number" && typeof token === "string") tokens[String(index)] = token;
  }
  return Object.keys(tokens).length > 0 ? { element_tokens: tokens } : {};
}

function isInTexts(value: string, texts: readonly string[]): boolean {
  return texts.some((text) => text.includes(value));
}

function isRepeatedText(value: unknown, texts: readonly string[]): boolean {
  return typeof value === "string" && value.length >= REPEATED_TEXT_MIN_CHARS && isInTexts(value, texts);
}

function structuredText(copy: DynamicRecord): string {
  const json = redactSecretsKeepingUnscanned(jsonWithoutBinaryText(copy));
  if (json.length <= MAX_STRUCTURED_TEXT_CHARS) return `${STRUCTURED_TEXT_LABEL}\n${json}`;
  const lastKept = json.charCodeAt(MAX_STRUCTURED_TEXT_CHARS - 1);
  const end = lastKept >= 0xd800 && lastKept <= 0xdbff ? MAX_STRUCTURED_TEXT_CHARS - 1 : MAX_STRUCTURED_TEXT_CHARS;
  return `${STRUCTURED_TEXT_LABEL}\n${json.slice(0, end)}\n[OpenBot cut this copy at ${end} of ${json.length} characters. Ask the tool for less: get_window_state takes query and max_elements.]`;
}
