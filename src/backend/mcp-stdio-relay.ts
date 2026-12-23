import { spawn } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { isAbsolute } from "node:path";
import { pathToFileURL } from "node:url";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import { ReadBuffer, serializeMessage } from "@modelcontextprotocol/sdk/shared/stdio.js";
import {
  CallToolResultSchema,
  ErrorCode,
  isJSONRPCErrorResponse,
  isJSONRPCNotification,
  isJSONRPCRequest,
  isJSONRPCResultResponse,
  type JSONRPCErrorResponse,
  type JSONRPCRequest,
  type JSONRPCResultResponse,
  type RequestId,
} from "@modelcontextprotocol/sdk/types.js";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { cliSpawnTarget } from "./cli";
import {
  boundedError,
  MCP_STDIO_PROBE_TIMEOUT_MS,
  MCP_TOOL_CALL_TIMEOUT_MS,
  type McpToolArguments,
  type McpToolCallResult,
} from "./mcp-probe";
import type { SpawnTarget } from "./process-confinement";
import { type ProcessLaunch, type StreamedProcess, stopUnspawned } from "./process-launch";
import { getRecord, isRecord } from "./protocol";
import { type ProviderClientOperationError, providerCall, providerFailure } from "./provider-client-effects";
import { endProcessGroupOnExit, PROVIDER_PROCESS_GROUP, withParentDeathSignal } from "./provider-process-group";
import { stopWindowsProcessTree } from "./windows-process-tree";

export interface StdioMcpLaunch {
  command: string;
  args: readonly string[];
  env: Record<string, string>;
  cwd: string;
  workspaceRoots?: readonly string[] | undefined;
  onStartAbandoned?: () => void;
  launchProcess?: ProcessLaunch | undefined;
}

export type RelayedMcpToolOutcome = { result: McpToolCallResult } | { error: string };

export interface StdioMcpRelay {
  url: string;
  token: string;
  close: () => Effect.Effect<void, ProviderClientOperationError>;
  callTool: (name: string, args: McpToolArguments) => Effect.Effect<RelayedMcpToolOutcome | null>;
}

type OwnAnswer = (answer: JSONRPCResultResponse | JSONRPCErrorResponse | null) => void;

type ServerAnswer = JSONRPCResultResponse | JSONRPCErrorResponse;

interface Handshake {
  request: RequestId;
  reply: RequestId;
  client: string;
  supportsRoots: boolean;
  answer: ServerAnswer | null;
}

class RelayTransport extends StreamableHTTPServerTransport {
  readonly #eventStreams = new Set<ServerResponse>();
  readonly forwardedRoots = new Map<RequestId, { call: RequestId | null; fallback: () => void }>();

  trackStream(response: ServerResponse): void {
    this.#eventStreams.add(response);
    response.once("close", () => {
      this.#eventStreams.delete(response);
      if (response.statusCode !== 200 || this.hasEventStream) return;
      for (const { fallback } of this.forwardedRoots.values()) fallback();
      this.forwardedRoots.clear();
    });
  }

  get hasEventStream(): boolean {
    for (const response of this.#eventStreams) {
      if (response.headersSent && response.statusCode === 200 && !response.destroyed && !response.writableEnded)
        return true;
    }
    return false;
  }
}

interface ServerOutput {
  transport: RelayTransport | null;
  pending: Map<RequestId, string>;
  own: Map<RequestId, OwnAnswer>;
  handshake: Handshake | null;
  kept: boolean;
  startSettled: boolean;
  ended: boolean;
}

interface ServerProcess {
  readonly child: StreamedProcess;
  readonly forceStop: () => void;
}

interface RunningServer {
  child: StreamedProcess;
  server: ServerProcess;
  initialized: boolean;
  output: ServerOutput;
  keptUntil: ReturnType<typeof setTimeout> | null;
}

const STOP_GRACE_MS = 2_000;

const OUTPUT_DRAIN_MS = 1_000;

