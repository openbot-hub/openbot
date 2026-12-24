const STILL_RADIUS_PX = 8;
const HOLD_TO_SCROLL_RADIUS_PX = 15;

export interface MiddleButtonScroll {
  direction(): "up" | "down" | null;
  dispose(): void;
}

export function trackMiddleButtonScroll(scroller: HTMLElement): MiddleButtonScroll {
  const view = scroller.ownerDocument.defaultView ?? window;
  const listeners = new AbortController();
  const capture = { capture: true, passive: true, signal: listeners.signal };
  let press: { x: number; y: number; distance: number; held: boolean; released: boolean } | undefined;

  const startsIn = (event: PointerEvent): boolean =>
    event.button === 1 &&
    event.target instanceof Element &&
    scroller.contains(event.target) &&
    !event.target.closest("a[href]");
  const end = () => {
    press = undefined;
  };

  view.addEventListener(
    "pointerdown",
    (event) => {
      press = startsIn(event)
        ? { x: event.clientX, y: event.clientY, distance: 0, held: false, released: false }
        : undefined;
    },
    capture,
  );
  view.addEventListener(
    "pointermove",
    (event) => {
      if (!press) return;
      press.distance = event.clientY - press.y;
      const reach = Math.max(Math.abs(press.distance), Math.abs(event.clientX - press.x));
      if (!press.released && reach > HOLD_TO_SCROLL_RADIUS_PX) press.held = true;
    },
    capture,
  );
  view.addEventListener(
    "pointerup",
    () => {
      if (press?.released || press?.held) end();
      else if (press) press.released = true;
    },
    capture,
  );
  for (const type of ["pointercancel", "wheel", "keydown", "keyup"]) view.addEventListener(type, end, capture);
  view.addEventListener("blur", end, { signal: listeners.signal });

  return {
    direction() {
      const distance = press?.distance ?? 0;
      if (Math.abs(distance) < STILL_RADIUS_PX) return null;
      return distance < 0 ? "up" : "down";
    },
    dispose: () => listeners.abort(),
  };
}
