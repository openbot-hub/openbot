import type { Point, Rectangle } from "electron";
import { type AnnotationSurface, visiblePoint } from "./screen-assistant-annotation";
import { type AssistantAction, spokenNumber } from "./screen-assistant-plan";
import { desktopToGrid, holdsPoint, rectangleCenter } from "./screen-geometry";

type Scroll = Pick<Extract<AssistantAction, { kind: "scroll" }>, "direction" | "amount">;

export type LocalStep =
  | { kind: "input"; actions: AssistantAction[] }
  | { kind: "browser"; action: AssistantAction }
  | { kind: "edge"; key: "home" | "end" }
  | { kind: "history"; name: "back" | "forward"; action: AssistantAction }
  | { kind: "edit"; name: "undo" | "redo" | "select all"; action: AssistantAction }
  | ({ kind: "scroll" } & Scroll)
  | { kind: "app"; name: string; launch: boolean }
  | { kind: "menu"; path: readonly string[] };

interface LocalMemory {
  answering: boolean;
  previous: LocalStep[] | null;
}

const MAX_LOCAL_INPUTS = 24;
const PAGE_LINES = 9;

export function navigationKey(action: AssistantAction): boolean {
  if (action.kind !== "key") return false;
  if (action.modifiers)
    return action.name === "tab" && action.modifiers.length === 1 && action.modifiers[0] === "shift";
  return ["tab", "left", "right", "up", "down", "pageup", "pagedown", "home", "end"].includes(action.name);
}