export const startStdioMcpRelay = Effect.fn("StdioMcpRelay.start")(function* (launch: StdioMcpLaunch) {
  const token = randomBytes(32).toString("base64url");
  const expected = Buffer.from(`Bearer ${token}`);
  const transports = new Set<RelayTransport>();
  const sessions = new Map<string, RelayTransport>();
  const children = new Set<ServerProcess>();
  const running: RunningServer[] = [];
  let starting: RunningServer | null = null;
  let closing = false;

  const authorized = (request: IncomingMessage) => {
    const header = Buffer.from(request.headers.authorization ?? "");
    return header.length === expected.length && timingSafeEqual(header, expected);
  };

  const launchServer = (transport: RelayTransport) => {
    const output: ServerOutput = {
      transport,
      pending: new Map(),
      own: new Map(),
      handshake: null,
      kept: false,
      startSettled: false,
      ended: false,
    };
    const server = startServer(launch, output);
    const { child } = server;
    const entry: RunningServer = { child, server, initialized: false, output, keptUntil: null };
    const forget = () => {
      children.delete(server);
      if (entry.keptUntil) clearTimeout(entry.keptUntil);
      if (starting === entry) starting = null;
      const index = running.indexOf(entry);
      if (index >= 0) running.splice(index, 1);
    };
    children.add(server);
    running.push(entry);
    child.once("exit", forget);
    child.once("error", forget);
    return entry;
  };

  const adoptStartingServer = (transport: RelayTransport, request: JSONRPCRequest) => {
    const entry = starting;
    const handshake = entry?.output.handshake;
    if (!entry || !handshake || handshake.client !== handshakeClient(request)) return null;
    starting = null;
    if (handshake.answer && isJSONRPCErrorResponse(handshake.answer)) {
      void stopServer(entry.server);
      return null;
    }
    entry.output.transport = transport;
    handshake.reply = request.id;
    if (handshake.answer) void transport.send({ ...handshake.answer, id: request.id }).catch(() => undefined);
    else entry.output.pending.set(request.id, request.method);
    return entry;
  };

  const keepStarting = (entry: RunningServer) => {
    const handshake = entry.output.handshake;
    if (starting || !handshake || !running.includes(entry)) return false;
    if (handshake.answer && isJSONRPCErrorResponse(handshake.answer)) return false;
    entry.output.transport = null;
    entry.output.pending.clear();
    entry.output.kept = true;
    starting = entry;
    entry.keptUntil ??= setTimeout(() => giveUpUnansweredStart(entry), MCP_STDIO_PROBE_TIMEOUT_MS);
    return true;
  };

  const giveUpUnansweredStart = (entry: RunningServer) => {
    if (closing || entry.output.handshake?.answer) return;
    if (starting === entry) starting = null;
    reportFailedStart(launch, entry.output);
    void stopServer(entry.server);
  };

  const open = (response: ServerResponse) => {
    let live: RunningServer | null = null;
    let abandoned = false;
    let closed = false;
    const transport = new RelayTransport({
      sessionIdGenerator: () => randomBytes(16).toString("hex"),
      onsessioninitialized: (id) => {
        sessions.set(id, transport);
      },
    });
    transports.add(transport);
    transport.onmessage = (message) => {
      const initialize = isJSONRPCRequest(message) && message.method === "initialize" ? message : null;
      if (!live && initialize) {
        live = adoptStartingServer(transport, initialize);
        if (live) return;
      }
      live ??= launchServer(transport);
      const output = live.output;
      if (isJSONRPCRequest(message)) output.pending.set(message.id, message.method);
      if (isJSONRPCNotification(message) && message.method === "notifications/cancelled") {
        const requestId = isRecord(message.params) ? message.params.requestId : null;
        if (typeof requestId === "string" || typeof requestId === "number") {
          output.pending.delete(requestId);
          for (const [rootId, forwarded] of transport.forwardedRoots) {
            if (forwarded.call === requestId) {
              transport.forwardedRoots.delete(rootId);
              forwarded.fallback();
            }
          }
        }
      }
      if ((isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) && message.id !== undefined)
        transport.forwardedRoots.delete(message.id);
      if (initialize && !output.handshake)
        output.handshake = {
          request: initialize.id,
          reply: initialize.id,
          client: handshakeClient(initialize),
          supportsRoots: getRecord(getRecord(initialize.params, "capabilities"), "roots") !== null,
          answer: null,
        };
      if (isJSONRPCNotification(message) && message.method === "notifications/initialized") live.initialized = true;
      live.child.stdin?.write(serializeMessage(message));
    };
    const settleAbandonedStart = (entry: RunningServer) => {
      if (keepStarting(entry)) return;
      entry.output.kept = true;
      reportFailedStart(launch, entry.output);
      entry.output.startSettled = true;
      void stopServer(entry.server);
    };
    transport.onclose = () => {
      closed = true;
      transports.delete(transport);
      if (transport.sessionId) sessions.delete(transport.sessionId);
      if (!live || live.output.transport !== transport) return;
      if (abandoned) return settleAbandonedStart(live);
      if (live.output.ended) return;
      live.output.startSettled = true;
      void stopServer(live.server);
    };
    response.once("close", () => {
      if (response.writableFinished || closing) return;
      abandoned = true;
      if (!closed) {
        void transport.close().catch(() => undefined);
        return;
      }
      if (live && live.output.transport === transport && !live.output.startSettled) settleAbandonedStart(live);
    });
    return transport;
  };

  const handle = (request: IncomingMessage, response: ServerResponse) => {
    if (!authorized(request)) {
      response.writeHead(401).end();
      return;
    }
    const id = request.headers["mcp-session-id"];
    const existing = typeof id === "string" ? sessions.get(id) : undefined;
    if (typeof id === "string" && !existing) {
      response.writeHead(404, { "content-type": "application/json" });
      response.end(JSON.stringify({ jsonrpc: "2.0", id: null, error: { code: -32001, message: "Session not found" } }));
      return;
    }
    const transport = existing ?? open(response);
    if (launch.workspaceRoots && request.method === "GET") {
      transport.trackStream(response);
    }
    void transport
      .handleRequest(request, response)
      .catch(() => {
        if (!response.headersSent) response.writeHead(500).end();
      })
      .finally(() => {
        if (!existing && !transport.sessionId) void transport.close();
      });
  };

  const callTool = (name: string, args: McpToolArguments) =>
    Effect.callback<RelayedMcpToolOutcome | null>((resume, signal) => {
      const target = running.findLast((entry) => entry.initialized && entry.child.stdin?.writable === true);
      if (closing || !target) return resume(Effect.succeed(null));
      const id = `openbot-${randomBytes(12).toString("hex")}`;
      const forget = () => {
        return target.output.own.delete(id);
      };
      target.output.own.set(id, (answer) => {
        forget();
        resume(Effect.succeed(relayedOutcome(answer)));
      });
      target.child.stdin?.write(
        serializeMessage({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }),
      );
      signal.addEventListener("abort", () => {
        if (!forget()) return;
        target.child.stdin?.write(
          serializeMessage({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: id } }),
        );
      });
    }).pipe(
      Effect.timeoutOrElse({
        duration: MCP_TOOL_CALL_TIMEOUT_MS,
        orElse: () =>
          Effect.succeed({
            error: sourceText("error.backend.mcpServerNoAnswer", { seconds: MCP_TOOL_CALL_TIMEOUT_MS / 1000 }),
          }),
      }),
    );

  const server = createServer(handle);
  yield* providerCall(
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
  if (!address || typeof address === "string") {
    server.close();
    return yield* Effect.fail(providerFailure(new Error("The MCP server relay has no port.")));
  }
  return {
    url: `http://127.0.0.1:${address.port}/mcp`,
    token,
    close: () =>
      providerCall(async () => {
        closing = true;
        for (const entry of running) entry.output.startSettled = true;
        const closed = new Promise<void>((resolve) => server.close(() => resolve()));
        server.closeAllConnections();
        await Promise.all([...transports].map((transport) => transport.close().catch(() => undefined)));
        await Promise.all([...children].map(stopServer));
        await closed;
      }),
    callTool,
  } satisfies StdioMcpRelay;
});

