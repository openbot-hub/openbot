import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect, Schema } from "effect";
import { readLimitedBody } from "./limited-body";
import type { CustomProviderConfig } from "./opencode-config";

const BODY_LIMIT = 4 * 1024 * 1024;

export class EndpointUnread extends Schema.TaggedError<EndpointUnread>()("EndpointUnread", {
  unreachable: Schema.Boolean,
}) {}

export function ollamaRoot(baseUrl: string): string | null {
  const url = URL.parse(baseUrl);
  if (!url || (url.protocol !== "http:" && url.protocol !== "https:")) return null;
  const path = url.pathname.replace(/\/+$/, "");
  return path.endsWith("/v1") ? `${url.origin}${path.slice(0, -"/v1".length)}` : null;
}

export function endpointHeaders(target: Pick<CustomProviderConfig, "apiKey" | "headers">): Headers {
  const headers = new Headers({ Accept: "application/json", "Content-Type": "application/json" });
  for (const header of target.headers) headers.set(header.name, header.value);
  if (target.apiKey) headers.set("Authorization", `Bearer ${target.apiKey}`);
  return headers;
}

export const readEndpointJson = Effect.fn("OllamaApi.readEndpointJson")(function* (
  url: string,
  headers: Headers,
  body: string | null,
): Effect.fn.Return<DynamicRecord, EndpointUnread> {
  const response = yield* Effect.tryPromise({
    try: (signal) => fetch(url, { method: body === null ? "GET" : "POST", headers, body, redirect: "manual", signal }),
    catch: () => new EndpointUnread({ unreachable: true }),
  });
  const refused = () => new EndpointUnread({ unreachable: false });
  if (!response.ok) {
    yield* Effect.promise(() => response.body?.cancel().catch(() => undefined) ?? Promise.resolve());
    return yield* refused();
  }
  const text = yield* readLimitedBody(response, BODY_LIMIT, refused);
  const value = yield* Effect.try({ try: (): unknown => JSON.parse(text.toString("utf8")), catch: refused });
  return isDynamicRecord(value) ? value : yield* refused();
});
