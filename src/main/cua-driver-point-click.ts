import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { MENU_STOPPED_REPORT } from "./cua-driver-structured-text";
import type { OpenWindows } from "./windows-open-windows";

export const DRAG_TOOL = "drag";

const BROWSER_CLASS_UNKNOWN_TO_DRIVER = /^(?!Chrome_WidgetWin_|CefBrowser).+_WidgetWin_\d+$/u;

const WINDOW_ARGUMENTS = ["pid", "window_id", "app", "window", "target"];
const OTHER_ARGUMENTS = ["session", "scope", "from_zoom", "delivery_mode", "ui_tree_revision"];
const SHARED_ARGUMENTS: ReadonlySet<string> = new Set([...WINDOW_ARGUMENTS, ...OTHER_ARGUMENTS]);

const POSTED_PRESS =
  /Posted drag( \(middle button\))? to pid (\d+) from window-pixel (\([^)]*\)) → \3, screen (\([^)]*\)) → \4 in 0ms \/ 1 steps\./gu;
const DRIVER_DRAG_HINT = "The drag was posted but no drop was confirmed.";
const CLICK_HINT =
  "The click was sent but nothing confirmed it. Read what changed before clicking again; a repeat can toggle or double-fire.";
const STEP_LINE = /^(\d+)\. /u;
const DRAG_STEP_LABEL = /^(\d+\. )drag /u;

const NAME_THE_WINDOW =
  "OpenBot sent nothing: this click names no window_id, and a browser is open in which Computer Use can press a hidden page button. Send the click again with the pid and window_id that list_windows shows for the window.";
const ONLY_THE_POINT =
  "OpenBot sent nothing: in this browser, a click at a point takes only pid, window_id, x and y, with no capture_id. Take a new picture with get_window_state, and send the click again with the x and y of that picture.";

export type ClickedSteps = ReadonlyMap<number, { endsCall: boolean; afterInput: boolean }>;

const isBrowserUnknownToDriver = (windowClass: string | null) =>
  windowClass !== null && BROWSER_CLASS_UNKNOWN_TO_DRIVER.test(windowClass);

function numberOf(value: unknown): number | null {
  const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof number === "number" && Number.isFinite(number) ? number : null;
}

function pressAtPoint(args: DynamicRecord): DynamicRecord | "unsupported" | null {
  const given = Object.fromEntries(Object.entries(args).filter(([, value]) => value !== null));
  const { x: givenX, y: givenY, button = "left", count = 1, modifier = [], ...rest } = given;
  const x = numberOf(givenX);
  const y = numberOf(givenY);
  if (x === null || y === null || (button !== "left" && button !== "middle") || numberOf(count) !== 1) return null;
  if (!Array.isArray(modifier) || modifier.length > 0 || rest.element_token !== undefined) return null;
  if (rest.coordinate_frame === "desktop" || (isDynamicRecord(rest.target) && rest.target.kind === "desktop"))
    return null;
  if ((rest.scope ?? "window") !== "window" || (rest.delivery_mode ?? "background") !== "background") return null;
  if (Object.keys(rest).some((key) => !SHARED_ARGUMENTS.has(key))) return "unsupported";
  return { ...rest, button, from_x: x, from_y: y, to_x: x, to_y: y, duration_ms: 0, steps: 1 };
}

export function pointClick(
  args: DynamicRecord,
  window: DynamicRecord,
  open: OpenWindows,
): { press: DynamicRecord } | { refusal: string } | null {
  const press = pressAtPoint(args);
  if (press === null) return null;
  const target = isDynamicRecord(window.target) ? window.target : {};
  const pid = numberOf(window.pid) ?? numberOf(target.pid);
  const windowId = numberOf(window.window_id) ?? numberOf(target.window_id);
  if (windowId === null && pid === null)
    return canNameUnknownBrowser(window, open) ? { refusal: NAME_THE_WINDOW } : null;
  const inUnknownBrowser =
    windowId === null
      ? open.visible().some((shown) => shown.pid === pid && isBrowserUnknownToDriver(shown.windowClass))
      : isBrowserUnknownToDriver(open.classOf(windowId));
  if (!inUnknownBrowser) return null;
  return press === "unsupported" ? { refusal: ONLY_THE_POINT } : { press };
}

function canNameUnknownBrowser({ app, window: title }: DynamicRecord, open: OpenWindows): boolean {
  const has = (text: string, part: unknown) =>
    typeof part !== "string" || text.toLowerCase().includes(part.trim().toLowerCase());
  const windows = open.visible();
  const runs = windows.some((window) => has(window.app, app));
  return windows.some(
    (window) =>
      isBrowserUnknownToDriver(window.windowClass) &&
      (!runs || window.app === "" || has(window.app, app)) &&
      has(window.title, title),
  );
}

