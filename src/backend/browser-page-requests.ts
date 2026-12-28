const PAGE_WORK: ReadonlySet<string> = new Set(["mainFrame", "subFrame", "xhr"]);
const SENDING_METHODS: ReadonlySet<string> = new Set(["POST", "PUT", "PATCH"]);
const REQUEST_KEEP_MS = 60_000;
const FINISHED_PRUNE_SIZE = 256;
const STEADY_TRAFFIC_MS = 2_000;
const STEADY_TRAFFIC_STARTS = 10;
const STEADY_TRAFFIC_KEEP_EVENTS = 10;
const STEADY_SLICE_MS = 500;
const STEADY_SLICES = 3;
const STEADY_SLICE_STARTS = 2;
const USUAL_OPEN_MARGIN_MS = 100;
const FAST_ANSWER_MS = 150;
const ACTION_REQUEST_DELAY_MS = 50;
const TRAFFIC_KEEP_MS = 5_000;

export interface PageRequestDetails {
  readonly id: number;
  readonly url: string;
  readonly method: string;
  readonly resourceType: string;
  readonly webContentsId?: number;
}

export interface PageRequestState {
  readonly pending: number;
  readonly changedAt: number;
  readonly steadyTraffic: boolean;
  readonly pendingAwaited: number;
  readonly awaitedChangedAt: number;
}

interface OpenRequest {
  readonly url: string;
  readonly pattern: string;
  readonly startedAt: number;
  readonly awaited: boolean;
  origin: "page" | "action" | "followUp";
}

interface TrafficEvent {
  readonly at: number;
  readonly request: OpenRequest;
  readonly openMs: number;
  readonly starts: boolean;
}

type UsualOpenMs = ReadonlyMap<string, number>;

interface ContentsRequests {
  readonly open: Map<number, OpenRequest>;
  readonly finished: Map<string, number>;
  readonly scripts: Map<number, OpenRequest>;
  readonly sending: Set<number>;
  changedAt: number;
  sentAt: number;
  readonly traffic: TrafficEvent[];
  documentSince: number;
  background: UsualOpenMs | undefined;
  learnedFor: number;
  actionRequestsUntil: number;
  followUpsUntil: number;
  actionSettledAt: number;
}

export class BrowserPageRequests {
  readonly #contents = new Map<number, ContentsRequests>();

  started(details: PageRequestDetails): void {
    if (details.webContentsId === undefined) return;
    const isScript = details.resourceType === "script";
    if (!isScript && !PAGE_WORK.has(details.resourceType)) return;
    const requests = this.#requestsOf(details.webContentsId);
    const now = Date.now();
    if (isScript) {
      if (requests.scripts.size > FINISHED_PRUNE_SIZE) pruneOpen(requests.scripts, now);
      requests.scripts.set(details.id, {
        url: details.url,
        pattern: "",
        startedAt: now,
        awaited: false,
        origin: "page",
      });
      return;
    }
    if (requests.open.size > FINISHED_PRUNE_SIZE) pruneOpen(requests.open, now);
    const sends = SENDING_METHODS.has(details.method);
    const redirectsAwaited = requests.open.get(details.id)?.awaited === true;
    const awaited = sends || redirectsAwaited || details.resourceType === "mainFrame";
    const request: OpenRequest = {
      url: details.url,
      pattern: trafficPattern(details.url, awaited),
      startedAt: now,
      awaited,
      origin: requestOrigin(requests, now),
    };
    requests.open.set(details.id, request);
    noteTraffic(requests, request, now, true);
    if (!sends) return;
    requests.sending.add(details.id);
    requests.sentAt = now;
  }

  ended(details: PageRequestDetails): void {
    if (details.webContentsId === undefined) return;
    const requests = this.#contents.get(details.webContentsId);
    if (requests?.sending.delete(details.id)) requests.sentAt = Date.now();
    if (requests?.scripts.delete(details.id)) return;
    const request = requests?.open.get(details.id);
    if (!requests || !request) return;
    const now = Date.now();
    requests.open.delete(details.id);
    requests.finished.set(request.url, now);
    if (requests.actionRequestsUntil > 0 && startsFollowUps(requests.background, request, now - request.startedAt))
      requests.followUpsUntil = now + ACTION_REQUEST_DELAY_MS;
    noteTraffic(requests, request, now, false);
    if (requests.finished.size > FINISHED_PRUNE_SIZE) pruneFinished(requests.finished, now);
  }

