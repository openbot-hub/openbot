import {
  isScreenReplyPosition,
  SCREEN_REPLY_REGION_LIMIT,
  type ScreenAskImage,
  type ScreenAssistantView,
  type ScreenInkMark,
  type ScreenReplyPosition,
  type ScreenReplySide,
} from "@openbot/contracts/ipc";
import type { Point, Rectangle } from "electron";
import { type AnnotationSurface, targetFor, visiblePoint } from "./screen-assistant-annotation";
import { type AssistantPlan, overlayColors } from "./screen-assistant-plan";
import { overlayPosition, shapeKind } from "./screen-assistant-shapes";

type Location =
  | ScreenReplyPosition
  | { kind: "label"; text: string }
  | { kind: "shape"; shape: ScreenInkMark["kind"] | "circle"; color?: string }
  | "auto"
  | "last"
  | "pointer"
  | "outside";

export interface ReplyRequest {
  kind: "move" | "show" | "answer";
  location: Location;
  side?: ScreenReplySide;
  text?: string;
}

function relativeSide(raw: string): ScreenReplySide | undefined {
  if (/^(?:above|over) /u.test(raw)) return "above";
  if (/^(?:below|under) /u.test(raw)) return "below";
  if (/^(?:to the )?left of /u.test(raw)) return "left";
  if (/^(?:to the )?right of /u.test(raw)) return "right";
  return undefined;
}

function location(raw: string, surface: AnnotationSurface, side?: ScreenReplySide): Location | null {
  const name = raw
    .replace(
      /^(?:(?:to the )?(?:left|right) of |above |below |under |over |by |beside |near |next to |to |in |on |at )/u,
      "",
    )
    .replace(/^the /u, "")
    .replace(/ (?:of |on )?(?:the |my )?(?:display|screen|overlay)$/u, "");
  if (/^(?:last |that |this )?(?:mark|drawing|shape)$/u.test(name)) return "last";
  const drawing =
    /^(?:last )?(?:(\w+) )?(box|rectangle|square|oval|ellipse|circle|ring|arrow|line|path|label|clock|check|dot)$/u.exec(
      name,
    );
  if (drawing?.[2]) {
    const color = drawing[1] && overlayColors.get(drawing[1]);
    if (drawing[1] && !color) return null;
    const word = drawing[2];
    const shape = word === "circle" ? word : shapeKind(word);
    return { kind: "shape", shape, ...(color ? { color } : {}) };
  }
  const labeled = /^(?:box|shape|step) (?:labelled|labeled|named) (.+)$/u.exec(name)?.[1];
  const label = /^["“]([^"”]+)["”]$/u.exec(labeled ?? name)?.[1] ?? labeled;
  if (label) return { kind: "label", text: label };
  const point = overlayPosition(name, surface.display, { x: 0, y: 0 });
  if (point) {
    const position = { kind: side || /^(?:by |beside |near |next to )/u.test(raw) ? "near" : "at", ...point };
    return isScreenReplyPosition(position) ? position : "outside";
  }
  const target = targetFor(name, surface);
  if (target === "locate") return null;
  if (typeof target === "string") return target;
  return visiblePoint(surface, target) ? { kind: "near", ...target } : "outside";
}

export function readReplyRequest(text: string, surface: AnnotationSurface): ReplyRequest | null {
  const cue = text
    .trim()
    .replace(/^(?:(?:please|actually|instead|can you|could you|would you)[, ]+)+/iu, "")
    .replace(/[.!?]+$/u, "")
    .replace(/,? please$/iu, "");
  if (/^(?:put|place|show) (?:the )?text .+ on (?:the |my )?(?:screen|overlay)$/iu.test(cue)) return null;
  const show = /^(?:show|display|put|place) (?:the )?(?:text|reply|answer|response) ["“]([^"”]+)["”] (.+)$/iu.exec(cue);
  const exact = !show && /^(?:show|display) (?:the )?(?:text|reply|answer|response) ["“]([^"”]+)["”]$/iu.exec(cue)?.[1];
  if (exact && exact.length <= 2000) return { kind: "show", location: "auto", text: exact };
  const move =
    /^(?:move|put|place|show|display|position) (?:(?:the |your |that |this )?(?:reply|answer|response)|the (?:reply bubble|text)) (.+)$/iu.exec(
      cue,
    );
  const answer =
    /[,.?!;]\s*(?:please )?(?:answer|reply|respond|(?:put|show|place) (?:the |your )?(?:reply|answer|response)) (.+)$/iu.exec(
      cue,
    ) ?? /^(?:answer|reply|respond) ([^:]+):\s*(.+)$/iu.exec(cue);
  const raw = (show?.[2] ?? move?.[1] ?? answer?.[1])?.toLowerCase();
  if (!raw || (show?.[1] && show[1].length > 2000)) return null;
  const side = relativeSide(raw);
  const spot = location(raw, surface, side);
  if (!spot) return null;
  return {
    kind: show ? "show" : move ? "move" : "answer",
    location: spot,
    ...(side ? { side } : {}),
    ...(show?.[1] ? { text: show[1] } : answer ? { text: answer[2] ?? cue.slice(0, answer.index + 1) } : {}),
  };
}

