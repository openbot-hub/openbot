import { rendererDuration } from "./activity-timing";

const MAX_ROOM_PX = 240;
const MAX_ANSWER_ROOM_PX = 480;
const MIN_CONTENT_PX = 200;
const ANSWER_SETTLE_MS = 4_000;
const LAYOUT_CHANGE_WINDOW_MS = 600;
const WAITING_CARD =
  ':is(.ui-block-card[data-status="pending"], .question-prompt-bubble:not([data-state="done"])):not(.result-wave[data-moving] *)';
export const CHAT_ROOM_RELEASE_DELAY_MS = 800;

export interface ChatLengthHold {
  readonly tail: HTMLElement;
  keep(following: boolean): void;
  noteScroll(following: boolean): void;
  noteReaderAction(target: EventTarget | null): void;
  notePageChange(): void;
  heldRoom(): number;
  release(): void;
  reset(): void;
}

export function createChatLengthHold(scroller: HTMLElement, tail: HTMLElement): ChatLengthHold {
  let room = 0;
  let heldEnd: number | undefined;
  let width = scroller.clientWidth;
  let steadyTop = scroller.scrollTop;
  let layoutChangedAt = Number.NEGATIVE_INFINITY;
  let pressedCard: Element | undefined;
  let closedAt: number | undefined;
  let maxRoom = MAX_ROOM_PX;

  function setRoom(next: number): void {
    if (next === room) return;
    room = next;
    tail.style.marginBottom = next > 0 ? `${next}px` : "";
  }

  function noteLayoutChange(): void {
    layoutChangedAt = performance.now();
    pressedCard = undefined;
    closedAt = undefined;
  }

  function pressedCardClosed(): boolean {
    return pressedCard !== undefined && !(pressedCard.isConnected && pressedCard.matches(WAITING_CARD));
  }

  function noteCardClosed(): void {
    if (closedAt !== undefined) return;
    closedAt = performance.now();
    const answerRoom = Math.min(room + MAX_ROOM_PX, MAX_ANSWER_ROOM_PX, scroller.clientHeight - MIN_CONTENT_PX);
    maxRoom = Math.max(maxRoom, room, answerRoom);
  }

  function answerSettles(): boolean {
    return closedAt !== undefined && performance.now() - closedAt < ANSWER_SETTLE_MS;
  }

  function forgetRoom(): void {
    setRoom(0);
    heldEnd = undefined;
    closedAt = undefined;
    maxRoom = MAX_ROOM_PX;
  }

  return {
    tail,
    keep(following) {
      const end = Math.round(
        tail.getBoundingClientRect().bottom - scroller.getBoundingClientRect().top + scroller.scrollTop,
      );
      if (scroller.clientWidth !== width) {
        width = scroller.clientWidth;
        noteLayoutChange();
      }
      const layoutSettled = performance.now() - layoutChangedAt > LAYOUT_CHANGE_WINDOW_MS;
      const cardClosed = pressedCardClosed();
      if (cardClosed) noteCardClosed();
      const mayGrow = following && (layoutSettled || cardClosed);
      const lost = Math.max(0, (heldEnd ?? end + room) - end);
      const next = Math.min(lost, mayGrow ? maxRoom : room);
      setRoom(next);
      const rowsMayReturn = mayGrow && answerSettles();
      heldEnd = end + (rowsMayReturn ? lost : next);
      if (!rowsMayReturn) maxRoom = Math.max(MAX_ROOM_PX, Math.min(maxRoom, next));
      if (mayGrow && scroller.scrollTop < steadyTop) scroller.scrollTop = steadyTop;
      steadyTop = Math.min(steadyTop, scroller.scrollHeight - scroller.clientHeight);
    },
    noteScroll(following) {
      steadyTop = following ? Math.max(steadyTop, scroller.scrollTop) : scroller.scrollTop;
    },
    noteReaderAction(target) {
      noteLayoutChange();
      if (target instanceof Element) pressedCard = target.closest(WAITING_CARD) ?? undefined;
    },
    notePageChange() {
      heldEnd = undefined;
      steadyTop = 0;
      noteLayoutChange();
    },
    heldRoom: () => room,
    release() {
      if (room === 0) return;
      const from = room;
      forgetRoom();
      const duration = rendererDuration("--openbot-duration-overlay", 240);
      if (duration > 0)
        tail.animate([{ marginBottom: `${from}px` }, { marginBottom: "0px" }], { duration, easing: "ease-out" });
    },
    reset() {
      forgetRoom();
      steadyTop = 0;
    },
  };
}