function relayedOutcome(answer: JSONRPCResultResponse | JSONRPCErrorResponse | null): RelayedMcpToolOutcome {
  if (answer === null) return { error: sourceText("error.backend.mcpServerStoppedDuringCall") };
  if (!isJSONRPCResultResponse(answer)) return { error: boundedError(answer.error.message) };
  const decoded = CallToolResultSchema.safeParse(answer.result);
  return decoded.success ? { result: decoded.data } : { error: boundedError(decoded.error.message) };
}

function reportFailedStart(launch: StdioMcpLaunch, output: ServerOutput): void {
  const answer = output.handshake?.answer;
  if (!output.kept || output.startSettled || (answer && isJSONRPCResultResponse(answer))) return;
  output.startSettled = true;
  launch.onStartAbandoned?.();
}

function handshakeClient(request: JSONRPCRequest): string {
  return JSON.stringify([request.params?.protocolVersion, request.params?.capabilities]);
}

function spawnServer(launch: StdioMcpLaunch, target: SpawnTarget): ServerProcess {
  const launchProcess = launch.launchProcess;
  if (launchProcess) {
    const child = launchProcess({
      command: target.command,
      args: target.args,
      ...(launch.cwd ? { cwd: launch.cwd } : {}),
      env: launch.env,
      windowsVerbatimArguments: target.windowsVerbatimArguments,
    });
    return { child, forceStop: () => child.kill("SIGKILL") };
  }
  const parentDeathTarget = withParentDeathSignal(target.command, target.args, { cwd: launch.cwd, env: launch.env });
  const child = spawn(parentDeathTarget.command, parentDeathTarget.args, {
    ...(launch.cwd ? { cwd: launch.cwd } : {}),
    env: launch.env,
    stdio: ["pipe", "pipe", "pipe"],
    detached: PROVIDER_PROCESS_GROUP,
    windowsVerbatimArguments: target.windowsVerbatimArguments,
    windowsHide: true,
  });
  endProcessGroupOnExit(child);
  const pid = child.pid;
  return {
    child,
    forceStop: () => {
      if (pid === undefined) return;
      try {
        process.kill(PROVIDER_PROCESS_GROUP ? -pid : pid, "SIGKILL");
      } catch {}
    },
  };
}

