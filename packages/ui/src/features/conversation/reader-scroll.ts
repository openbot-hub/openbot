export const READER_INPUT_WINDOW_MS = 250;

export interface ReaderScroll {
  readonly up: boolean;
  readonly at: number;
  endsAt: number;
}

export function startReaderScroll(up: boolean): ReaderScroll {
  const scroll: ReaderScroll = { up, at: performance.now(), endsAt: Number.POSITIVE_INFINITY };
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      scroll.endsAt = performance.now() + READER_INPUT_WINDOW_MS;
    });
  });
  return scroll;
}

export function readerScrollIsActive(scroll: ReaderScroll | undefined): scroll is ReaderScroll {
  return scroll !== undefined && performance.now() < scroll.endsAt;
}
