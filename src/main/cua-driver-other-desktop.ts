import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";

export interface TargetWindow {
  pid: number | null;
  windowId: number | null;
  app: string | null;
  title: string | null;
}

export interface VisibleInput {
  window: TargetWindow | null;
  elementToken: unknown;
  typesText: boolean;
  onlyAsRetry: boolean;
}

interface Step {
  tool: string;
  args: DynamicRecord;
}

const FOREGROUND = "foreground";
const BACKGROUND = "background";
const FOREGROUND_TOOLS: ReadonlySet<string> = new Set([
  "click",
  "double_click",
  "right_click",
  "drag",
  "press_key",
  "hotkey",
  "type_text",
]);
const APP_ADDRESSED_STEPS: ReadonlySet<string> = new Set([
  "scroll",
  "set_value",
  "set",
  "move_cursor",
  "hover",
  "mouse_move",
]);
const CLICK_STEPS: ReadonlySet<string> = new Set(["click", "double_click", "right_click", "triple_click"]);
const TYPING_STEPS: ReadonlySet<string> = new Set(["type_text", "type"]);
const READ_STEP = /^(?:get_|list_|zoom|verify_state)|screenshot/u;
const ELEMENT_KEYS = ["element_token", "element_index", "role", "name", "label", "x"] as const;

const ANY_WINDOW: TargetWindow = { pid: null, windowId: null, app: null, title: null };

export const KEY_FORWARDER_APPS = ["com.apple.ScreenSharing", "com.apple.iphonesimulator"] as const;

export const OTHER_DESKTOP_REFUSAL =
  "OpenBot sent nothing: the target window is on another desktop (Space), so this input could go to a different app. Call bring_to_front once with the same pid and window_id, then call list_windows with that pid. Send the input again only when on_current_space is true for the window. If it stays false, stop and ask the user in one plain sentence to open the desktop with this window. Do not use scope desktop to go around this. When this was run_steps or run_script, nothing in it ran. In run_script, write the pid and windowId of the window as numbers in cua.getApp.";

export function visibleInputOf(tool: string, args: DynamicRecord): VisibleInput[] {
  if (!FOREGROUND_TOOLS.has(tool) || deliveryMode(args) !== FOREGROUND || !usesGlobalInput(tool, args)) return [];
  const window = targetWindowIn(args) ?? windowIn(args);
  return [inputOf(tool, args, window && isExact(window) ? window : null, false)];
}

export function visibleInputsOfSteps(args: DynamicRecord, readStep: (raw: unknown) => Step | null): VisibleInput[] {
  const inputs: VisibleInput[] = [];
  let context = windowIn(args);
  for (const raw of Array.isArray(args.steps) ? args.steps : []) {
    if (isDynamicRecord(raw) && isDynamicRecord(raw.wait_for)) context = windowIn(raw.wait_for) ?? context;
    const step = readStep(raw);
    if (!step && isDynamicRecord(raw))
      for (const check of [raw.expect].flat()) context = (isDynamicRecord(check) && windowIn(check)) || context;
    if (!step || READ_STEP.test(step.tool.toLowerCase())) continue;
    if (usesDesktopScope(step.args)) break;
    const own = windowIn(step.args);
    const target = targetWindowIn(step.args);
    context = own ?? context ?? target;
    const mode = deliveryMode(step.args) ?? deliveryMode(args);
    const onlyAsRetry = mode === null && isTrue(args.foreground_fallback);
    if ((mode !== FOREGROUND && !onlyAsRetry) || !usesGlobalInput(step.tool, step.args)) continue;
    const window = target ?? context;
    inputs.push(inputOf(step.tool, step.args, own && namesOnlyPid(own) ? null : window, onlyAsRetry));
  }
  return inputs;
}

