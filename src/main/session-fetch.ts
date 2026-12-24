import { setTimeout as sleep } from "node:timers/promises";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import { net, session } from "electron";
import { hostAddresses, isPublicAddress, systemAddressLookup } from "../backend/network-address";

const logger = createOpenBotLogger("session-fetch");

export async function sessionFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  try {
    return await net.fetch(input instanceof URL ? input.href : input, {
      ...init,
      credentials: "omit",
      cache: "no-store",
    });
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    const code = /^net::(ERR_[A-Z0-9_]+)$/u.exec(error.message)?.[1];
    if (code === undefined) throw error;
    throw new TypeError("fetch failed", { cause: Object.assign(error, { code }) });
  }
}

const MANUAL_REDIRECT_REFUSAL = "Redirect was cancelled";

const UNDELIVERED_STATUSES = new Set([403, 407, 502, 503, 504]);

const ADDRESS_LOOKUP_TIMEOUT_MS = 500;

const PROXY_LOOKUP_TIMEOUT_MS = 300;

const PROXY_HEAD_START_MS = 500;

const DIRECT_ANSWER_TIMEOUT_MS = 1_000;

const MODEL_LIST_PROXY_TIMEOUT_MS = 5_000;

const MODEL_REASONING_PROXY_TIMEOUT_MS = 1_200;

export function resolveSessionProxy(url: string): Effect.Effect<string> {
  return Effect.tryPromise(() => session.defaultSession.resolveProxy(url)).pipe(
    Effect.tapError(() =>
      Effect.sync(() => logger.warn("OpenBot could not read the proxy settings. It connects directly.")),
    ),
    Effect.orElseSucceed(() => "DIRECT"),
  );
}

const connectsDirectly = Effect.fn("ModelServerFetch.connectsDirectly")(function* (url: string) {
  const addresses = yield* hostAddresses(new URL(url), systemAddressLookup).pipe(
    Effect.timeout(ADDRESS_LOOKUP_TIMEOUT_MS),
    Effect.catch(() => Effect.succeed<readonly string[]>([])),
  );
  if (addresses.length > 0 && !addresses.some(isPublicAddress)) return true;
  const rules = yield* resolveSessionProxy(url).pipe(
    Effect.timeoutOrElse({ duration: PROXY_LOOKUP_TIMEOUT_MS, orElse: () => Effect.succeed(null) }),
  );
  return rules === "DIRECT";
});

async function fetchThroughProxy(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const deadline = new AbortController();
  const timer = setTimeout(() => deadline.abort(), timeoutMs);
  try {
    const signal = init.signal ? AbortSignal.any([init.signal, deadline.signal]) : deadline.signal;
    return await sessionFetch(url, { ...init, signal });
  } catch (error) {
    if (init.redirect === "manual" && error instanceof Error && error.message === MANUAL_REDIRECT_REFUSAL) {
      return new Response(null, { status: 302 });
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}

async function firstWorkingAnswer(direct: Promise<Response>, proxied: Promise<Response>): Promise<Response> {
  const directSuccess = direct.then((response) => {
    if (response.ok) return response;
    throw new Error("The direct answer is not a success.");
  });
  const proxiedAnswer = proxied.then(async (response) => {
    if (response.ok) return response;
    const answer = await Promise.race([direct.catch(() => response), sleep(DIRECT_ANSWER_TIMEOUT_MS, response)]);
    return answer.ok || UNDELIVERED_STATUSES.has(response.status) ? answer : response;
  });
  return await Promise.any([directSuccess, proxiedAnswer]).catch(() => direct);
}

function modelServerFetch(proxyTimeoutMs: number) {
  return async (url: string, init: RequestInit): Promise<Response> => {
    if (await Effect.runPromise(connectsDirectly(url))) return await fetch(url, init);
    const proxied = fetchThroughProxy(url, init, proxyTimeoutMs);
    const early = await Promise.race([proxied.catch(() => null), sleep(PROXY_HEAD_START_MS, null)]);
    if (early?.ok) return early;
    return await firstWorkingAnswer(fetch(url, init), proxied);
  };
}

export const modelListFetch = modelServerFetch(MODEL_LIST_PROXY_TIMEOUT_MS);

export const modelReasoningFetch = modelServerFetch(MODEL_REASONING_PROXY_TIMEOUT_MS);
