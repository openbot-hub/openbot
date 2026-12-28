import { createRoot, createSignal } from "solid-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createChatVirtualizer } from "./createChatVirtualizer";

function flushAsync(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 20));
}

describe("createChatVirtualizer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.innerHTML = "";
  });

  it("prunes disconnected rows from ResizeObserver when rows unmount or conversations switch", async () => {
    const observed = new Set<Element>();
    const OriginalResizeObserver = globalThis.ResizeObserver;
    const WindowResizeObserver = window.ResizeObserver;

    class TrackingResizeObserver implements ResizeObserver {
      observe(target: Element): void {
        observed.add(target);
      }
      unobserve(target: Element): void {
        observed.delete(target);
      }
      disconnect(): void {
        observed.clear();
      }
    }

    globalThis.ResizeObserver = TrackingResizeObserver;
    window.ResizeObserver = TrackingResizeObserver;

    const scroller = document.createElement("div");
    document.body.appendChild(scroller);

    try {
      await createRoot(async (dispose) => {
        const [rows, setRows] = createSignal<string[]>(Array.from({ length: 120 }, (_, i) => `conv-a-${i}`));
        const virtualizer = createChatVirtualizer<HTMLDivElement, HTMLDivElement>({
          count: () => rows().length,
          getScrollElement: () => scroller,
          estimateSize: () => 80,
          getItemKey: (index) => rows()[index] ?? index,
          scrollMargin: () => 0,
        });

        await flushAsync();

        const firstBatch: HTMLDivElement[] = [];
        for (let i = 0; i < 20; i += 1) {
          const row = document.createElement("div");
          row.setAttribute("data-index", String(i));
          scroller.appendChild(row);
          firstBatch.push(row);
          virtualizer.measureElement(row);
        }
        await flushAsync();
        expect(firstBatch.every((row) => observed.has(row))).toBe(true);

        for (const row of firstBatch) row.remove();
        setRows(Array.from({ length: 120 }, (_, i) => `conv-b-${i}`));
        await flushAsync();

        const secondBatch: HTMLDivElement[] = [];
        for (let i = 0; i < 10; i += 1) {
          const row = document.createElement("div");
          row.setAttribute("data-index", String(i));
          scroller.appendChild(row);
          secondBatch.push(row);
          virtualizer.measureElement(row);
        }
        await flushAsync();

        expect(firstBatch.some((row) => observed.has(row))).toBe(false);
        expect(secondBatch.every((row) => observed.has(row))).toBe(true);

        for (const row of secondBatch) row.remove();
        setRows([]);
        await flushAsync();

        expect(secondBatch.some((row) => observed.has(row))).toBe(false);
        dispose();
      });
    } finally {
      globalThis.ResizeObserver = OriginalResizeObserver;
      window.ResizeObserver = WindowResizeObserver;
    }
  });

  it("short-circuits selectedRows on collapsed or external selections and keeps in-chat selections", async () => {
    const scroller = document.createElement("div");
    const composer = document.createElement("div");
    composer.textContent = "draft text";
    document.body.appendChild(scroller);
    document.body.appendChild(composer);

    const intersectsSpy = vi.spyOn(Range.prototype, "intersectsNode");

    await createRoot(async (dispose) => {
      const [rows] = createSignal<string[]>(Array.from({ length: 130 }, (_, i) => `msg-${i}`));
      const virtualizer = createChatVirtualizer<HTMLDivElement, HTMLDivElement>({
        count: () => rows().length,
        getScrollElement: () => scroller,
        estimateSize: () => 80,
        getItemKey: (index) => rows()[index] ?? index,
        scrollMargin: () => 0,
      });

      await flushAsync();

      const mountedRows: HTMLDivElement[] = [];
      for (let i = 0; i < 15; i += 1) {
        const row = document.createElement("div");
        row.setAttribute("data-index", String(i));
        row.textContent = `Message ${i}`;
        scroller.appendChild(row);
        mountedRows.push(row);
        virtualizer.measureElement(row);
      }
      await flushAsync();
      intersectsSpy.mockClear();

      const selection = document.getSelection();
      expect(selection).not.toBeNull();
      const composerText = composer.firstChild;
      const startText = mountedRows[2]?.firstChild;
      const endText = mountedRows[4]?.firstChild;
      if (!composerText || !startText || !endText) throw new Error("Missing text nodes");

      const collapsed = document.createRange();
      collapsed.setStart(composerText, 2);
      collapsed.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(collapsed);
      document.dispatchEvent(new Event("selectionchange"));
      expect(intersectsSpy).not.toHaveBeenCalled();

      const externalRange = document.createRange();
      externalRange.setStart(composerText, 0);
      externalRange.setEnd(composerText, 5);
      selection?.removeAllRanges();
      selection?.addRange(externalRange);
      document.dispatchEvent(new Event("selectionchange"));
      expect(intersectsSpy).not.toHaveBeenCalled();

      const inChatRange = document.createRange();
      inChatRange.setStart(startText, 0);
      inChatRange.setEnd(endText, 4);
      selection?.removeAllRanges();
      selection?.addRange(inChatRange);
      document.dispatchEvent(new Event("selectionchange"));
      expect(intersectsSpy).toHaveBeenCalled();

      selection?.removeAllRanges();
      dispose();
    });
  });
});
