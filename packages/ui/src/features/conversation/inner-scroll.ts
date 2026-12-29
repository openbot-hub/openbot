export const END_ROUNDING_PX = 2;
const SCROLLBAR_EDGE_PX = 16;

function scrollsVertically(element: Element): boolean {
  if (element.scrollHeight <= element.clientHeight) return false;
  const overflow = getComputedStyle(element).overflowY;
  return overflow === "auto" || overflow === "scroll";
}

export function innerScrollTakes(target: EventTarget | null, scroller: HTMLElement, up: boolean): boolean {
  if (!(target instanceof Element) || !scroller.contains(target)) return false;
  for (let node: Element | null = target; node && node !== scroller; node = node.parentElement) {
    if (!scrollsVertically(node)) continue;
    if (up ? node.scrollTop > 0 : node.scrollTop + node.clientHeight < node.scrollHeight - END_ROUNDING_PX) return true;
  }
  return false;
}

export function pressesInnerScrollbar(event: PointerEvent, scroller: HTMLElement): boolean {
  const { target } = event;
  if (!(target instanceof HTMLElement) || target === scroller || !scroller.contains(target)) return false;
  if (!scrollsVertically(target)) return false;
  const { left, right } = target.getBoundingClientRect();
  const fromEdge = getComputedStyle(target).direction === "rtl" ? event.clientX - left : right - event.clientX;
  return fromEdge <= SCROLLBAR_EDGE_PX;
}
