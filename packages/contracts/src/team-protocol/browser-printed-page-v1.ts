import { INPUT_LIMITS } from "../input-limits";
import { isBoundedString, isIdentifier } from "../ipc-bounded-values";
import type { BrowserPrintedPage, BrowserTab } from "../ipc-browser";
import { isDynamicRecord } from "../runtime-values";

export const BROWSER_PRINTED_PAGE_CAPABILITY = "browser-printed-page-v1";

const PRINTED_PAGES_LIMIT = 1_000;

export type BrowserPrintedPageState = BrowserPrintedPage & { tabId: string };

export type BrowserPrintedPagesEvent = { type: "browser-printed-pages-changed"; tabs: BrowserPrintedPageState[] };

export function browserPrintedPages(tabs: readonly BrowserTab[]): BrowserPrintedPageState[] {
  return tabs.flatMap((tab) => (tab.printedPage ? [{ tabId: tab.id, ...tab.printedPage }] : []));
}

export function decodeBrowserPrintedPage(value: unknown): BrowserPrintedPage {
  if (
    !isDynamicRecord(value) ||
    !isIdentifier(value.id) ||
    (value.path !== null && !isBoundedString(value.path, INPUT_LIMITS.path))
  )
    throw new Error("Invalid printed browser page.");
  return { id: value.id, path: value.path };
}

export function browserPrintedPagesEvent(input: unknown): BrowserPrintedPagesEvent | null {
  if (!isDynamicRecord(input) || input.type !== "browser-printed-pages-changed") return null;
  if (!Array.isArray(input.tabs) || input.tabs.length > PRINTED_PAGES_LIMIT)
    throw new Error("Invalid printed browser page list.");
  return {
    type: "browser-printed-pages-changed",
    tabs: input.tabs.map((entry: unknown) => {
      if (!isDynamicRecord(entry) || !isIdentifier(entry.tabId)) throw new Error("Invalid printed browser page.");
      return { tabId: entry.tabId, ...decodeBrowserPrintedPage(entry) };
    }),
  };
}
