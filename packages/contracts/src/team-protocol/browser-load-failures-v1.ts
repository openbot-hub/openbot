import { BROWSER_LOAD_FAILURE_REASONS, type BrowserLoadFailure } from "../ipc-browser";
import { isDynamicRecord, isOneOf, isString } from "../runtime-values";
import { adminRoute, empty, fields, identifier, list, type OptionalRouteCodec, string } from "./admin-wire";

export const BROWSER_LOAD_FAILURES_CAPABILITY = "browser-load-failures";
export const BROWSER_LOAD_FAILURES_ROUTES = { state: "/v1/browser/load-failures" } as const;

const failures = list(fields({ tabId: identifier, host: string(2048), reason: string(64) }), 1000);
const snapshot = fields({ tabs: failures });

export const BROWSER_LOAD_FAILURES_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [BROWSER_LOAD_FAILURES_ROUTES.state, adminRoute(empty, snapshot)],
]);

export type BrowserTabLoadFailure = BrowserLoadFailure & { tabId: string };
export type BrowserLoadFailuresSnapshot = { tabs: BrowserTabLoadFailure[] };

function loadFailures(input: unknown): BrowserTabLoadFailure[] {
  const decoded = failures(input);
  if (!Array.isArray(decoded)) throw new Error("Invalid browser load failure list.");
  return decoded.map((entry) => {
    if (!isDynamicRecord(entry) || !isString(entry.tabId) || !isString(entry.host))
      throw new Error("Invalid browser load failure.");
    const reason = isOneOf(BROWSER_LOAD_FAILURE_REASONS, entry.reason) ? entry.reason : "other";
    return { tabId: entry.tabId, host: entry.host, reason };
  });
}

export function decodeBrowserLoadFailuresSnapshot(input: unknown): BrowserLoadFailuresSnapshot {
  return { tabs: loadFailures(isDynamicRecord(input) ? input.tabs : undefined) };
}

export type BrowserLoadFailuresEvent = { type: "browser-load-failures-changed"; tabs: BrowserTabLoadFailure[] };
export function browserLoadFailuresEvent(input: unknown): BrowserLoadFailuresEvent | null {
  if (!isDynamicRecord(input) || input.type !== "browser-load-failures-changed") return null;
  return { type: "browser-load-failures-changed", tabs: loadFailures(input.tabs) };
}
