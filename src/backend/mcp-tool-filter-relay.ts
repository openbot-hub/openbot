import { randomBytes } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { buffer } from "node:stream/consumers";
import { type DynamicRecord, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { createOpenBotLogger, registerSecretValue, toLogValue } from "@openbot/logging";
import { Effect } from "effect";
import { runCauseEffect } from "./effect-boundary";
import { McpOperationError, mcpCall } from "./mcp-effects";
import {
  allowedHost,
  authorized,
  copyMcpRequestHeaders,
  forwardedHeaders,
  pipeBody,
  refuse,
  sendToMcpServer,
} from "./mcp-oauth-proxy";
import type { AcpMcpServer, McpToolFilter } from "./mcp-provider-shapes";
import {
  asksForToolCall,
  asksForToolsList,
  boundedAnswerRewriter,
  firstToolsListIds,
  hasFirstToolsListId,
  McpResultPages,
  pageReadRequest,
  toolCallOverflowTarget,
  withBoundedTools,
} from "./mcp-result-pages";
import { withResultAsText } from "./mcp-result-text";

type HttpMcpServer = Extract<AcpMcpServer, { type: "http" }>;

interface McpHttpRelayOptions {
  readonly ownsPageTool?: boolean | undefined;
  readonly resultsAsText?: boolean | undefined;
}

const logger = createOpenBotLogger("mcp-tool-filter-relay");

export const startMcpToolFilterRelay = Effect.fn("McpToolFilterRelay.start")(function* (
  target: HttpMcpServer,
  accepts?: McpToolFilter["accepts"],
  options?: McpHttpRelayOptions,
) {
  const bearer = randomBytes(32).toString("base64url");
  registerSecretValue(bearer);
  const pages = new McpResultPages();
  const ownsPageTool = options?.ownsPageTool === true;
  const resultsAsText = options?.resultsAsText === true;

  const answer = Effect.fnUntraced(function* (request: IncomingMessage, response: ServerResponse) {
    if (!allowedHost(request.headers.host, request.socket.localPort ?? 0) || !authorized(request, bearer))
      return refuse(response, 403);
    const method = request.method ?? "";
    if (method !== "POST" && method !== "GET" && method !== "DELETE") return refuse(response, 405);
    const sessionHeader = request.headers["mcp-session-id"];
    const scope = typeof sessionHeader === "string" && sessionHeader.length > 0 ? sessionHeader : "relay";
    if (method === "DELETE") pages.clear(scope);
    const controller = new AbortController();
    response.once("close", () => controller.abort());
    const body = method === "POST" ? yield* mcpCall(() => buffer(request)) : null;
    const pageRead = method === "POST" ? pageReadRequest(body) : null;
    if (pageRead && (ownsPageTool || pages.hasCursor(pageRead.cursor, scope))) {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify({ jsonrpc: "2.0", id: pageRead.id, result: pages.read(pageRead.cursor, scope) }));
      return;
    }
    const headers = new Headers(target.headers.map(({ name, value }): [string, string] => [name, value]));
    copyMcpRequestHeaders(headers, request.headers);
    const upstream = yield* sendToMcpServer(target.url, headers, method, body, controller, undefined, ownsPageTool);
    response.writeHead(upstream.status, forwardedHeaders(upstream));
    response.flushHeaders();
    const stream = upstream.body ?? new Blob().stream();
    const listsTools = method === "GET" || asksForToolsList(body);
    const firstToolsPages = method === "POST" && listsTools ? firstToolsListIds(body) : null;
    const callsTool = method === "GET" || asksForToolCall(body);
    const rewriter =
      listsTools || callsTool
        ? boundedAnswerRewriter(
            upstream.headers.get("content-type"),
            (message) => {
              const filtered = listsTools
                ? withBoundedTools(
                    accepts ? withAcceptedTools(message, accepts) : message,
                    firstToolsPages !== null && hasFirstToolsListId(message, firstToolsPages),
                  )
                : message;
              if (!callsTool) return filtered;
              const normalized = resultsAsText ? withResultAsText(filtered) : filtered;
              return pages.boundMessage(normalized, scope);
            },
            toolCallOverflowTarget(body),
          )
        : null;
    yield* mcpCall(() => pipeBody(stream, response, controller.signal, rewriter));
  });

  const server = createServer((request, response) => {
    void runCauseEffect(
      answer(request, response).pipe(
        Effect.catch((error) =>
          Effect.sync(() => {
            if (response.destroyed) return;
            logger.warn("An MCP request ended before its answer was complete.", { cause: toLogValue(error.cause) });
            if (response.headersSent) response.destroy();
            else refuse(response, 502);
          }),
        ),
      ),
    );
  });
  yield* mcpCall(
    () =>
      new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", () => {
          server.off("error", reject);
          resolve();
        });
      }),
  );
  const address = server.address();
  if (!address || isString(address)) {
    server.close();
    return yield* new McpOperationError({ cause: new Error("The MCP tool filter has no loopback port.") });
  }
  const relayed: HttpMcpServer = {
    type: "http",
    name: target.name,
    url: `http://127.0.0.1:${address.port}/mcp`,
    headers: [{ name: "Authorization", value: `Bearer ${bearer}` }],
  };
  const close = Effect.callback<void>((resume) => {
    pages.clearAll();
    server.close(() => resume(Effect.void));
    server.closeAllConnections();
  });
  return { server: relayed, close };
});

function withAcceptedTools(message: DynamicRecord, accepts: McpToolFilter["accepts"]): DynamicRecord {
  const { result } = message;
  if (!isDynamicRecord(result) || !Array.isArray(result.tools)) return message;
  const tools = result.tools.filter(
    (tool: unknown) => !isDynamicRecord(tool) || !isString(tool.name) || accepts(tool.name, tool.inputSchema, tool),
  );
  return tools.length === result.tools.length ? message : { ...message, result: { ...result, tools } };
}
