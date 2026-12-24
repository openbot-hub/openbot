import type { FetchLike } from "@modelcontextprotocol/sdk/shared/transport.js";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect, Schema } from "effect";
import { z } from "zod";
import { readLimitedBody } from "./limited-body";

export const MICROSOFT_GRAPH_API_URL = "https://graph.microsoft.com/v1.0";

const GRAPH_BODY_LIMIT = 4 * 1024 * 1024;
const GRAPH_TIMEOUT_MS = 25_000;

export interface MicrosoftGraphMcpOptions {
  apiUrl?: string;
  fetch?: FetchLike;
}

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: DynamicRecord;
}

export type ToolOutcome = { unauthorized: true } | { unauthorized?: false; text: string; isError?: true };

export class GraphUnauthorizedError extends Schema.TaggedError<GraphUnauthorizedError>()(
  "GraphUnauthorizedError",
  {},
) {}

export class GraphToolError extends Schema.TaggedError<GraphToolError>()("GraphToolError", {
  message: Schema.String,
}) {}

export const graphSegmentSchema = (max = 512) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((value) => value !== "." && value !== "..", "Invalid Microsoft Graph identifier.");

export function parseArgs<T>(schema: z.ZodType<T>, raw: DynamicRecord): Effect.Effect<T, GraphToolError> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    return Effect.fail(new GraphToolError({ message: `Invalid arguments: ${z.prettifyError(parsed.error)}` }));
  }
  return Effect.succeed(parsed.data);
}

export function escapeODataString(value: string): string {
  return value.replace(/'/gu, "''");
}

export function arrayField(raw: unknown, key: string): unknown[] {
  return isDynamicRecord(raw) && Array.isArray(raw[key]) ? raw[key] : [];
}

export function stringField(raw: unknown, key: string): string | null {
  return isDynamicRecord(raw) && typeof raw[key] === "string" ? raw[key] : null;
}

export function numberField(raw: unknown, key: string): number | null {
  return isDynamicRecord(raw) && typeof raw[key] === "number" ? raw[key] : null;
}

export function booleanField(raw: unknown, key: string): boolean | null {
  return isDynamicRecord(raw) && typeof raw[key] === "boolean" ? raw[key] : null;
}

export function stringArrayField(raw: unknown, key: string): string[] {
  return arrayField(raw, key).filter((entry): entry is string => typeof entry === "string");
}

export interface GraphFetchOptions {
  method: "GET" | "POST" | "PATCH" | "DELETE";
  body?: unknown;
  headers?: Record<string, string> | undefined;
  signal?: AbortSignal | undefined;
}

export interface GraphFetchResult {
  ok: boolean;
  status: number;
  body: unknown;
}

export const graphJson = Effect.fn("MicrosoftGraphMcp.graphJson")(function* (
  token: string,
  path: string,
  request: GraphFetchOptions,
  options: MicrosoftGraphMcpOptions,
): Effect.fn.Return<DynamicRecord, GraphUnauthorizedError | GraphToolError> {
  const result = yield* graphFetch(token, path, request, options);
  if (result.status === 401) return yield* new GraphUnauthorizedError();
  if (!result.ok) return yield* graphHttpError(result.status, result.body);
  return isDynamicRecord(result.body) ? result.body : {};
});

export const graphVoid = Effect.fn("MicrosoftGraphMcp.graphVoid")(function* (
  token: string,
  path: string,
  request: GraphFetchOptions,
  options: MicrosoftGraphMcpOptions,
): Effect.fn.Return<void, GraphUnauthorizedError | GraphToolError> {
  const result = yield* graphFetch(token, path, request, options);
  if (result.status === 401) return yield* new GraphUnauthorizedError();
  if (!result.ok) return yield* graphHttpError(result.status, result.body);
});

export const graphFetch = Effect.fn("MicrosoftGraphMcp.graphFetch")(function* (
  token: string,
  path: string,
  request: GraphFetchOptions,
  options: MicrosoftGraphMcpOptions,
): Effect.fn.Return<GraphFetchResult, GraphToolError> {
  const run = options.fetch ?? fetch;
  const baseUrl = (options.apiUrl ?? MICROSOFT_GRAPH_API_URL).replace(/\/+$/u, "");
  const timeout = AbortSignal.timeout(GRAPH_TIMEOUT_MS);
  const signal = request.signal ? AbortSignal.any([request.signal, timeout]) : timeout;
  const response = yield* Effect.tryPromise({
    try: () => {
      const headers = new Headers({
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
        ...(request.body !== undefined ? { "Content-Type": "application/json" } : {}),
        ...(request.headers ?? {}),
      });
      return run(`${baseUrl}${path}`, {
        method: request.method,
        headers,
        ...(request.body !== undefined ? { body: JSON.stringify(request.body) } : {}),
        redirect: "error",
        signal,
      });
    },
    catch: (error) =>
      new GraphToolError({
        message: `Microsoft Graph request failed: ${error instanceof Error ? error.message : String(error)}`,
      }),
  });
  const bytes = yield* readLimitedBody(
    response,
    GRAPH_BODY_LIMIT,
    (reason) =>
      new GraphToolError({
        message:
          reason === "too-large"
            ? "Microsoft Graph returned a response larger than 4 MB."
            : "Could not read the Microsoft Graph response.",
      }),
  );
  let body: unknown = null;
  if (bytes.byteLength > 0) {
    try {
      body = JSON.parse(bytes.toString("utf8"));
    } catch {
      body = null;
    }
  }
  return { ok: response.ok, status: response.status, body };
});

export function graphErrorMessage(body: unknown): string | null {
  if (!isDynamicRecord(body) || !isDynamicRecord(body.error)) return null;
  const message = typeof body.error.message === "string" ? body.error.message.trim() : "";
  return message ? message.slice(0, 300) : null;
}

export function graphHttpError(status: number, body: unknown): GraphToolError {
  const detail = graphErrorMessage(body);
  if (status === 403) {
    return new GraphToolError({
      message: `Microsoft Graph denied this action${detail ? `: ${detail}` : ""}. Check that the permissions of this app are approved for this account.`,
    });
  }
  if (status === 429) {
    return new GraphToolError({ message: "Microsoft Graph rate limit reached. Try again in a moment." });
  }
  if (isDynamicRecord(body) && isDynamicRecord(body.error) && body.error.code === "ErrorInvalidIdMalformed") {
    return new GraphToolError({
      message: "Microsoft Graph refused an ID. Use the ID that another tool returned, not a name or a path.",
    });
  }
  return new GraphToolError({ message: `Microsoft Graph returned HTTP ${status}${detail ? `: ${detail}` : ""}.` });
}