function navigationKeys(cue: string, answering: boolean): AssistantAction[] | null {
  const explicit = /^(?:press|hit) /u.test(cue);
  if (answering && !explicit) return null;
  const sequence = cue
    .replace(/[,.!?;:]/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .replace(/^go /u, "");
  const part =
    /(?:(?:press|hit) (?:the )?)?((?:up|down|left|right)(?: arrow)?|(?:shift[ +-])?tab|page (?:up|down)|home|end)(?: key)?(?: (once|twice)| ([1-9]\d?|[a-z]+) times)?(?: (?:and then |then |and )?|$)/uy;
  const actions: AssistantAction[] = [];
  while (part.lastIndex < sequence.length) {
    const match = part.exec(sequence);
    if (!match?.[1]) return null;
    const key = match[1].replace(/ arrow$/u, "").replace(/^page /u, "page");
    if (!explicit && !["up", "down", "left", "right"].includes(key)) return null;
    const times = match[2] === "twice" ? 2 : spokenCount(match[3]);
    if (!times || actions.length + times > MAX_LOCAL_INPUTS) return null;
    for (let i = 0; i < times; i++)
      actions.push(
        key.startsWith("shift") ? { kind: "key", name: "tab", modifiers: ["shift"] } : { kind: "key", name: key },
      );
  }
  return actions.length ? actions : null;
}

const leadingFiller =
  /^(?:(?:okay|ok|hey|now|and|then|so|just|well|uh+|um+|hmm+|please|glide|quickly|go ahead and|let's|can you|could you|will you|would you|i want you to)[, ]+)+/u;
const trailingFiller = /(?:,? (?:please|now|for me|thanks|thank you|real quick|again))+$/u;

function spokenCount(word: string | undefined): number {
  return word ? spokenNumber(word) : 1;
}

function scrollStep(cue: string): LocalStep | null {
  const some = "a (?:little )?bit|a little|slightly|a lot|a page|more|further";
  const pattern = new RegExp(
    `^(?:keep )?scroll(?:ing)?(?: (${some}))?(?: (?:further )?(up|down|left|right))?(?: (?:by )?(${some}|[1-9]\\d?|[a-z]+)(?: (?:lines?|times))?)?$`,
    "u",
  );
  const match = pattern.exec(cue);
  if (!match || (match[1] && match[3])) return null;
  const direction = match[2] ?? "down";
  if (direction !== "up" && direction !== "down" && direction !== "left" && direction !== "right") return null;
  const steps = match[1] ?? match[3];
  if (steps && !match[2] && !steps.startsWith("a ") && steps !== "more" && steps !== "further" && steps !== "slightly")
    return null;
  if (!steps || steps === "more" || steps === "further") return { kind: "scroll", direction, amount: 3 };
  if (steps === "a lot" || steps === "a page") return { kind: "scroll", direction, amount: PAGE_LINES };
  if (steps.startsWith("a ") || steps === "slightly") return { kind: "scroll", direction, amount: 1 };
  const amount = spokenCount(steps);
  return amount ? { kind: "scroll", direction, amount } : null;
}

function shortcutStep(cue: string): LocalStep | null {
  const mac = process.platform === "darwin";
  const modifier = mac ? "cmd" : "ctrl";
  const key = (name: string, ...modifiers: NonNullable<Extract<AssistantAction, { kind: "key" }>["modifiers"]>) => ({
    kind: "key" as const,
    name,
    ...(modifiers.length ? { modifiers } : {}),
  });
  const input = (action: AssistantAction): LocalStep => ({ kind: "input", actions: [action] });
  const tab = /^(?:(?:go|switch|move) to )?(?:the )?(next|previous|prev|last) tab$/u.exec(cue)?.[1];
  if (tab === "next") return input(key("tab", "ctrl"));
  if (tab === "previous" || tab === "prev") return input(key("tab", "ctrl", "shift"));
  if (/^zoom in(?: a (?:little )?bit| a little| more)?$/u.test(cue)) return input(key("=", modifier));
  if (/^zoom out(?: a (?:little )?bit| a little| more)?$/u.test(cue)) return input(key("-", modifier));
  if (/^(?:reset (?:the )?zoom|zoom (?:to )?(?:100(?: ?%| percent)?|normal)|actual size)$/u.test(cue))
    return input(key("0", modifier));
  if (/^undo(?: (?:that|it|the last (?:edit|change|step)|last (?:edit|change|step)))?$/u.test(cue))
    return { kind: "edit", name: "undo", action: key("z", modifier) };
  if (/^redo(?: (?:that|it|the last (?:edit|change|step)|last (?:edit|change|step)))?$/u.test(cue))
    return {
      kind: "edit",
      name: "redo",
      action:
        process.platform === "win32" ? key("y", "ctrl") : mac ? key("z", "cmd", "shift") : key("z", "ctrl", "shift"),
    };
  if (/^select (?:all|everything)(?: (?:the )?text)?$/u.test(cue))
    return { kind: "edit", name: "select all", action: key("a", modifier) };
  if (/^copy(?: (?:the )?(?:selection|selected text))?$/u.test(cue)) return input(key("c", modifier));
  if (/^(?:press|hit) (?:the )?(?:escape|esc)(?: key)?$/u.test(cue)) return input(key("escape"));
  if (/^(?:press|hit) (?:the )?space(?: ?bar)?(?: key)?$/u.test(cue)) return input(key("space"));
  if (/^(?:reload|refresh)(?: (?:the|this) (?:page|tab|site|website))?$/u.test(cue))
    return { kind: "browser", action: key("r", modifier) };
  if (/^(?:open )?(?:a )?new tab$/u.test(cue)) return { kind: "browser", action: key("t", modifier) };
  const edge =
    /^(?:scroll|go|jump)(?: all the way)? to the (?:very )?(top|bottom|end)(?: of (?:the|this) page)?$/u.exec(cue)?.[1];
  if (edge) return { kind: "edge", key: edge === "top" ? "home" : "end" };
  if (/^(?:go )?back(?: (?:a|one) page)?$|^(?:go to )?(?:the )?previous page$/u.test(cue))
    return { kind: "history", name: "back", action: mac ? key("[", "cmd") : key("left", "alt") };
  if (/^go forward(?: (?:a|one) page)?$/u.test(cue))
    return { kind: "history", name: "forward", action: mac ? key("]", "cmd") : key("right", "alt") };
  return null;
}

function appStep(cue: string): LocalStep | null {
  const [, verb, name] =
    /^(open|launch|start|switch to|focus(?: on)?|go to|bring up)(?: up)? (?:the |my )?([\p{L}\p{N}][\p{L}\p{N} .+&'-]{0,60}?)(?: app(?:lication)?)?$/u.exec(
      cue,
    ) ?? [];
  return name ? { kind: "app", name, launch: /^(?:open|launch|start|bring up)$/u.test(verb ?? "") } : null;
}

function repeatedSteps(step: LocalStep, times: number): LocalStep[] | null {
  if (times === 1) return [step];
  if (!times || times > MAX_LOCAL_INPUTS || !repeatable(step)) return null;
  return Array.from({ length: times }, () => step);
}

function localSteps(cue: string, answering: boolean): LocalStep[] | null {
  const keys = navigationKeys(cue, answering);
  if (keys) return [{ kind: "input", actions: keys }];
  const scroll = scrollStep(cue);
  if (scroll) return [scroll];
  const [, base, twice, number] =
    /^(.+?)(?: (once|twice)| ([1-9]\d?|[a-z]+) (?:times|tabs|pages|steps))?$/u.exec(cue) ?? [];
  if (!base) return null;
  const step = shortcutStep(base);
  if (!step) return answering ? null : [appStep(cue)].flatMap((app) => app ?? []);
  if (answering && step.kind !== "input" && step.kind !== "edit") return null;
  return repeatedSteps(step, twice === "twice" ? 2 : spokenCount(number));
}

function repeatable(step: LocalStep): boolean {
  return step.kind !== "app" && step.kind !== "edge";
}

function spokenCue(text: string): string {
  return text
    .trim()
    .toLowerCase()
    .replace(/’/gu, "'")
    .replace(/\s+/gu, " ")
    .replace(leadingFiller, "")
    .replace(/[.!?,;]+$/u, "");
}

export function localCommand(text: string, { answering, previous }: LocalMemory): LocalStep[] | null {
  const cue = spokenCue(text);
  if (
    !answering &&
    previous?.every(repeatable) &&
    /^(?:(?:do (?:it|that) )?again|repeat(?: (?:it|that))?|(?:a (?:little )?bit |a little |some )?more|one more(?: time)?|once more|keep going)(?: please)?$/u.test(
      cue,
    )
  )
    return previous;
  const whole = localSteps(cue.replace(trailingFiller, ""), answering);
  if (whole?.length) return whole;
  const parts = cue
    .split(/[.!;,]? (?:and then|then|and) |[.!;,] /u)
    .map((part) => part.replace(leadingFiller, "").replace(trailingFiller, "").trim());
  if (parts.length < 2) return null;
  const steps: LocalStep[] = [];
  for (const part of parts) {
    const next = localSteps(part, answering);
    if (!next?.length) return null;
    if (steps.some((step) => step.kind === "app") && next.some((step) => step.kind !== "app")) return null;
    steps.push(...next);
  }
  const inputs = steps.reduce((count, step) => count + (step.kind === "input" ? step.actions.length : 1), 0);
  return inputs <= MAX_LOCAL_INPUTS ? steps : null;
}

const MAX_MENU_WORDS = 8;
const spokenQuestion =
  /^(?:what|whats|who|whos|whose|which|where|wheres|when|why|how|is|are|was|were|do|does|did|should)\b/u;
const modelCommand =
  /^(?:close|cut|paste|delete|remove|quit|clear|reset|revert|erase|empty|discard|force|restart|shut down|log out|sign out)\b/u;

const directCommand =
  /^(?:view|show|hide|zoom|actual|enter|exit|new|open|find|undo|redo|select|copy|minimi[sz]e|fill|cent(?:er|re)|tile|arrange|sort|group|ungroup|next|previous|back|forward|reload|refresh|go|toggle|increase|decrease|make|bigger|smaller|page|print|bookmark|add bookmark|duplicate|rotate|play|pause|mute|unmute|customi[sz]e|about|settings|preferences|help|developer|inspect|bold|italic|underline|align|merge all windows|as|by|full|outline|ruler|sidebar|toolbar|status bar|grid|list|icons|columns|gallery|day|week|month|year|today|light|dark|spelling|speech|start speaking|stop speaking|bring|keep on top)\b/u;

export function menuName(text: string): string {
  return (
    text
      .normalize("NFC")
      .toLowerCase()
      .replace(/['’]/gu, "")
      .replaceAll("&", " and ")
      .match(/[\p{L}\p{M}\p{N}]+/gu)
      ?.filter((word) => word !== "the" && word !== "a" && word !== "an")
      .join(" ") ?? ""
  );
}

export function menuCommand(text: string): ((path: readonly string[]) => boolean) | null {
  if (text.trim().endsWith("?")) return null;
  const said = menuName(spokenCue(text).replace(trailingFiller, ""));
  if (said.length < 2 || said.split(" ").length > MAX_MENU_WORDS || spokenQuestion.test(said)) return null;
  const names = new Set([said, said.replace(/^(?:choose|select|pick|use|run) /u, "")]);
  return ([menu = "", item = ""]) => {
    const name = menuName(item);
    if (!name || modelCommand.test(name)) return false;
    if (!directCommand.test(name) && !/(?:…|\.\.\.)$/u.test(item.trim())) return false;
    return names.has(name) || names.has(`${menuName(menu)} ${name}`);
  };
}

export function scrollAction(
  { direction, amount }: Scroll,
  surface: AnnotationSurface,
  bounds: Rectangle,
): AssistantAction | null {
  const { display } = surface;
  const left = Math.max(bounds.x, display.x);
  const top = Math.max(bounds.y, display.y);
  const right = Math.min(bounds.x + bounds.width, display.x + display.width);
  const bottom = Math.min(bounds.y + bounds.height, display.y + display.height);
  const visible = { x: left, y: top, width: right - left, height: bottom - top };
  const point = (at: Point) => {
    if (!holdsPoint(visible, at)) return null;
    const spot = desktopToGrid(display, at);
    return visiblePoint(surface, spot) ? spot : null;
  };
  const spot = point(surface.cursor()) ?? point(rectangleCenter(visible));
  return spot ? { kind: "scroll", direction, amount, ...spot } : null;
}
