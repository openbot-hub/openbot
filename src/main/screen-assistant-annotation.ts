import type { ScreenInkMark } from "@openbot/contracts/ipc";
import type { Point, Rectangle } from "electron";
import { buttonLabel } from "./screen-assistant-buttons";
import { overlayColors } from "./screen-assistant-plan";
import { desktopToGrid, gridToDesktop, holdsPoint } from "./screen-geometry";

export interface AnnotationSurface {
  display: Rectangle;
  panel: () => Rectangle | null;
  cursor: () => Point;
}

type Shape = "point" | "ring" | "arrow" | "pointer" | "answer";

export interface ScreenAnnotation {
  kind: Shape;
  target: Point | "last" | "pointer" | "outside" | "locate";
  color?: string;
  pointer: boolean;
  label?: string;
  question?: string;
}

export function visiblePoint({ display, panel }: AnnotationSurface, point: Point) {
  const spot = gridToDesktop(display, point);
  const mask = panel();
  return holdsPoint(display, spot) && !(mask && holdsPoint(mask, spot));
}

export function pointerSpot(surface: AnnotationSurface): Point | null {
  const spot = desktopToGrid(surface.display, surface.cursor());
  return visiblePoint(surface, spot) ? spot : null;
}

export function targetFor(text: string, surface: AnnotationSurface): ScreenAnnotation["target"] {
  const { display } = surface;
  const name = text.replace(/^(?:at|around|on|in|to|over|by|pointing (?:at|to)) /u, "").replace(/^the /u, "");
  if (
    /^(?:(?:right |over )?here|this (?:point|spot|location))$|^(?:my |the )?(?:mouse(?: (?:pointer|cursor|position))?|cursor|pointer)$|^where (?:i(?:'m| am) pointing|(?:my |the )?(?:mouse|cursor|pointer) is)$/u.test(
      name,
    )
  ) {
    const point = surface.cursor();
    return { x: (1000 * (point.x - display.x)) / display.width, y: (1000 * (point.y - display.y)) / display.height };
  }
  if (/^(?:it|that|there|right there|that (?:point|spot|location)|last (?:point|mark))$/u.test(name)) return "last";
  if (/^(?:your (?:cursor|pointer)|where you pointed)$/u.test(name)) return "pointer";
  if (/^(?:(?:middle|cent(?:er|re))(?: of (?:the )?screen)?|(?:my |the )?(?:screen|display|overlay))?$/u.test(name))
    return { x: 500, y: 500 };
  const corner = /^(top|bottom)[ -](left|right)(?: corner)?(?: of (?:the )?screen)?$/u.exec(name);
  if (corner) return { x: corner[2] === "left" ? 65 : 935, y: corner[1] === "top" ? 90 : 910 };
  const pair =
    /^(?:(?:point|coordinates?) )?\(?\s*(-?\d+(?:\.\d+)?)\s*(%)?(?:\s*,\s*|\s+)(-?\d+(?:\.\d+)?)\s*(%)?\s*\)?$/u.exec(
      name,
    );
  if (pair) {
    if (pair[2] !== pair[4]) return "outside";
    return {
      x: (Number(pair[1]) * 1000) / (pair[2] ? 100 : display.width),
      y: (Number(pair[3]) * 1000) / (pair[4] ? 100 : display.height),
    };
  }
  return "locate";
}

function annotationCue(text: string) {
  return text
    .toLowerCase()
    .trim()
    .replace(/\s+/gu, " ")
    .replace(
      /^(?:(?:please|hey|okay|ok|actually|instead|correction|scratch that|no|wait|stop|can you|could you|would you)[,.!]? )+/u,
      "",
    )
    .replace(/[.!?]+$/u, "")
    .replace(/[,!.]? (?:please|without clicking(?: it)?|(?:don['’]t|do not) click(?: it)?)$/u, "");
}

export function drawingOnly(text: string) {
  const cue = annotationCue(text).replace(/^on (?:the |my )?(?:screen|overlay),? /u, "");
  return (
    (/\b(?:on (?:the |my )?(?:overlay|screen)|without clicking|don['’]t click|do not click)\b/iu.test(text) &&
      /^(?:draw|put|place|mark|highlight|add|show|point|circle|sketch|annotate)\b/u.test(cue)) ||
    /^(?:circle|point (?:at|to|out)|draw (?:arrows|dots|circles|rings) (?:around|pointing|at|over)|show me where)\b/u.test(
      cue,
    )
  );
}

export function buttonOutline(text: string) {
  const cue = annotationCue(text).replace(/ on (?:the |my )?(?:screen|overlay)$/u, "");
  const match =
    /^(?:draw|put|place|add|show) (?:me )?(?:(?:a|an|the) )?(?:(\w+) )?(ellipse|oval|rectangle|box) around (.+? button)$/u.exec(
      cue,
    );
  if (!match?.[3]) return null;
  const color = match[1] && overlayColors.get(match[1]);
  if (match[1] && !color) return null;
  const kind: "ellipse" | "box" = match[2] === "ellipse" || match[2] === "oval" ? "ellipse" : "box";
  return { label: buttonLabel(match[3]), kind, ...(color ? { color } : {}) };
}

export function outlineMark(
  surface: AnnotationSurface,
  bounds: Rectangle,
  outline: Pick<NonNullable<ReturnType<typeof buttonOutline>>, "kind" | "color">,
  id: string,
): ScreenInkMark | null {
  const { display } = surface;
  const { x, y, width, height } = bounds;
  const padding = outline.kind === "ellipse" ? 0.18 : 0;
  const dx = Math.min(5 + width * padding, x - display.x, display.x + display.width - x - width);
  const dy = Math.min(5 + height * padding, y - display.y, display.y + display.height - y - height);
  if (dx < 0 || dy < 0) return null;
  const left = x - dx;
  const top = y - dy;
  const right = x + width + dx;
  const bottom = y + height + dy;
  const panel = surface.panel();
  if (panel && left < panel.x + panel.width && top < panel.y + panel.height && right > panel.x && bottom > panel.y)
    return null;
  return {
    id,
    kind: outline.kind,
    x: (1000 * (left - display.x)) / display.width,
    y: (1000 * (top - display.y)) / display.height,
    x2: (1000 * (right - display.x)) / display.width,
    y2: (1000 * (bottom - display.y)) / display.height,
    ...(outline.color ? { color: outline.color } : {}),
  };
}

export function outlineSelection(surface: AnnotationSurface, mark: ScreenInkMark, regions: readonly Rectangle[]) {
  if (mark.kind !== "ring" || mark.size) return mark;
  const { display } = surface;
  const point = { x: (mark.x * display.width) / 1000, y: (mark.y * display.height) / 1000 };
  const matches = regions.filter((area) => holdsPoint(area, point));
  const rect = matches[0];
  if (!rect || matches.length !== 1 || rect.width > 240 || rect.height > 100 || Math.max(rect.width, rect.height) < 42)
    return mark;
  const bounds = { ...rect, x: rect.x + display.x, y: rect.y + display.y };
  return (
    outlineMark(surface, bounds, { kind: "ellipse", ...(mark.color ? { color: mark.color } : {}) }, mark.id) ?? mark
  );
}

function pointTarget(cue: string) {
  if (/^(?:where (?:do i|should i|can i|to) click|show me where to click|point out where to click)\b/u.test(cue))
    return cue;
  return (
    /^(?:point (?:at|to|out|on)|show me (?:with|using) your (?:pointer|cursor)) (.+)$/u.exec(cue)?.[1] ??
    /^(?:follow|track) (.+) with (?:your|the) (?:pointer|cursor)$/u.exec(cue)?.[1] ??
    /^point (here|there|right here|right there)$/u.exec(cue)?.[1] ??
    /^show me where (.+) is$/u.exec(cue)?.[1] ??
    /^where is (.+) on (?:my |the )?screen$/u.exec(cue)?.[1]
  );
}

function pointedQuestion(cue: string) {
  const object = /^(?:what(?:'s|’s| is)|explain|describe|tell me about|read) (.+)$/u.exec(cue)?.[1];
  if (object)
    return /^(?:this(?: (?:number|value|button|icon|control|error|word|item))?(?: right here| here)?|(?:what(?:'s|’s| is) )?(?:under|at) (?:my |the )?(?:cursor|pointer|mouse))$/u.test(
      object,
    );
  return /^what does this(?: (?:button|icon|control|value|error|word))? (?:do|mean|say)$|^what am i pointing (?:at|to)$/u.test(
    cue,
  );
}

export function screenAnnotation(
  text: string,
  surface: AnnotationSurface,
  { control, sharing }: { control: boolean; sharing: boolean },
): ScreenAnnotation | null {
  const focused =
    /^(?:(?:please|actually|instead|can you|could you|would you)[, ]+)*(circle|highlight|mark|point (?:at|to)) (?:right here|here|this(?: point| spot)?|(?:at |around )?my (?:cursor|pointer)),? (?:and|then) ((?:explain|describe|compare|tell me|summari[sz]e) .+)$/iu.exec(
      text.trim(),
    );
  if (focused?.[1] && focused[2]) {
    const target = sharing ? targetFor("here", surface) : "locate";
    const action = focused[1].toLowerCase();
    return {
      kind: action === "mark" ? "point" : action.startsWith("point") ? "pointer" : "ring",
      target: typeof target === "object" && !visiblePoint(surface, target) ? "outside" : target,
      pointer: false,
      question: focused[2],
    };
  }
  const cue = annotationCue(text);
  if (sharing && pointedQuestion(cue)) {
    const target = targetFor("here", surface);
    return {
      kind: "answer",
      target: typeof target === "object" && !visiblePoint(surface, target) ? "outside" : target,
      question: text,
      pointer: false,
    };
  }
  const point = pointTarget(cue);
  const mark =
    /^(?:draw|put|place|add|drop|show) (?:me )?(?:(?:a|an|the) )?(?:(\w+) )?(point|dot|circle|ring|arrow)(?: (.+))?$/u.exec(
      cue,
    );
  const direct = /^(circle|mark|highlight) (.+)$/u.exec(cue);
  const here = /^draw (?:on |at )?(here|there|(?:this|that) (?:point|spot)|my cursor)$/u.exec(cue);
  if (!point && !mark && !direct && !here) return null;
  if (mark?.[1] && !overlayColors.has(mark[1])) return null;
  if (
    mark?.[3] &&
    !/^(?:pointing |at |around |on |to |over |by |here|there|right here|right there|in (?:the )?(?:middle|cent(?:er|re)|top|bottom))/u.test(
      mark[3],
    )
  )
    return null;
  if (direct?.[1] === "mark" && /\b(?:as|done|complete|read|unread|spam|important)\b/u.test(cue)) return null;
  let target = point ?? mark?.[3] ?? direct?.[2] ?? here?.[1] ?? "center";
  const addCircle = /(?:,? and|,? then) (?:circle it|draw a circle around it)$/u;
  const addPointer = /(?:,? and|,? then) point (?:at|to) it$/u;
  const ring =
    addCircle.test(target) ||
    direct?.[1] === "circle" ||
    direct?.[1] === "highlight" ||
    mark?.[2] === "circle" ||
    mark?.[2] === "ring";
  const kind = ring ? "ring" : point ? "pointer" : mark?.[2] === "arrow" ? "arrow" : "point";
  const pointer = Boolean(point) || addPointer.test(target);
  target = target.replace(addCircle, "").replace(addPointer, "");
  const shade = / in (\w+)$/u.exec(target)?.[1];
  const color = overlayColors.get(mark?.[1] ?? shade ?? "");
  if (shade && overlayColors.has(shade)) target = target.slice(0, -shade.length - 4);
  target = target.replace(/ on (?:my |the )?(?:screen|overlay)$/u, "");
  const location = targetFor(target, surface);
  if (/\b(?:all|both|every|each|and)\b/u.test(target) && (location === "locate" || drawingOnly(text))) return null;
  if (control && mark && !drawingOnly(text) && (!mark[3] || (location === "locate" && /^(?:on|in) /u.test(target))))
    return null;
  return {
    kind,
    target: typeof location === "object" && !visiblePoint(surface, location) ? "outside" : location,
    ...(location === "locate"
      ? { label: buttonLabel(target.replace(/^(?:at|around|on|to|over|by|pointing (?:at|to)) /u, "")) }
      : {}),
    pointer,
    ...(color ? { color } : {}),
  };
}

export function previousPoint(marks: readonly ScreenInkMark[], target: "last" | "pointer"): Point | undefined {
  const mark = target === "pointer" ? marks.find((item) => item.kind === "pointer") : marks.at(-1);
  if (!mark) return;
  if (mark.kind === "arrow" && mark.x2 !== undefined && mark.y2 !== undefined) return { x: mark.x2, y: mark.y2 };
  if (
    (mark.kind === "box" || mark.kind === "ellipse" || mark.kind === "clock") &&
    mark.x2 !== undefined &&
    mark.y2 !== undefined
  )
    return { x: (mark.x + mark.x2) / 2, y: (mark.y + mark.y2) / 2 };
  return { x: mark.x, y: mark.y };
}

export function pointMarks(
  annotation: ScreenAnnotation,
  target: Point,
  display: Rectangle,
  id: string,
): ScreenInkMark[] {
  const { x, y } = target;
  const { kind, color } = annotation;
  const pointer: ScreenInkMark = { id: "pointer", kind: "pointer", x, y };
  if (kind === "answer") return [];
  if (kind === "pointer") return [pointer];
  const mark: ScreenInkMark = { id, kind, x, y, ...(color ? { color } : {}) };
  if (kind === "arrow") {
    const dx = (x > 500 ? -1 : 1) * Math.min(300, (88 / display.width) * 1000);
    const dy = (y > 500 ? -1 : 1) * Math.min(250, (52 / display.height) * 1000);
    mark.x = x + dx;
    mark.y = y + dy;
    mark.points = [[x + dx * 0.62, y + dy * 0.09]];
    mark.x2 = x;
    mark.y2 = y;
    mark.stroke = 3;
  }
  return annotation.pointer ? [mark, pointer] : [mark];
}