const INTERRUPTED = "input interrupted: ";
const LOOK_FIRST =
  "The desktop changed at this click, so the driver could not confirm it. The click can have arrived: often the change is the list, menu or dialog that it opened. Do not click again before you look, because a second click can close it. Call get_window_state, and get_desktop_state when the window looks unchanged.";
const STEPS_LEFT = " The steps after it did not run. Send only those in a new call, after you looked.";

function withInterruptedClick(result: DynamicRecord, clickedSteps: ClickedSteps): DynamicRecord {
  const { content, structuredContent } = result;
  if (result.isError !== true || !Array.isArray(content)) return result;
  const report = isDynamicRecord(structuredContent) ? structuredContent : {};
  const steps = Array.isArray(report.steps) ? report.steps : null;
  const failed = steps?.findIndex((step) => isDynamicRecord(step) && step.ok === false) ?? 0;
  const said = steps ? steps[failed]?.message : content.find(isDynamicRecord)?.text;
  const click = clickedSteps.get(failed);
  if (!click || typeof said !== "string" || !said.includes(INTERRUPTED)) return result;
  if (click.afterInput && said.includes(MENU_STOPPED_REPORT)) return result;
  const hint = click.endsCall ? LOOK_FIRST : LOOK_FIRST + STEPS_LEFT;
  const sent = { effect: "unverifiable", hint };
  const ok = click.endsCall && !click.afterInput;
  const { code: _code, ...rest } = report;
  const step = click.afterInput
    ? { ...steps?.[failed], hint }
    : { index: failed, tool: "click", ok: true, message: said, ...sent };
  return {
    ...result,
    isError: !ok,
    content: [{ type: "text", text: `${hint}\nDriver message: ${said}` }, ...content.slice(1)],
    structuredContent: steps
      ? { ...(ok ? rest : report), ok, failed_step: ok ? null : failed, steps: steps.with(failed, step) }
      : { ...sent, route: "synthetic_events", delivery: { mode: "background" } },
  };
}

export function describedAsClick(answer: DynamicRecord, clickedSteps: ClickedSteps): DynamicRecord {
  if (!isDynamicRecord(answer.result)) return answer;
  const result = withInterruptedClick(answer.result, clickedSteps);
  const { content, structuredContent } = result;
  const batch = isDynamicRecord(structuredContent) && Array.isArray(structuredContent.steps);
  const describe = (text: string) => (batch ? stepLinesAsClick(text, clickedSteps) : textAsClick(text));
  return {
    ...answer,
    result: {
      ...result,
      ...(Array.isArray(content) ? { content: content.map((item) => contentAsClick(item, describe)) } : {}),
      ...(isDynamicRecord(structuredContent)
        ? { structuredContent: reportAsClick(structuredContent, clickedSteps) }
        : {}),
    },
  };
}

function contentAsClick<T>(item: T, describe: (text: string) => string): T | DynamicRecord {
  return isDynamicRecord(item) && typeof item.text === "string" ? { ...item, text: describe(item.text) } : item;
}

function stepLinesAsClick(text: string, clickedSteps: ClickedSteps): string {
  let clicked = false;
  return text
    .split("\n")
    .map((line) => {
      const step = STEP_LINE.exec(line)?.[1];
      if (step !== undefined) clicked = clickedSteps.has(Number(step) - 1);
      return clicked ? textAsClick(line.replace(DRAG_STEP_LABEL, "$1click ")) : line;
    })
    .join("\n");
}

function reportAsClick(report: DynamicRecord, clickedSteps: ClickedSteps): DynamicRecord {
  if (!Array.isArray(report.steps)) return fieldsAsClick(report);
  const steps = report.steps.map((step) =>
    isDynamicRecord(step) && typeof step.index === "number" && clickedSteps.has(step.index)
      ? { ...fieldsAsClick(step), tool: "click" }
      : step,
  );
  return { ...report, steps };
}

function fieldsAsClick(fields: DynamicRecord): DynamicRecord {
  const described = Object.entries(fields).map(([key, value]) => [
    key,
    typeof value === "string" ? textAsClick(value) : value,
  ]);
  return Object.fromEntries(described);
}

function textAsClick(text: string): string {
  if (text.startsWith(DRIVER_DRAG_HINT)) return CLICK_HINT;
  return text
    .replace(POSTED_PRESS, "Posted click$1 to pid $2 at window-pixel $3, screen $4 (background, no foreground swap).")
    .replaceAll("the drag starts on the window's", "the click is on the window's")
    .replaceAll("Re-issue the same drag with", "Send the same click with");
}
