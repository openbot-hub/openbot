import { spawn } from "node:child_process";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { createServer, type IncomingMessage, type RequestListener, type ServerResponse } from "node:http";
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
import { Effect, Exit } from "effect";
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
import {
  type ProviderClientOperationError,
  providerCall,
  providerFailure,
  providerSync,
} from "./provider-client-effects";
import { endProcessGroupOnExit, PROVIDER_PROCESS_GROUP, withParentDeathSignal } from "./provider-process-group";
import { stopWindowsProcessTree } from "./windows-process-tree";

export interface StdioMcpLaunch {
  command: string;
  args: readonly string[];
  env: Record<string, string>;
  cwd: string;
  onStartAbandoned?: () => void;
  launchProcess?: ProcessLaunch | undefined;
}

export interface McpRelayAddress {
  readonly url: string;
  readonly token: string;
  serve(listener: RequestListener): void;
  release(): void;
}

export type RelayedMcpToolOutcome = { result: McpToolCallResult } | { error: string };

export interface StdioMcpRelay {
  url: string;
  token: string;
  close: () => Effect.Effect<void, ProviderClientOperationError>;
  callTool: (name: string, args: McpToolArguments) => Effect.Effect<RelayedMcpToolOutcome | null>;
}

export interface KeptStdioMcpRelay extends StdioMcpRelay {
  sleep: () => Effect.Effect<void> | null;
  wake: (launch: StdioMcpLaunch) => Effect.Effect<boolean>;
  endSession: () => void;
}

interface McpToolListing {
  readonly client: JSONRPCRequest["params"];
  readonly digest: string;
}

interface RelaySession {
  readonly transport: StreamableHTTPServerTransport;
  live: RunningServer | null;
}

type OwnAnswer = (answer: JSONRPCResultResponse | JSONRPCErrorResponse | null) => void;

type ServerAnswer = JSONRPCResultResponse | JSONRPCErrorResponse;

interface Handshake {
  request: RequestId;
  reply: RequestId;
  client: string;
  params: JSONRPCRequest["params"];
  answer: ServerAnswer | null;
}

