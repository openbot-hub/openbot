import { onCleanup } from "solid-js";
import type { ThreadReadingPlace } from "./thread-types";

const PLACE_WAIT_FRAMES = 30;
const STABLE_FRAMES = 4;

interface ThreadPlaceHoldOptions {
  scrollElement: () => HTMLElement | undefined;
  rowIndex: (messageId: string) => number | undefined;
  showRowAt: (index: number, offset: number) => void;
  moveBy: (delta: number) => void;
  onPlaced: (centered: HTMLElement | undefined) => void;
  onEnd: (element: HTMLElement, placed: boolean) => void;
}

interface HeldPlace {
  messageId: string;
  offset: number;
  scrollTop: number;
  placed: boolean;
  centered: boolean;
  frames: number;
  stableFrames: number;
}

export function drawnThreadMessage(element: HTMLElement | undefined, messageId: string): HTMLElement | null {
  const id = CSS.escape(messageId);
  return (
    element?.querySelector<HTMLElement>(`[data-chat-search-message="${id}"],[data-chat-search-group~="${id}"]`) ?? null
  );
}

export function threadHidden(element: HTMLElement): boolean {
  return element.clientHeight === 0;
}

export function threadMessageTop(element: HTMLElement, message: HTMLElement): number {
  return message.getBoundingClientRect().top - element.getBoundingClientRect().top;
}

export function createThreadPlaceHold(options: ThreadPlaceHoldOptions) {
  let held: HeldPlace | undefined;
  let frame: number | undefined;

  function stop(): void {
    if (frame !== undefined) cancelAnimationFrame(frame);
    frame = undefined;
    held = undefined;
  }

  function followReader(element: HTMLElement, place: HeldPlace): void {
    if (place.placed) place.offset -= element.scrollTop - place.scrollTop;
    place.scrollTop = element.scrollTop;
  }

  function settle(): boolean {
    const element = options.scrollElement();
    const place = held;
    if (!element || !place || threadHidden(element)) return false;
    followReader(element, place);
    let moved = false;
    if (!drawnThreadMessage(element, place.messageId)) {
      const index = options.rowIndex(place.messageId);
      if (index === undefined) return false;
      options.showRowAt(index, place.offset);
      moved = true;
    }
    const message = drawnThreadMessage(element, place.messageId);
    if (message) {
      if (place.centered && !place.placed)
        place.offset = (element.clientHeight - message.getBoundingClientRect().height) / 2;
      const delta = threadMessageTop(element, message) - place.offset;
      if (Math.abs(delta) >= 1) {
        options.moveBy(delta);
        moved = true;
      }
      if (!place.placed) {
        place.placed = true;
        options.onPlaced(place.centered ? message : undefined);
      }
    }
    place.scrollTop = element.scrollTop;
    return moved;
  }

  function nextFrame(): void {
    frame = undefined;
    const moved = settle();
    const element = options.scrollElement();
    if (!held || !element || threadHidden(element)) return;
    held.frames += 1;
    held.stableFrames = held.placed && !moved ? held.stableFrames + 1 : 0;
    if (held.stableFrames < STABLE_FRAMES && held.frames < PLACE_WAIT_FRAMES) {
      frame = requestAnimationFrame(nextFrame);
      return;
    }
    const { placed } = held;
    stop();
    options.onEnd(element, placed);
  }

  function hold(place: ThreadReadingPlace, placed: boolean, centered: boolean): void {
    stop();
    const scrollTop = options.scrollElement()?.scrollTop ?? 0;
    held = { ...place, scrollTop, placed, centered, frames: 0, stableFrames: 0 };
    frame = requestAnimationFrame(nextFrame);
  }

  onCleanup(stop);

  return {
    start: (place: ThreadReadingPlace, placed: boolean) => hold(place, placed, false),
    center: (messageId: string) => hold({ messageId, offset: 0 }, false, true),
    stop,
    settle,
    resume(): void {
      if (!held) return;
      held.scrollTop = options.scrollElement()?.scrollTop ?? 0;
      if (frame === undefined) frame = requestAnimationFrame(nextFrame);
      settle();
    },
    active: () => held !== undefined,
    waiting: () => held?.placed === false,
    noteListScroll(delta: number): void {
      if (held) held.scrollTop += delta;
    },
  };
}
