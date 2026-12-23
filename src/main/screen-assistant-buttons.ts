import { isDynamicRecord, isValueArray } from "@openbot/contracts/runtime-values";
import type { Point, Rectangle } from "electron";
import { elementFrames } from "./cua-driver-element-cursor";
import type { AssistantTarget } from "./screen-assistant-desktop";
import type { AssistantAction, AssistantImageSize, ButtonPosition } from "./screen-assistant-plan";
import { desktopToGrid, gridToDesktop, gridToImage, holdsPoint, rectangleCenter } from "./screen-geometry";

export interface ScreenButton {
  name: string;
  token: string;
  revision: number;
  bounds: Rectangle;
  center: Point;
  enabled: boolean;
  unique: boolean;
}

function buttonName(label: string): string {
  return label.trim().replace(/\s+/gu, " ").toLowerCase();
}

export function buttonLabel(target: string): string {
  return buttonName(target)
    .replace(/^the /u, "")
    .replace(/(?: button)?(?: once)?$/u, "");
}

function localButton(name: string): boolean {
  return /^(?:search|find|find next|find previous|help|preview|zoom in|zoom out|reset zoom|show sidebar|hide sidebar|toggle sidebar|show details|hide details|full screen|exit full screen)$/u.test(
    name,
  );
}

export function localButtons(
  buttons: readonly ScreenButton[],
  targets: readonly string[],
  visible: (point: Point) => boolean,
) {
  const selected: ScreenButton[] = [];
  for (const target of targets) {
    const name = buttonLabel(target);
    if (!localButton(name)) return [];
    const button = namedButton(buttons, name);
    if (!button || selected.includes(button) || !visible(button.center)) return [];
    selected.push(button);
  }
  return selected;
}

function sameFrame(a: Rectangle, b: Rectangle) {
  return (
    Math.abs(a.x - b.x) <= 1 &&
    Math.abs(a.y - b.y) <= 1 &&
    Math.abs(a.width - b.width) <= 1 &&
    Math.abs(a.height - b.height) <= 1
  );
}

function screenElements(result: unknown, target: AssistantTarget) {
  const state = isDynamicRecord(result) ? result.structuredContent : null;
  if (
    !isDynamicRecord(state) ||
    state.pid !== target.pid ||
    state.window_id !== target.windowId ||
    state.window_title !== target.title ||
    state.truncated !== false ||
    state.degraded ||
    !isValueArray(state.elements) ||
    !state.elements.length ||
    state.elements.length > 400 ||
    state.returned_element_count !== state.elements.length ||
    state.total_element_count !== state.elements.length ||
    typeof state.snapshot_id !== "string" ||
    !/^s[0-9a-f]{8}$/u.test(state.snapshot_id) ||
    typeof state.ui_tree_revision !== "number" ||
    !Number.isSafeInteger(state.ui_tree_revision) ||
    state.ui_tree_revision < 0
  )
    return null;
  return { state, elements: state.elements, revision: state.ui_tree_revision };
}

export function windowWithoutTextField(result: unknown, target: AssistantTarget) {
  const tree = screenElements(result, target);
  return (
    !!tree &&
    tree.elements.every(
      (item) =>
        isDynamicRecord(item) &&
        typeof item.role === "string" &&
        !["AXTextField", "AXTextArea", "AXComboBox", "AXSecureTextField"].includes(item.role),
    )
  );
}

export function screenButtons(result: unknown, target: AssistantTarget, display: Rectangle): ScreenButton[] {
  const tree = screenElements(result, target);
  if (!tree) return [];
  const { state, elements, revision } = tree;
  const frames = elementFrames(state);
  if (!frames) return [];
  const buttons: Omit<ScreenButton, "unique">[] = [];
  for (const entry of elements) {
    if (!isDynamicRecord(entry) || entry.role !== "AXButton") continue;
    const label = entry.title || entry.label;
    if (typeof label !== "string" || !label.trim() || label.length > 180) continue;
    const index = entry.element_index;
    if (
      typeof index !== "number" ||
      !Number.isSafeInteger(index) ||
      index < 0 ||
      entry.element_token !== `${state.snapshot_id}:${index}`
    )
      return [];
    const location = frames.get(index);
    if (!location || !sameFrame(location.window, target.bounds)) return [];
    const middle = rectangleCenter(location.frame);
    const name = buttonName(label);
    const enabled =
      entry.enabled === true &&
      !entry.hidden &&
      isValueArray(entry.actions) &&
      entry.actions.includes("AXPress") &&
      (!entry.label || (typeof entry.label === "string" && buttonName(entry.label) === name)) &&
      holdsPoint(target.bounds, middle);
    buttons.push({
      name,
      center: desktopToGrid(display, middle),
      bounds: location.frame,
      token: entry.element_token,
      revision,
      enabled,
    });
  }
  const names = new Map<string, number>();
  for (const { name } of buttons) names.set(name, (names.get(name) ?? 0) + 1);
  return buttons.map((button) => ({ ...button, unique: names.get(button.name) === 1 }));
}

export function namedButton(buttons: readonly ScreenButton[], name: string) {
  const matches = buttons.filter((button) => button.name === name);
  const candidate = matches.length === 1 ? matches[0] : null;
  if (!candidate?.enabled) return null;
  return buttonAtPosition(buttons, rectangleCenter(candidate.bounds)) === candidate ? candidate : null;
}

function buttonAtPosition(buttons: readonly ScreenButton[], point: Point) {
  const found = buttons.filter(({ bounds }) => holdsPoint(bounds, point));
  return found.length > 1 ? null : found[0];
}

export function buttonSequence(
  buttons: readonly ScreenButton[],
  request: string,
  count: number,
  labels: string[],
  size: AssistantImageSize,
  visible: (point: Point) => boolean,
): { names: string[]; positions?: ButtonPosition[] } {
  if (count < 2 || buttons.length < count) return { names: labels };
  let names = labels;
  if (!names.length && /\bbuttons in alphabetical order[.!?]?$/iu.test(request)) {
    const available = buttons.filter((button) => button.enabled && visible(button.center));
    if (available.length !== count || !available.every((button) => /^[a-z]+(?: [a-z]+)*$/u.test(button.name)))
      return { names };
    names = available.map((button) => button.name).sort();
  }
  if (names.length !== count || new Set(names).size !== count) return { names };
  const positions = [];
  for (const name of names) {
    const selected = namedButton(buttons, name);
    if (!selected || !visible(selected.center)) return { names };
    positions.push(gridToImage(size, selected.center));
  }
  positions.sort((a, b) => a.y - b.y || a.x - b.x);
  return { names, positions };
}

export function bindButtons(
  buttons: readonly ScreenButton[],
  actions: readonly AssistantAction[],
  labels: readonly string[],
  display: Rectangle,
) {
  const bound: (ScreenButton | undefined)[] = [];
  for (const [index, action] of actions.entries()) {
    if (action.kind !== "click") continue;
    const label = labels[index];
    const at = buttonAtPosition(buttons, gridToDesktop(display, action));
    if (at === null) return null;
    if (label && buttons.some((item) => item.name === label) && at?.name !== label) return null;
    if (!at) continue;
    if (!at.enabled || (labels.length && bound.includes(at))) return null;
    bound[index] = at;
  }
  return bound;
}

export function matchingButton(buttons: readonly ScreenButton[], previous: ScreenButton) {
  const next = buttonAtPosition(buttons, rectangleCenter(previous.bounds));
  return previous.enabled &&
    next?.enabled &&
    next.name === previous.name &&
    (next.unique || !previous.unique) &&
    sameFrame(previous.bounds, next.bounds)
    ? next
    : null;
}
