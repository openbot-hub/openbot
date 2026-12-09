import { Effect } from "effect";
import { fetch as proxiedFetch } from "undici";
import { proxyDispatcher } from "./provider-api-key-checks";

export interface UsageRequest {
  readonly method?: "GET" | "POST";
  readonly headers: Readonly<Record<string, string>>;
  readonly body?: string;
  readonly redirect?: "error";
  readonly signal: AbortSignal;
}

export interface UsageResponse {
  readonly status: number;
  readonly ok: boolean;
  json(): Promise<unknown>;
}

export type UsageFetch = (request: UsageRequest) => Promise<UsageResponse>;

export function withUsageFetch<A, E, R>(
  url: string,
  use: (fetch: UsageFetch) => Effect.Effect<A, E, R>,
): Effect.Effect<A, E, R> {
  return Effect.acquireUseRelease(
    Effect.sync(() => proxyDispatcher(url, {})),
    (dispatcher) =>
      use((request) => (dispatcher ? proxiedFetch(url, { ...request, dispatcher }) : fetch(url, request))),
    (dispatcher) => (dispatcher ? Effect.tryPromise(() => dispatcher.destroy()).pipe(Effect.ignore) : Effect.void),
  );
}
