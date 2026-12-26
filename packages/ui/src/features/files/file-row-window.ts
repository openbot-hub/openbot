import { createEffect, createSignal, onSettled } from "solid-js";

export const ROW_WINDOW_FROM = 100;
const FIRST_ROWS = 40;
const OVERSCAN_ROWS = 10;

interface RowRange {
  start: number;
  end: number;
  stride: number;
}

const sameRange = (left: RowRange, right: RowRange) =>
  left.start === right.start && left.end === right.end && left.stride === right.stride;

function scrollParent(element: Element): HTMLElement | undefined {
  for (let node = element.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if (overflowY === "auto" || overflowY === "scroll" || overflowY === "overlay") return node;
  }
  return undefined;
}

function rowStride(list: HTMLElement): number | undefined {
  const first = list.firstElementChild;
  if (!first) return undefined;
  const second = first.nextElementSibling;
  const top = first.getBoundingClientRect().top;
  if (second) return second.getBoundingClientRect().top - top;
  return first.getBoundingClientRect().height + (Number.parseFloat(getComputedStyle(list).rowGap) || 0);
}

interface PlaceOptions {
  shownList: () => Element | null | undefined;
}

function rowHeightAboveView(list: Element): number | undefined {
  const rows = [...list.children].map((row) => row.getBoundingClientRect());
  const first = rows[0];
  if (!first) return undefined;
  const viewTop = scrollParent(list)?.getBoundingClientRect().top ?? 0;
  const index = rows.findIndex((row) => row.bottom > viewTop);
  const top = rows[index];
  if (!top || index === 0 || top.height === 0) return first.height;
  return (viewTop - first.top) / (index + (viewTop - top.top) / top.height);
}

const STRIDE_CHANGE = 0.5;

export function createRowWindow(count: () => number, keepPlace?: PlaceOptions) {
  const shownList = keepPlace?.shownList();
  const [range, setRange] = createSignal<RowRange>(
    { start: 0, end: FIRST_ROWS, stride: (shownList && rowHeightAboveView(shownList)) ?? 0 },
    { equals: sameRange },
  );
  let rowsAbove: number | undefined;
  let heldRow: number | undefined;
  let list: HTMLElement | undefined;
  let scroller: HTMLElement | undefined;
  let frame: number | undefined;

  function measure(): void {
    frame = undefined;
    if (!list?.isConnected || !scroller || list.getClientRects().length === 0) return;
    const total = count();
    const stride = rowStride(list) ?? range().stride;
    if (stride <= 0) {
      setRange({ start: 0, end: FIRST_ROWS, stride: 0 });
      return;
    }
    const view = scroller.getBoundingClientRect();
    const listTop = list.getBoundingClientRect().top;
    const last = range().stride;
    let top = view.top - listTop;
    if (keepPlace) {
      const changed = last > 0 && Math.abs(stride - last) > STRIDE_CHANGE;
      const above = changed ? (rowsAbove ?? top / last) : top / stride;
      if (changed && above > 0) {
        heldRow = above;
        top = above * stride;
      }
      rowsAbove = above;
    }
    const start = Math.min(total, Math.max(0, Math.floor(top / stride) - OVERSCAN_ROWS));
    const end = Math.min(total, Math.max(start, Math.ceil((top + view.height) / stride) + OVERSCAN_ROWS));
    setRange({ start, end, stride });
  }

  function schedule(): void {
    frame ??= requestAnimationFrame(measure);
  }

  createEffect(count, () => {
    schedule();
  });

  createEffect(range, ({ stride }) => {
    if (heldRow === undefined || !list || !scroller) return;
    const top = list.getBoundingClientRect().top + heldRow * stride;
    heldRow = undefined;
    scroller.scrollTop += top - scroller.getBoundingClientRect().top;
  });

  function watch(element: HTMLElement): (() => void) | undefined {
    scroller = scrollParent(element);
    if (!scroller) {
      setRange({ start: 0, end: Number.POSITIVE_INFINITY, stride: 0 });
      return undefined;
    }
    const target = scroller;
    measure();
    target.addEventListener("scroll", schedule, { passive: true });
    const resized = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(schedule);
    resized?.observe(target);
    if (element.parentElement) resized?.observe(element.parentElement);
    return () => {
      target.removeEventListener("scroll", schedule);
      resized?.disconnect();
    };
  }

  onSettled(() => {
    let stop: (() => void) | undefined;
    let wait: number | undefined;
    const begin = () => {
      wait = undefined;
      if (list?.isConnected) stop = watch(list);
      else if (list) wait = requestAnimationFrame(begin);
    };
    begin();
    return () => {
      if (wait !== undefined) cancelAnimationFrame(wait);
      if (frame !== undefined) cancelAnimationFrame(frame);
      frame = undefined;
      stop?.();
    };
  });

  const start = () => Math.min(range().start, count());
  const end = () => Math.min(range().end, count());

  return {
    attach: (element: HTMLElement) => {
      list = element;
    },
    start,
    end,
    before: () => start() * range().stride,
    after: () => Math.max(0, count() - end()) * range().stride,
  };
}