export function visibleInputsOfScript({ script }: DynamicRecord): VisibleInput[] {
  if (typeof script !== "string" || !/foreground/iu.test(script)) return [];
  const named = (pattern: RegExp) => Array.from(script.matchAll(pattern), ([, value]) => value);
  const windowIds = named(/win(?:dow)?_?(?:id)?["'`]?\s*[:=]\s*["'`]?(\d+)/giu);
  const pids = named(/pid["'`]?\s*[:=]\s*["'`]?(\d+)/giu);
  const apps = named(/\b(?:getApp|launch)\(\s*["'`]([^"'`]+)/gu);
  const unclear =
    windowIds.length === 0 && (/window_?id["'`]?\s*[:,}]/iu.test(script) || pids.length + apps.length === 0);
  const targets = [
    ...windowIds.map((value) => windowIn({ window_id: value })),
    ...pids.map((value) => windowIn({ pid: value })),
    ...apps.map((value) => windowIn({ app: value })),
    ...(unclear ? [ANY_WINDOW] : []),
  ];
  return targets.map((target) => inputOf("click", {}, target, false));
}

export function distinctInputs(inputs: readonly VisibleInput[]): VisibleInput[] {
  const byRoute = inputs.map((input) => [JSON.stringify({ ...input, elementToken: null }), input] as const);
  return [...new Map(byRoute).values()];
}

export function windowListArgs(target: TargetWindow): DynamicRecord {
  const { pid, app } = target;
  return { ...(pid === null || namesOnlyPid(target) ? {} : { pid }), ...(app === null ? {} : { app }) };
}

export function pidOnAnotherDesktop(windowList: unknown, target: TargetWindow): number | null {
  const listed = windowsIn(windowList).filter(
    (window) =>
      (target.pid === null || window.pid === target.pid) &&
      (target.windowId === null || window.window_id === target.windowId),
  );
  const named = target.app === null ? [] : listed.filter((window) => contains(window.app_name, target.app));
  const candidates = (named.length > 0 ? named : listed).filter(
    (window) => target.title === null || contains(window.title, target.title),
  );
  const isVisible = (window: DynamicRecord) => window.is_on_screen === true && window.on_current_space !== false;
  if (target !== ANY_WINDOW && candidates.some(isVisible)) return null;
  const hidden = candidates.find((window) => window.on_current_space === false && !hasNoDesktop(window));
  return hidden ? numberIn(hidden.pid) : null;
}

function hasNoDesktop({ space_ids: desktops }: DynamicRecord): boolean {
  return Array.isArray(desktops) && desktops.length === 0;
}

export function windowsIn(windowList: unknown): DynamicRecord[] {
  const structured = isDynamicRecord(windowList) ? windowList.structuredContent : null;
  return isDynamicRecord(structured) && Array.isArray(structured.windows)
    ? structured.windows.filter(isDynamicRecord)
    : [];
}

function inputOf(tool: string, args: DynamicRecord, window: TargetWindow | null, onlyAsRetry: boolean): VisibleInput {
  const { element_token: elementToken } = args;
  const typesText = TYPING_STEPS.has(tool.toLowerCase()) && !namesPoint(args);
  return { window, elementToken, typesText, onlyAsRetry };
}

function usesGlobalInput(tool: string, args: DynamicRecord): boolean {
  const step = tool.toLowerCase();
  if (usesDesktopScope(args) || APP_ADDRESSED_STEPS.has(step)) return false;
  if (!CLICK_STEPS.has(step) && !pressesElement(step, args)) return true;
  const holdsModifier = Array.isArray(args.modifier) && args.modifier.length > 0;
  return namesPoint(args) || holdsModifier;
}

function pressesElement(step: string, args: DynamicRecord): boolean {
  return step === "press" && isUnset(args.key) && ELEMENT_KEYS.some((key) => !isUnset(args[key]));
}

function namesPoint({ x }: DynamicRecord): boolean {
  return numberIn(x) !== null;
}

function isUnset(value: unknown): boolean {
  return value === undefined || value === null;
}

function usesDesktopScope(args: DynamicRecord): boolean {
  const target = isDynamicRecord(args.target) ? args.target : null;
  return args.scope === "desktop" || args.coordinate_frame === "desktop" || target?.kind === "desktop";
}

function deliveryMode({ delivery_mode: mode }: DynamicRecord): typeof FOREGROUND | typeof BACKGROUND | null {
  const named = typeof mode === "string" ? mode.toLowerCase() : null;
  return named === FOREGROUND || named === BACKGROUND ? named : null;
}

function targetWindowIn({ target }: DynamicRecord): TargetWindow | null {
  return isDynamicRecord(target) ? windowIn(target) : null;
}

function windowIn(args: DynamicRecord): TargetWindow | null {
  const window = {
    pid: numberIn(args.pid),
    windowId: numberIn(args.window_id),
    app: textIn(args.app),
    title: textIn(args.window),
  };
  return Object.values(window).some((field) => field !== null) ? window : null;
}

function isExact({ pid, windowId }: TargetWindow): boolean {
  return pid !== null && windowId !== null;
}

function namesOnlyPid({ pid, windowId, app, title }: TargetWindow): boolean {
  return pid !== null && windowId === null && app === null && title === null;
}

function contains(value: unknown, part: string | null): boolean {
  return typeof value === "string" && part !== null && value.trim().toLowerCase().includes(part.toLowerCase());
}

function textIn(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value.trim() : null;
}

function numberIn(value: unknown): number | null {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

function isTrue(value: unknown): boolean {
  return value === true || (typeof value === "string" && value.trim().toLowerCase() === "true");
}