interface ServerOutput {
  transport: StreamableHTTPServerTransport | null;
  pending: Set<RequestId>;
  listing: Set<RequestId>;
  toolPages: unknown[];
  onListed: (listing: McpToolListing) => void;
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

const LIST_AGAIN_LIMIT_MS = 30_000;

function stdioMcpRelay(firstLaunch: StdioMcpLaunch, token: string) {
  const expected = Buffer.from(`Bearer ${token}`);
  const transports = new Map<StreamableHTTPServerTransport, RelaySession>();
  const sessions = new Map<string, StreamableHTTPServerTransport>();
  const children = new Set<ServerProcess>();
  const running: RunningServer[] = [];
  let starting: RunningServer | null = null;
  let closing = false;
  let launch = firstLaunch;
  let listed: McpToolListing | null = null;
  let asleep = false;
  let sleeping: RelaySession | null = null;

  const authorized = (request: IncomingMessage) => {
    const header = Buffer.from(request.headers.authorization ?? "");
    return header.length === expected.length && timingSafeEqual(header, expected);
  };

  const launchServer = (transport: StreamableHTTPServerTransport | null) => {
    listed = null;
    const output = serverOutput(transport, (listing) => {
      listed = listing;
    });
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

  const adoptStartingServer = (transport: StreamableHTTPServerTransport, request: JSONRPCRequest) => {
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
    else entry.output.pending.add(request.id);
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
    let abandoned = false;
    let closed = false;
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: () => randomBytes(16).toString("hex"),
      onsessioninitialized: (id) => {
        sessions.set(id, transport);
      },
    });
    const session: RelaySession = { transport, live: null };
    transports.set(transport, session);
    transport.onmessage = (message) => {
      const initialize = isJSONRPCRequest(message) && message.method === "initialize" ? message : null;
      if (!session.live && initialize) {
        session.live = adoptStartingServer(transport, initialize);
        if (session.live) return;
      }
      session.live ??= launchServer(transport);
      const { live } = session;
      const { output } = live;
      if (isJSONRPCRequest(message)) {
        output.pending.add(message.id);
        if (message.method === "tools/list") {
          if (message.params?.cursor === undefined) output.toolPages = [];
          output.listing.add(message.id);
        }
      }
      if (initialize && !output.handshake)
        output.handshake = {
          request: initialize.id,
          reply: initialize.id,
          client: handshakeClient(initialize),
          params: initialize.params,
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
      if (sleeping === session) sleeping = null;
      const { live } = session;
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
      const { live } = session;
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
    if (asleep && (!existing || request.method === "POST")) {
      response.writeHead(existing ? 503 : 401).end();
      return;
    }
    const transport = existing ?? open(response);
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
    Effect.suspend(() => {
      const target = running.findLast((entry) => entry.initialized && entry.child.stdin?.writable === true);
      if (closing || !target) return Effect.succeed(null);
      return askServer(target, "tools/call", { name, arguments: args }).pipe(Effect.map(relayedOutcome));
    }).pipe(
      Effect.timeoutOrElse({
        duration: MCP_TOOL_CALL_TIMEOUT_MS,
        orElse: () =>
          Effect.succeed({
            error: sourceText("error.backend.mcpServerNoAnswer", { seconds: MCP_TOOL_CALL_TIMEOUT_MS / 1000 }),
          }),
      }),
    );

  const stopServers = async (kept: RelaySession | null = null) => {
    for (const entry of running) entry.output.startSettled = true;
    const closed = [...transports.keys()].filter((transport) => transport !== kept?.transport);
    await Promise.all(closed.map((transport) => transport.close().catch(() => undefined)));
    await Promise.all([...children].map(stopServer));
  };

  const sleep = () => {
    if (closing || !listed) return null;
    asleep = true;
    const last = running.findLast(({ initialized, output }) => initialized && output.transport && !output.ended);
    sleeping = (last?.output.transport && transports.get(last.output.transport)) ?? null;
    if (last && sleeping) {
      void refusePending(last.output);
      last.output.transport = null;
      sleeping.live = null;
    }
    return Effect.promise(() => stopServers(sleeping));
  };

  const attachSession = (entry: RunningServer): RelaySession | null => {
    const session = sleeping;
    sleeping = null;
    asleep = false;
    if (session) {
      entry.output.transport = session.transport;
      entry.initialized = true;
      session.live = entry;
    }
    return session;
  };

  const detachSession = (entry: RunningServer, session: RelaySession | null) => {
    asleep = true;
    entry.output.transport = null;
    if (!session || !transports.has(session.transport)) return;
    session.live = null;
    sleeping = session;
  };

  const wake = (next: StdioMcpLaunch) =>
    Effect.suspend(() => {
      const before = listed;
      if (closing || !before) return Effect.succeed(false);
      launch = next;
      return Effect.acquireUseRelease(
        providerSync(() => {
          const entry = launchServer(null);
          return { entry, session: attachSession(entry) };
        }),
        ({ entry }) =>
          listToolsAgain(entry, before.client).pipe(
            Effect.map((answered) => answered && listed?.digest === before.digest),
          ),
        ({ entry, session }, done) =>
          Effect.suspend(() => {
            const same = Exit.isSuccess(done) && done.value;
            if (same && entry.output.transport) return Effect.void;
            if (!same) {
              listed = before;
              detachSession(entry, session);
            }
            return Effect.promise(() => stopServer(entry.server));
          }),
      ).pipe(
        Effect.timeoutOrElse({ duration: LIST_AGAIN_LIMIT_MS, orElse: () => Effect.succeed(false) }),
        Effect.orElseSucceed(() => false),
      );
    });

  const endSession = () => {
    void sleeping?.transport.close().catch(() => undefined);
  };

  const stop = () => {
    closing = true;
    return stopServers();
  };

  return { handle, callTool, sleep, wake, endSession, stop };
}

export const startStdioMcpRelay = Effect.fn("StdioMcpRelay.start")(function* (launch: StdioMcpLaunch) {
  const token = randomBytes(32).toString("base64url");
  const relay = stdioMcpRelay(launch, token);
  const server = createServer(relay.handle);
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
        const stopped = relay.stop();
        const closed = new Promise<void>((resolve) => server.close(() => resolve()));
        server.closeAllConnections();
        await stopped;
        await closed;
      }),
    callTool: relay.callTool,
  } satisfies StdioMcpRelay;
});

export function startKeptStdioMcpRelay(launch: StdioMcpLaunch, address: McpRelayAddress): KeptStdioMcpRelay {
  const { handle, stop, ...relay } = stdioMcpRelay(launch, address.token);
  address.serve(handle);
  return {
    ...relay,
    url: address.url,
    token: address.token,
    close: () =>
      providerCall(() => {
        address.release();
        return stop();
      }),
  };
}