function startServer(launch: StdioMcpLaunch, output: ServerOutput): ServerProcess {
  const server = spawnServer(launch, cliSpawnTarget(launch.command, launch.args));
  const { child } = server;
  child.stderr.resume();
  const buffer = new ReadBuffer();
  const roots = launch.workspaceRoots
    ?.filter((path) => isAbsolute(path))
    .map((path) => ({ uri: pathToFileURL(path).href }));
  const refuseRoots = (request: JSONRPCRequest) => {
    child.stdin?.write(
      serializeMessage({
        jsonrpc: "2.0",
        id: request.id,
        error: { code: ErrorCode.MethodNotFound, message: "Method not found" },
      }),
    );
  };
  const forwardRoots = (request: JSONRPCRequest, call: RequestId | null = null) => {
    const { transport } = output;
    if (!transport) return refuseRoots(request);
    transport.forwardedRoots.set(request.id, { call, fallback: () => answerRoots(request) });
    void transport.send(request).catch(() => {
      if (transport.forwardedRoots.delete(request.id)) refuseRoots(request);
    });
  };
  const answerRoots = (request: JSONRPCRequest) => {
    const { transport, own, pending } = output;
    if (own.size > 0 && pending.size === 0 && roots) {
      child.stdin?.write(serializeMessage({ jsonrpc: "2.0", id: request.id, result: { roots } }));
      return;
    }
    if (own.size === 0 && transport && output.handshake?.supportsRoots && pending.size === 1) {
      const [call] = pending;
      if (call?.[1] === "tools/call") {
        void transport.send(request, { relatedRequestId: call[0] }).catch(() => refuseRoots(request));
        return;
      }
    }
    refuseRoots(request);
  };
  const end = () => {
    reportFailedStart(launch, output);
    for (const answer of [...output.own.values()]) answer(null);
    const { transport, pending } = output;
    const ids = [...pending.keys()];
    pending.clear();
    if (!transport) return;
    const message = sourceText("error.backend.mcpServerStoppedDuringCall");
    const answers = ids.map((id) =>
      transport.send({ jsonrpc: "2.0", id, error: { code: ErrorCode.InternalError, message } }).catch(() => undefined),
    );
    void Promise.all(answers)
      .then(() => transport.close())
      .catch(() => undefined);
  };
  child.stdout?.on("data", (chunk: Buffer) => {
    try {
      buffer.append(chunk);
    } catch {
      end();
      return;
    }
    for (;;) {
      let message: ReturnType<ReadBuffer["readMessage"]>;
      try {
        message = buffer.readMessage();
      } catch {
        continue;
      }
      if (!message) break;
      if (roots && isJSONRPCRequest(message) && message.method === "roots/list") {
        const request = message;
        if (!output.transport?.hasEventStream) {
          answerRoots(request);
          continue;
        }
        const [call] = output.pending;
        const relatedCall =
          output.handshake?.supportsRoots && output.pending.size === 1 && call?.[1] === "tools/call" ? call[0] : null;
        if (output.handshake?.supportsRoots) forwardRoots(request, relatedCall);
        else answerRoots(request);
        continue;
      }
      if ((isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) && message.id !== undefined) {
        const ownAnswer = output.own.get(message.id);
        if (ownAnswer) {
          ownAnswer(message);
          continue;
        }
        output.pending.delete(message.id);
        for (const [rootId, forwarded] of output.transport?.forwardedRoots ?? []) {
          if (forwarded.call === message.id) output.transport?.forwardedRoots.delete(rootId);
        }
        const handshake = output.handshake;
        if (handshake && !handshake.answer && message.id === handshake.request) {
          handshake.answer = message;
          if (isJSONRPCErrorResponse(message)) reportFailedStart(launch, output);
          output.pending.delete(handshake.reply);
          void output.transport?.send({ ...message, id: handshake.reply }).catch(() => undefined);
          continue;
        }
      }
      void output.transport?.send(message).catch(() => undefined);
    }
  });
  child.stdin?.on("error", () => undefined);
  const exited = () => {
    output.ended = true;
    end();
  };
  child.once("error", exited);
  child.once("exit", () => {
    const stdout = child.stdout;
    if (!stdout || stdout.readableEnded || stdout.destroyed) return exited();
    const drained = () => {
      clearTimeout(limit);
      exited();
    };
    const limit = setTimeout(drained, OUTPUT_DRAIN_MS);
    stdout.once("end", drained);
    stdout.once("close", drained);
  });
  return server;
}

function stopServer({ child, forceStop }: ServerProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve();
  if (process.platform === "win32") return Effect.runPromise(stopWindowsServerTree(child));
  return new Promise((resolve) => {
    const kill = setTimeout(forceStop, STOP_GRACE_MS);
    const stopped = () => {
      clearTimeout(kill);
      child.off("exit", stopped);
      child.off("error", stopped);
      resolve();
    };
    child.once("exit", stopped);
    child.once("error", stopped);
    child.stdin.end();
    if (!child.kill("SIGTERM")) stopped();
  });
}

const stopWindowsServerTree = (child: StreamedProcess): Effect.Effect<void> =>
  stopUnspawned(child) ? Effect.void : stopWindowsProcessTree(child).pipe(Effect.ignore);
