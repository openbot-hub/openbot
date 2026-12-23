import { isScreenInkMark, SCREEN_INK_LIMIT, type ScreenInkMark, screenInkColor } from "@openbot/contracts/ipc";
import { MASKED_VALUE } from "@openbot/contracts/masked-text";
import { redactText } from "@openbot/logging";
import type { Point, Rectangle } from "electron";
import type { AnnotationSurface } from "./screen-assistant-annotation";
import { type AssistantPlan, overlayColors } from "./screen-assistant-plan";
import { gridToDesktop } from "./screen-geometry";

type Shape = Omit<ScreenInkMark, "id">;

const labelFill = "#1B1B1BF5";
const counts = ["two", "three", "four", "five", "six"];

function safeText(value: string) {
  return !/[\p{Cc}\p{Cf}\\]|\[redacted/iu.test(value) && !value.includes(MASKED_VALUE) && redactText(value) === value;
}

function overlayCommand(text: string) {
  if (text.length > 600 || !/\b(?:screen|overlay)\b/iu.test(text)) return null;
  const cue = text
    .trim()
    .replace(/^(?:please,? |can you |could you |would you )+/iu, "")
    .replace(/[.!?]$/u, "")
    .replace(/,? please$/iu, "");
  const command = cue
    .replace(/^on (?:the |my )?(?:overlay|screen),? +/iu, "")
    .replace(/ (?:on (?:the |my )?(?:overlay|screen)|of (?:the |my )?screen)$/iu, "");
  return command !== cue && safeText(text) ? command : null;
}

function colorOf(name: string) {
  return overlayColors.get(name.toLowerCase()) ?? (screenInkColor(name) ? name : undefined);
}

function labelOf(raw: string) {
  const value = raw.trim();
  const quoted = /^"([^"]+)"$/u.exec(value)?.[1] ?? /^“([^“”]+)”$/u.exec(value)?.[1];
  if (quoted) return quoted.trim() && quoted.length <= 60 && !/[;<>]/u.test(quoted) ? quoted : null;
  if (!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}'’_& -]{0,35}$/u.test(value)) return null;
  if (
    /\b(?:then|and|or|if|unless|after|when|before|while|until|in|on|at|using|with|for|to|from|click|type|press|open|drag|send|run|delete|copy|paste)\b/iu.test(
      value,
    )
  )
    return null;
  return value;
}

export function overlayPosition(raw: string, display: Rectangle, inset = { x: 200, y: 220 }): Point | null {
  const name = raw
    .toLowerCase()
    .replace(/^the /u, "")
    .replace(/ (?:corner|side)$/u, "");
  const pair = /^(\d+(?:\.\d+)?)(%|px)? *, *(\d+(?:\.\d+)?)(%|px)?$/u.exec(
    name.startsWith("(") && name.endsWith(")") ? name.slice(1, -1).trim() : name,
  );
  if (pair) {
    if (pair[2] !== pair[4]) return null;
    return {
      x: (Number(pair[1]) * 1000) / (pair[2] === "%" ? 100 : display.width),
      y: (Number(pair[3]) * 1000) / (pair[4] === "%" ? 100 : display.height),
    };
  }
  const grid = /^(?:(top|upper|bottom|lower|middle)[ -])?(left|right|center|centre|middle|top|bottom)$/u.exec(name);
  if (!grid || (grid[1] && (grid[2] === "top" || grid[2] === "bottom"))) return null;
  const vertical = grid[1] ?? grid[2];
  return {
    x: grid[2] === "left" ? inset.x : grid[2] === "right" ? 1000 - inset.x : 500,
    y:
      vertical === "top" || vertical === "upper"
        ? inset.y
        : vertical === "bottom" || vertical === "lower"
          ? 1000 - inset.y
          : 500,
  };
}

function centered({ x, y }: Point, width: number, height: number) {
  return { x: x - width / 2, y: y - height / 2, x2: x + width / 2, y2: y + height / 2 };
}

export function shapeKind(word: string) {
  if (word === "box" || word === "rectangle" || word === "square") return "box";
  if (word === "ellipse" || word === "oval" || word === "circle") return "ellipse";
  if (word === "arrow" || word === "line" || word === "clock" || word === "path" || word === "check" || word === "ring")
    return word;
  if (word === "dot") return "point";
  return "label";
}