const listToolsAgain = Effect.fn("StdioMcpRelay.listToolsAgain")(function* (
  server: RunningServer,
  client: McpToolListing["client"],
) {
  const { output } = server;
  const answer = yield* askServer(server, "initialize", client);
  if (!answer || !isJSONRPCResultResponse(answer)) return false;
  output.handshake = { request: answer.id, reply: answer.id, client: "", params: client, answer };
  server.child.stdin?.write(serializeMessage({ jsonrpc: "2.0", method: "notifications/initialized" }));
  let cursor: string | undefined;
  do {
    const page = yield* askServer(server, "tools/list", cursor === undefined ? undefined : { cursor });
    if (!page || !isJSONRPCResultResponse(page)) return false;
    cursor = saveToolPage(output, page);
  } while (cursor !== undefined);
  return true;
});

function askServer(
  { child, output }: Pick<RunningServer, "child" | "output">,
  method: string,
  params: JSONRPCRequest["params"],
): Effect.Effect<ServerAnswer | null> {
  return Effect.callback((resume, signal) => {
    if (output.ended) return resume(Effect.succeed(null));
    const id = `openbot-${randomBytes(12).toString("hex")}`;
    output.own.set(id, (answer) => {
      output.own.delete(id);
      resume(Effect.succeed(answer));
    });
    child.stdin?.write(serializeMessage({ jsonrpc: "2.0", id, method, ...(params ? { params } : {}) }));
    signal.addEventListener("abort", () => {
      if (!output.own.delete(id)) return;
      child.stdin?.write(
        serializeMessage({ jsonrpc: "2.0", method: "notifications/cancelled", params: { requestId: id } }),
      );
    });
  });
}

function serverOutput(
  transport: StreamableHTTPServerTransport | null,
  onListed: ServerOutput["onListed"],
): ServerOutput {
  return {
    transport,
    pending: new Set(),
    listing: new Set(),
    toolPages: [],
    onListed,
    own: new Map(),
    handshake: null,
    kept: false,
    startSettled: false,
    ended: false,
  };
}

function saveToolPage(output: ServerOutput, { result }: JSONRPCResultResponse): string | undefined {
  output.toolPages.push(result.tools);
  if (typeof result.nextCursor === "string") return result.nextCursor;
  const { handshake } = output;
  if (!handshake?.answer || !isJSONRPCResultResponse(handshake.answer)) return undefined;
  const listed = JSON.stringify([handshake.answer.result, output.toolPages.flat()]);
  output.onListed({ client: handshake.params, digest: createHash("sha256").update(listed).digest("hex") });
  return undefined;
}

async function refusePending({ transport, pending }: ServerOutput): Promise<void> {
  const ids = [...pending];
  pending.clear();
  const message = sourceText("error.backend.mcpServerStoppedDuringCall");
  await Promise.all(
    ids.map((id) =>
      transport?.send({ jsonrpc: "2.0", id, error: { code: ErrorCode.InternalError, message } }).catch(() => undefined),
    ),
  );
}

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
  const end = () => {
    reportFailedStart(launch, output);
    for (const answer of [...output.own.values()]) answer(null);
    const { transport } = output;
    void refusePending(output)
      .then(() => transport?.close())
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
      if ((isJSONRPCResultResponse(message) || isJSONRPCErrorResponse(message)) && message.id !== undefined) {
        const ownAnswer = output.own.get(message.id);
        if (ownAnswer) {
          ownAnswer(message);
          continue;
        }
        output.pending.delete(message.id);
        if (output.listing.delete(message.id) && isJSONRPCResultResponse(message)) saveToolPage(output, message);
        const handshake = output.handshake;
        if (handshake && !handshake.answer && message.id === handshake.request) {
          handshake.answer = message;
          if (isJSONRPCErrorResponse(message)) reportFailedStart(launch, output);
          output.pending.delete(handshake.reply);
          void output.transport?.send({ ...message, id: handshake.reply }).catch(() => undefined);
          continue;
        }
      }
      if (!output.transport && output.own.size > 0 && isJSONRPCRequest(message)) {
        const error = { code: ErrorCode.MethodNotFound, message: "Method not found" };
        child.stdin?.write(serializeMessage({ jsonrpc: "2.0", id: message.id, error }));
        continue;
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