export function replyLocation(request: ReplyRequest, marks: readonly ScreenInkMark[]): ScreenReplyPosition | null {
  const target = request.location;
  const style = request.side ? { side: request.side } : {};
  if (typeof target === "object") {
    if (target.kind === "shape") {
      const match = marks.findLast((mark) => {
        if (target.color && target.color !== mark.color?.toLowerCase() && target.color !== mark.fill?.toLowerCase())
          return false;
        return target.shape === "circle" ? mark.kind === "ring" || mark.kind === "ellipse" : mark.kind === target.shape;
      });
      return match ? { kind: "mark", id: match.id, ...style } : null;
    }
    if (target.kind === "label") {
      const matches = marks.filter((mark) => mark.text?.trim().toLowerCase() === target.text);
      return matches.length === 1 && matches[0] ? { kind: "mark", id: matches[0].id, ...style } : null;
    }
    return target.kind === "at" ? target : { ...target, ...style };
  }
  if (target === "outside") return null;
  if (target === "auto") return marks.length === 1 && marks[0] ? { kind: "mark", id: marks[0].id } : null;
  const mark = target === "last" ? marks.at(-1) : marks.findLast((item) => item.kind === target);
  return mark ? { kind: "mark", id: mark.id, ...style } : null;
}

function pointedReplyPosition(spot: Point, hint: ScreenReplyPosition | undefined): ScreenReplyPosition {
  if (
    hint?.kind === "near" &&
    hint.x2 !== undefined &&
    hint.y2 !== undefined &&
    hint.x <= spot.x &&
    hint.y <= spot.y &&
    hint.x2 >= spot.x &&
    hint.y2 >= spot.y
  )
    return hint;
  return { kind: "near", x: spot.x, y: spot.y };
}

export interface ReplyLayout {
  replyPosition?: ScreenReplyPosition | undefined;
  avoid?: Rectangle[];
}

export type PlacedPlan = Omit<AssistantPlan, "replyPosition"> & ReplyLayout;

export interface ReplyStyle {
  size: number;
  color: string | null;
}

export const DEFAULT_REPLY_STYLE: ReplyStyle = { size: 18, color: null };

export function placedReply(
  view: ScreenAssistantView,
  plan: PlacedPlan,
  marks: readonly ScreenInkMark[],
  style: ReplyStyle,
): ScreenAssistantView["reply"] {
  const old = plan.clear || plan.actions || plan.reply !== undefined ? null : view.reply;
  const text = plan.reply === undefined ? old?.text : plan.reply;
  if (!text) return null;
  const avoid = plan.avoid ?? old?.avoid;
  const anchor = plan.reply && plan.marks?.findLast((mark) => marks.some((item) => item.id === mark.id));
  const position =
    plan.replyPosition ?? old?.position ?? (anchor ? { kind: "mark" as const, id: anchor.id } : undefined);
  return {
    text,
    ...(avoid && { avoid }),
    size: plan.size ?? old?.size ?? style.size,
    color: plan.color ?? old?.color ?? style.color,
    ...(position && (position.kind !== "mark" || marks.some((mark) => mark.id === position.id)) ? { position } : {}),
  };
}