  forget(webContentsId: number): void {
    this.#contents.delete(webContentsId);
  }

  documentChanged(webContentsId: number): void {
    const requests = this.#contents.get(webContentsId);
    if (!requests) return;
    requests.documentSince = Date.now();
    requests.background = undefined;
  }

  actionDispatched(webContentsId: number, since: number): void {
    const requests = this.#contents.get(webContentsId);
    if (!requests) return;
    requests.actionRequestsUntil = Date.now() + ACTION_REQUEST_DELAY_MS;
    for (const { request } of requests.traffic) if (request.startedAt >= since) request.origin = "action";
  }

  actionSettled(webContentsId: number): void {
    const requests = this.#contents.get(webContentsId);
    if (!requests) return;
    requests.actionSettledAt = Date.now();
    requests.actionRequestsUntil = 0;
    requests.followUpsUntil = 0;
  }

  state(webContentsId: number, since: number): PageRequestState {
    const requests = this.#contents.get(webContentsId);
    if (!requests) return { pending: 0, changedAt: 0, steadyTraffic: false, pendingAwaited: 0, awaitedChangedAt: 0 };
    const now = Date.now();
    const background = steadyBackground(requests, since, now);
    let pending = 0;
    let pendingAwaited = 0;
    for (const request of requests.open.values()) {
      if (request.startedAt < since) continue;
      if (request.awaited || standsOut(background, request, now - request.startedAt)) pendingAwaited += 1;
      const finishedAt = requests.finished.get(request.url);
      if (finishedAt !== undefined && finishedAt >= since && finishedAt <= request.startedAt) continue;
      pending += 1;
    }
    return {
      pending,
      changedAt: requests.changedAt,
      steadyTraffic: background !== undefined,
      pendingAwaited,
      awaitedChangedAt: requests.traffic
        .filter((event) => event.at >= since && standsOut(background, event.request, event.openMs))
        .reduce((latest, event) => Math.max(latest, event.at), 0),
    };
  }

  loadsContent(webContentsId: number, since: number): boolean {
    const requests = this.#contents.get(webContentsId);
    if (!requests) return false;
    return [...requests.open.values(), ...requests.scripts.values()].some((request) => request.startedAt >= since);
  }

  sendsData(webContentsId: number, since: number): boolean {
    const requests = this.#contents.get(webContentsId);
    return requests !== undefined && (requests.sending.size > 0 || requests.sentAt >= since);
  }

  #requestsOf(webContentsId: number): ContentsRequests {
    const existing = this.#contents.get(webContentsId);
    if (existing) return existing;
    const created: ContentsRequests = {
      open: new Map(),
      finished: new Map(),
      scripts: new Map(),
      sending: new Set(),
      changedAt: 0,
      sentAt: 0,
      traffic: [],
      documentSince: 0,
      background: undefined,
      learnedFor: 0,
      actionRequestsUntil: 0,
      followUpsUntil: 0,
      actionSettledAt: 0,
    };
    this.#contents.set(webContentsId, created);
    return created;
  }
}

