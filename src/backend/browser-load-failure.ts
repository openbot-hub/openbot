import type { BrowserLoadFailure, BrowserLoadFailureReason } from "@openbot/contracts/ipc";

const HOST_MAX_LENGTH = 253;
const REASONS: ReadonlyMap<number, BrowserLoadFailureReason> = new Map([
  [-102, "refused"],
  [-105, "notFound"],
  [-137, "notFound"],
  [-106, "offline"],
  [-7, "timedOut"],
  [-118, "timedOut"],
]);

function loadFailureReason(code: number): BrowserLoadFailureReason {
  if (code <= -200 && code > -300) return "insecure";
  return REASONS.get(code) ?? "other";
}

export function browserLoadFailure(code: number, url: string): BrowserLoadFailure | undefined {
  const host = URL.canParse(url) ? new URL(url).host : "";
  return host ? { host: host.slice(0, HOST_MAX_LENGTH), reason: loadFailureReason(code) } : undefined;
}