export function replyRegions({ width, height, bgra }: ScreenAskImage, display: Rectangle) {
  if (width < 96 || height < 60) return;
  const stride = Math.max(2, Math.ceil(Math.max(width, height) / 540));
  const cell = stride * 3;
  const columns = Math.ceil(width / cell);
  const rows = Math.ceil(height / cell);
  const occupied = new Uint8Array(columns * rows);
  const delta = Math.max(1, Math.floor(stride / 2));
  for (let y = 0; y + delta < height; y += stride) {
    const row = Math.floor(y / cell) * columns;
    for (let x = 0; x + delta < width; x += stride) {
      const index = row + Math.floor(x / cell);
      if (occupied[index]) continue;
      const start = (y * width + x) * 4;
      for (let k = start; k < start + 3; k++) {
        const channel = bgra[k] ?? 0;
        const horizontal = Math.abs(channel - (bgra[k + delta * 4] ?? 0));
        const vertical = Math.abs(channel - (bgra[k + delta * width * 4] ?? 0));
        if (horizontal > 54 || vertical > 54 || (horizontal > 22 && vertical > 22)) {
          occupied[index] = 1;
          break;
        }
      }
    }
  }
  const regions: Rectangle[] = [];
  const stepX = (cell * display.width) / width;
  const stepY = (cell * display.height) / height;
  const pending: number[] = [];
  for (let index = 0; index < occupied.length; index++) {
    if (!occupied[index]) continue;
    let left = columns;
    let top = rows;
    let right = 0;
    let bottom = 0;
    pending.push(index);
    occupied[index] = 0;
    while (pending.length) {
      const current = pending.pop() ?? index;
      const x = current % columns;
      const y = Math.floor(current / columns);
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x + 1);
      bottom = Math.max(bottom, y + 1);
      for (let row = y - 1; row <= y + 1; row++) {
        for (let col = Math.max(x - 2, 0); col <= Math.min(x + 2, columns - 1); col++) {
          const neighbor = row * columns + col;
          if (!occupied[neighbor]) continue;
          occupied[neighbor] = 0;
          pending.push(neighbor);
        }
      }
    }
    if (right - left === 1 && bottom - top === 1) continue;
    const x = Math.floor(left * stepX);
    const y = Math.floor(top * stepY);
    regions.push({
      x,
      y,
      width: Math.min(display.width, Math.ceil(right * stepX)) - x,
      height: Math.min(display.height, Math.ceil(bottom * stepY)) - y,
    });
  }
  if (!regions.length) return;
  return regions.sort((a, b) => b.width * b.height - a.width * a.height).slice(0, SCREEN_REPLY_REGION_LIMIT);
}

const DIGEST_LENGTH = 160;

function isDigest(reply: string) {
  return reply.length > DIGEST_LENGTH || reply.trim().includes("\n");
}

export function screenReplyLayout(
  plan: Pick<AssistantPlan, "reply" | "replyPosition" | "marks">,
  avoid: Rectangle[] | undefined,
  display: Rectangle,
  requested?: ScreenReplyPosition | null,
  point?: Point,
) {
  const position = requested ?? (point ? pointedReplyPosition(point, plan.replyPosition) : plan.replyPosition);
  const chosenByModel = !requested && !point && !plan.marks?.length;
  if (chosenByModel && position?.kind === "near" && plan.reply && isDigest(plan.reply))
    return { replyPosition: undefined };
  if (!avoid || !plan.reply || (!position && !plan.marks?.length)) return { replyPosition: position };
  if (requested || position?.kind !== "near" || position.side) return { replyPosition: position, avoid };
  const left = (position.x * display.width) / 1000;
  const top = (position.y * display.height) / 1000;
  const right = ((position.x2 ?? position.x) * display.width) / 1000;
  const bottom = ((position.y2 ?? position.y) * display.height) / 1000;
  const width = Math.min(display.width / 3, 280);
  const height = Math.min(display.height / 5, 72);
  const gap = position.x2 === undefined ? 36 : 12;
  const centeredX = Math.max(0, Math.min(display.width - width, (left + right - width) / 2));
  const centeredY = Math.max(0, Math.min(display.height - height, (top + bottom - height) / 2));
  const samples: { side: ScreenReplySide; score: number }[] = [];
  const check = (side: ScreenReplySide, x: number, y: number) => {
    if (x < 0 || y < 0 || x + width > display.width || y + height > display.height) return;
    let score = 0;
    for (const rect of avoid) {
      const w = Math.min(x + width, rect.x + rect.width) - Math.max(x, rect.x);
      const h = Math.min(y + height, rect.y + rect.height) - Math.max(y, rect.y);
      if (w > 0 && h > 0) score += w * h;
    }
    samples.push({ side, score });
  };
  check("below", centeredX, bottom + gap);
  check("above", centeredX, top - gap - height);
  check("right", right + gap, centeredY);
  check("left", left - gap - width, centeredY);
  samples.sort((a, b) => a.score - b.score);
  const best = samples[0];
  const worst = samples.at(-1);
  return {
    replyPosition: best && worst && worst.score > best.score ? { ...position, side: best.side } : position,
    avoid,
  };
}