function trafficPattern(url: string, awaited: boolean): string {
  const [address = ""] = url.split(/[?#]/u);
  const [, , host, ...segments] = address.split("/");
  return [awaited ? "awaited" : "read", host, ...segments.map((segment) => (/\d/u.test(segment) ? "*" : segment))].join(
    "/",
  );
}

function noteTraffic(requests: ContentsRequests, request: OpenRequest, now: number, starts: boolean): void {
  requests.changedAt = now;
  const { traffic } = requests;
  traffic.push({ at: now, request, openMs: now - request.startedAt, starts });
  while (now - (traffic[0]?.at ?? now) > TRAFFIC_KEEP_MS) traffic.shift();
}

function requestOrigin(requests: ContentsRequests, now: number): OpenRequest["origin"] {
  if (now <= requests.followUpsUntil) return "followUp";
  return now <= requests.actionRequestsUntil ? "action" : "page";
}

function isUnusual(background: UsualOpenMs, request: OpenRequest, openMs: number): boolean {
  const usualMs = background.get(request.pattern);
  return usualMs === undefined || openMs > usualMs + USUAL_OPEN_MARGIN_MS;
}

function isUsuallySlow(background: UsualOpenMs, request: OpenRequest): boolean {
  return (background.get(request.pattern) ?? 0) > FAST_ANSWER_MS;
}

function startsFollowUps(background: UsualOpenMs | undefined, request: OpenRequest, openMs: number): boolean {
  if (!background || request.origin === "page") return false;
  return isUnusual(background, request, openMs) || isUsuallySlow(background, request);
}

function standsOut(background: UsualOpenMs | undefined, request: OpenRequest, openMs: number): boolean {
  if (!background) return false;
  if (request.origin === "followUp" || isUnusual(background, request, openMs)) return true;
  return request.origin === "action" && isUsuallySlow(background, request);
}

function steadyBackground(requests: ContentsRequests, actionStartedAt: number, now: number): UsualOpenMs | undefined {
  if (requests.learnedFor !== actionStartedAt) {
    requests.learnedFor = actionStartedAt;
    requests.background = backgroundBefore(requests, actionStartedAt) ?? requests.background;
  }
  const { background } = requests;
  const events = requests.traffic.filter(
    ({ at, request }) => at >= now - STEADY_TRAFFIC_MS && isBackground(background, request),
  ).length;
  requests.background = events >= STEADY_TRAFFIC_KEEP_EVENTS ? background : undefined;
  return requests.background;
}

function isSpread(events: readonly TrafficEvent[], from: number): boolean {
  const slices = new Map<number, number>();
  for (const event of events) {
    const slice = Math.floor((event.at - from) / STEADY_SLICE_MS);
    slices.set(slice, (slices.get(slice) ?? 0) + 1);
  }
  return [...slices.values()].filter((count) => count >= STEADY_SLICE_STARTS).length >= STEADY_SLICES;
}

function isBackground(background: UsualOpenMs | undefined, request: OpenRequest): boolean {
  if (!background?.has(request.pattern)) return false;
  return request.origin === "page" || !isUsuallySlow(background, request);
}

function backgroundBefore(requests: ContentsRequests, actionStartedAt: number): UsualOpenMs | undefined {
  const from = actionStartedAt - STEADY_TRAFFIC_MS;
  if (from < Math.max(requests.documentSince, requests.actionSettledAt)) return undefined;
  const events = requests.traffic.filter((event) => event.at >= from && event.at < actionStartedAt);
  const starts = events.filter((event) => event.starts);
  if (starts.length < STEADY_TRAFFIC_STARTS || !isSpread(starts, from)) return undefined;
  const usual = new Map<string, number>();
  const note = (pattern: string, openMs: number) => usual.set(pattern, Math.max(usual.get(pattern) ?? 0, openMs));
  for (const event of events) note(event.request.pattern, event.openMs);
  for (const request of requests.open.values())
    if (request.startedAt < actionStartedAt) note(request.pattern, actionStartedAt - request.startedAt);
  return usual;
}

function pruneOpen(open: Map<number, OpenRequest>, now: number): void {
  for (const [id, request] of open) if (now - request.startedAt > REQUEST_KEEP_MS) open.delete(id);
}

function pruneFinished(finished: Map<string, number>, now: number): void {
  for (const [url, finishedAt] of finished) if (now - finishedAt > REQUEST_KEEP_MS) finished.delete(url);
  if (finished.size <= FINISHED_PRUNE_SIZE) return;
  const excess = finished.size - FINISHED_PRUNE_SIZE / 2;
  let removed = 0;
  for (const url of finished.keys()) {
    if (removed >= excess) break;
    finished.delete(url);
    removed += 1;
  }
}