function shape(body: string, display: Rectangle): Shape | null {
  const match =
    /^(?:(small|large|big) )?(?:(\w+|#[\da-f]{6}) )?(box|rectangle|square|ellipse|oval|circle|arrow|line|text|label) (.+)$/iu.exec(
      body,
    );
  if (!match?.[3] || !match[4]) return null;
  const word = match[3].toLowerCase();
  const kind = shapeKind(word);
  const color = match[2] && colorOf(match[2]);
  if (match[2] && !color) return null;
  const style = color ? { color } : {};
  const segment = /^from (.+?) to (.+)$/iu.exec(match[4]);
  if (segment?.[1] && segment[2]) {
    if (match[1] || kind === "label" || word === "circle" || word === "square") return null;
    const a = overlayPosition(segment[1], display);
    const b = overlayPosition(segment[2], display);
    if (!a || !b || (a.x === b.x && a.y === b.y)) return null;
    if (kind === "line" || kind === "arrow") return { kind, ...a, x2: b.x, y2: b.y, ...style };
    if (a.x === b.x || a.y === b.y) return null;
    return {
      kind,
      x: Math.min(a.x, b.x),
      y: Math.min(a.y, b.y),
      x2: Math.max(a.x, b.x),
      y2: Math.max(a.y, b.y),
      ...style,
    };
  }
  if (kind === "line" || kind === "arrow") return null;
  const tail = match[4]
    .replace(/^cent(?:ered|red) at /iu, "at ")
    .replace(/^(?:at|in|on) (.+?) (labelled|labeled|with text) (.+)$/iu, "$2 $3 at $1");
  const place = /^(?:(.+) )?(?:at|in|on) (.+)$/iu.exec(tail);
  if (!place?.[2]) return null;
  const center = overlayPosition(place[2], display);
  if (!center) return null;
  const caption =
    kind === "label" ? place[1] : /^(?:labelled|labeled|with (?:the )?text) (.+)$/iu.exec(place[1] ?? "")?.[1];
  const text = caption && labelOf(caption);
  if ((place[1] || kind === "label") && !text) return null;
  const scale = !match[1] ? 1 : match[1].toLowerCase() === "small" ? 0.7 : 1.4;
  if (kind === "label") {
    if (!text) return null;
    const size = Math.round(19 * scale);
    const width = Math.min(0.5 * display.width, size * (text.length + 1));
    const lines = Math.ceil((text.length * size) / Math.max(1, width - size));
    return {
      kind,
      ...center,
      x2: center.x + (1000 * width) / display.width,
      y2: center.y + (1000 * size * (1 + lines * 1.31)) / display.height,
      fill: labelFill,
      text,
      size,
      ...style,
    };
  }
  const height = scale * Math.min(100, display.height * 0.12, display.width * 0.18);
  const width = word === "square" || word === "circle" ? height : height * 2;
  const bounds = centered(center, (1000 * width) / display.width, (1000 * height) / display.height);
  return { kind, ...bounds, ...style, ...(text ? { text, fill: labelFill } : {}) };
}

function layout(body: string, display: Rectangle): Shape[] | null {
  const flow = /^(?:flow|flowchart|flow diagram) *: *(.+)$/iu.exec(body);
  const row =
    /^(?:(two|three|four|five|six|[2-6]) )?(?:(\w+) )?(boxes|rectangles|ellipses|ovals) in a row(?: (?:labeled|labelled|with labels) (.+))?$/iu.exec(
      body
        .replace(/^row of (.+?)( (?:labeled|labelled|with labels) .+)?$/iu, "$1 in a row$2")
        .replace(/^(.+?) ((?:labelled|labeled|with labels) .+) in a row$/iu, "$1 in a row $2"),
    );
  if (!flow && !row) return null;
  const labels = flow?.[1]?.split(/ *[-=]> *| *→ */u) ?? row?.[4]?.split(/, *(?:and +)?| +and +/iu);
  const count = row?.[1] ? Number(row[1]) || counts.indexOf(row[1].toLowerCase()) + 2 : (labels?.length ?? 0);
  if (count < 2 || count > 6 || (labels && labels.length !== count)) return null;
  const color = row?.[2] && colorOf(row[2]);
  if (row?.[2] && !color) return null;
  const kind = /^(?:ellipses|ovals)$/iu.test(row?.[3] ?? "") ? "ellipse" : "box";
  const spacing = Math.min((display.width * 0.86) / count, 290);
  const boxWidth = (flow ? 0.68 : 0.83) * spacing;
  const boxHeight = Math.min(display.height * 0.14, 90);
  if (boxWidth < 75 || boxHeight < 40) return null;
  const step = (1000 * spacing) / display.width;
  const width = (1000 * boxWidth) / display.width;
  const height = (1000 * boxHeight) / display.height;
  const items: Shape[] = [];
  for (let index = 0; index < count; index++) {
    const text = labelOf(labels?.[index] ?? "");
    if (labels && !text) return null;
    const x = 500 + (index - (count - 1) / 2) * step;
    const bounds = centered({ x, y: 500 }, width, height);
    if (flow && index) items.push({ kind: "arrow", x: x - step + width / 2, y: 500, x2: bounds.x, y2: 500 });
    items.push({ kind, ...bounds, ...(color ? { color } : {}), ...(text ? { text, fill: labelFill } : {}) });
  }
  return items;
}

function edit(command: string, display: Rectangle, marks: readonly ScreenInkMark[]): ScreenInkMark | null {
  const match =
    /^(move|make|relabel|rename) (?:the )?(last )?(box|rectangle|ellipse|oval|arrow|line|label) (.+)$/iu.exec(command);
  if (!match?.[1] || !match[3] || !match[4]) return null;
  const kind = shapeKind(match[3].toLowerCase());
  const targets = marks.filter((mark) => mark.kind === kind);
  const target = targets.at(-1);
  if (
    !target ||
    (!match[2] && targets.length !== 1) ||
    target.points ||
    target.x2 === undefined ||
    target.y2 === undefined
  )
    return null;
  if (!safeText(target.id) || (target.text && !safeText(target.text))) return null;
  const action = match[1].toLowerCase();
  const change = match[4];
  if (action === "make") {
    const color = colorOf(change);
    return color ? { ...target, color } : null;
  }
  if (action === "rename" || action === "relabel") {
    const text = labelOf(change.replace(/^(?:to|as) /iu, ""));
    return text && (kind === "box" || kind === "ellipse") ? { ...target, text, fill: target.fill ?? labelFill } : null;
  }
  const move = /^(\d+) *(?:px|pixels?) (?:to the )?(left|right|up|down)$/iu.exec(
    change.replace(/^(up|down|left|right) (?:by )?(.+)$/iu, "$2 $1"),
  );
  if (!move?.[2] || !Number(move[1])) return null;
  const direction = move[2].toLowerCase();
  const distance = Number(move[1]) * 1000;
  const dx = (direction === "left" ? -distance : direction === "right" ? distance : 0) / display.width;
  const dy = (direction === "up" ? -distance : direction === "down" ? distance : 0) / display.height;
  return { ...target, x: target.x + dx, x2: target.x2 + dx, y: target.y + dy, y2: target.y2 + dy };
}

function visible(mark: ScreenInkMark, display: Rectangle, panel: Rectangle | null) {
  if (!isScreenInkMark(mark) || mark.x2 === undefined || mark.y2 === undefined) return false;
  if (!panel) return true;
  const start = gridToDesktop(display, { x: Math.min(mark.x, mark.x2), y: Math.min(mark.y, mark.y2) });
  const end = gridToDesktop(display, { x: Math.max(mark.x, mark.x2), y: Math.max(mark.y, mark.y2) });
  return end.x < panel.x || start.x > panel.x + panel.width || end.y < panel.y || start.y > panel.y + panel.height;
}

export function localShapes(
  text: string,
  surface: AnnotationSurface,
  marks: readonly ScreenInkMark[],
): AssistantPlan | null {
  const command = overlayCommand(text);
  const { display } = surface;
  if (
    !command ||
    ![display.x, display.y, display.width, display.height].every(Number.isFinite) ||
    display.width <= 0 ||
    display.height <= 0
  )
    return null;
  const body = /^(?:draw|sketch|add|put|place|show) (?:me )?(?:(?:a|an|the) )?(.+)$/iu.exec(command)?.[1];
  let next: ScreenInkMark[];
  if (body) {
    const single = shape(body, display);
    const items = single ? [single] : layout(body, display);
    if (!items || marks.length + items.length > SCREEN_INK_LIMIT) return null;
    const used = new Set(marks.map((mark) => mark.id));
    let id = 0;
    next = items.map((item) => {
      while (used.has(`shape-${id}`)) id++;
      return { ...item, id: `shape-${id++}` };
    });
  } else {
    const updated = edit(command, display, marks);
    if (!updated) return null;
    next = [updated];
  }
  const panel = surface.panel();
  return next.every((mark) => visible(mark, display, panel)) ? { mode: "done", marks: next } : null;
}
