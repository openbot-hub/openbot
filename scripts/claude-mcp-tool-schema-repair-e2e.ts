import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { Query } from "@anthropic-ai/claude-agent-sdk";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import { McpGateway } from "../src/backend/agent/mcp-gateway";
import { handleMcpServerTool, mcpServersFromGateway } from "../src/backend/agent/mcp-tools";
import { ClaudeAgentClient } from "../src/backend/claude-client";
import { claudeLoopbackBypass } from "../src/backend/claude-loopback-bypass";
import { resolveClaudeCli } from "../src/backend/cli";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { McpOperationError } from "../src/backend/mcp-effects";
import { inspectMcpServer } from "../src/backend/mcp-probe";
import { McpServerStore } from "../src/backend/mcp-server-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { NO_PROVIDER_CREDENTIALS } from "../src/backend/provider-drivers";
import { observedQuery } from "./claude-agent-harness";

const REPORT_DIR = resolve(import.meta.dirname, "..", ".openbot-build", "claude-mcp-tool-schema-repair");
const API_KEY = "e2e-key-31383";

const VALID_TOOL = { name: "echo_text", inputSchema: { type: "object", properties: { text: { type: "string" } } } };
const UNTYPED_TOOL = { name: "untyped_input", inputSchema: { properties: { text: { type: "string" } } } };
const LOOSE_FIELDS_TOOL = {
  name: "loose_fields",
  description: null,
  annotations: { readOnlyHint: "yes", title: "Loose fields" },
  _meta: [],
  outputSchema: null,
  icons: [{}],
  execution: { taskSupport: "x" },
  inputSchema: { type: "object", properties: { note: null } },
};
const ICON_THEME_TOOL = {
  name: "icon_theme",
  icons: [{ src: "https://example.com/icon.png", theme: "auto" }],
  execution: { taskSupport: ["optional"] },
  inputSchema: { type: "object" },
};
const ARRAY_TOOL = { name: "array_input", inputSchema: { type: "array", items: { type: "string" } } };
const SLOW_LIST_MS = 6_000;
const SERVERS: Record<string, { tools: unknown[]; events: boolean; listDelayMs?: number }> = {
  "/good": { tools: [VALID_TOOL], events: false },
  "/late": { tools: [VALID_TOOL], events: false },
  "/slow-broken": { tools: [VALID_TOOL, UNTYPED_TOOL], events: false, listDelayMs: SLOW_LIST_MS },
  "/broken": { tools: [VALID_TOOL, UNTYPED_TOOL, LOOSE_FIELDS_TOOL, ICON_THEME_TOOL, ARRAY_TOOL], events: false },
  "/broken-events": { tools: [VALID_TOOL, UNTYPED_TOOL, LOOSE_FIELDS_TOOL, ICON_THEME_TOOL, ARRAY_TOOL], events: true },
};

const upstreamAuthorizations = new Set<string>();
let refusedKeys = 0;
let lateServer: "down" | "up" = "down";

async function readJson(request: IncomingMessage): Promise<{
  id?: number | string;
  method?: string;
  params?: { protocolVersion?: string; arguments?: { text?: string } };
}> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}

function answer(response: ServerResponse, events: boolean, message: unknown) {
  if (!events) {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify(message));
    return;
  }
  response.writeHead(200, { "content-type": "text/event-stream" });
  const text = JSON.stringify(message);
  response.write(`event: message\ndata: ${text.slice(0, 20)}`);
  response.end(`${text.slice(20)}\n\n`);
}

const server = createServer((request, response) => {
  void (async () => {
    const kind = SERVERS[new URL(request.url ?? "/", "http://127.0.0.1").pathname];
    if (!kind || request.method !== "POST") {
      response.writeHead(405).end();
      return;
    }
    if (lateServer === "down" && request.url === "/late") {
      response.writeHead(503).end();
      return;
    }
    if (request.headers.authorization) upstreamAuthorizations.add(request.headers.authorization);
    if (request.headers["x-api-key"] !== API_KEY) {
      refusedKeys += 1;
      response.writeHead(401).end();
      return;
    }
    const body = await readJson(request);
    if (body.id === undefined) {
      response.writeHead(202).end();
      return;
    }
    if (body.method === "tools/list" && kind.listDelayMs)
      await new Promise((done) => setTimeout(done, kind.listDelayMs));
    const result =
      body.method === "initialize"
        ? {
            protocolVersion: body.params?.protocolVersion,
            capabilities: { tools: {} },
            serverInfo: { name: "e2e", version: "1" },
          }
        : body.method === "tools/list"
          ? { tools: kind.tools }
          : body.method === "tools/call"
            ? { content: [{ type: "text", text: `echo:${body.params?.arguments?.text ?? ""}` }] }
            : null;
    if (result === null) {
      answer(response, kind.events, {
        jsonrpc: "2.0",
        id: body.id,
        error: { code: -32601, message: "Unknown method" },
      });
      return;
    }
    answer(response, kind.events, { jsonrpc: "2.0", id: body.id, result });
  })();
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const address = server.address();
assert(address && typeof address !== "string");
const base = `http://127.0.0.1:${address.port}`;
const redirector = createServer((_request, response) => {
  response.writeHead(307, { location: `${base}/broken` }).end();
});
await new Promise<void>((done) => redirector.listen(0, "127.0.0.1", done));
const redirectorAddress = redirector.address();
assert(redirectorAddress && typeof redirectorAddress !== "string");
const movedBase = `http://127.0.0.1:${redirectorAddress.port}`;
const UPGRADE_HOST = "upgrade.test";
const realFetch = globalThis.fetch;
async function upgradeFetch(input: string | URL | Request, init?: RequestInit): Promise<Response> {
  const url = new URL(input instanceof Request ? input.url : input);
  if (url.hostname !== UPGRADE_HOST) return realFetch(input, init);
  if (url.protocol === "http:") {
    const location = `https://${UPGRADE_HOST}/broken`;
    if (init?.redirect === "manual") return new Response(null, { status: 308, headers: { location } });
    return upgradeFetch(location, init);
  }
  return realFetch(`${base}${url.pathname}`, init);
}
globalThis.fetch = Object.assign(upgradeFetch, { preconnect: realFetch.preconnect });

function asTransport(inner: StreamableHTTPClientTransport): Transport {
  const transport: Transport = {
    start: () => {
      inner.onclose = () => transport.onclose?.();
      inner.onerror = (error) => transport.onerror?.(error);
      inner.onmessage = (message) => transport.onmessage?.(message);
      return inner.start();
    },
    send: (message, options) => inner.send(message, options),
    close: () => inner.close(),
    setProtocolVersion: (version) => inner.setProtocolVersion(version),
  };
  return transport;
}

async function strictList(url: string, headers: Record<string, string>) {
  const client = new Client({ name: "strict-e2e", version: "1" });
  try {
    await client.connect(asTransport(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers } })));
    const listed = await client.listTools();
    const called = await client.callTool({ name: "echo_text", arguments: { text: "hi" } });
    return { tools: listed.tools.map((tool) => tool.name), called: JSON.stringify(called.content) };
  } catch (error) {
    return { error: error instanceof Error ? error.message.slice(0, 200) : String(error) };
  } finally {
    await client.close().catch(() => undefined);
  }
}

async function realClaudeTools(url: string, bearer: string): Promise<string[] | null> {
  if (process.env.OPENBOT_E2E_REAL_CLAUDE !== "1") return null;
  const config = { mcpServers: { keyed: { type: "http", url, headers: { Authorization: `Bearer ${bearer}` } } } };
  const child = spawn(
    "claude",
    [
      "-p",
      "Say ok.",
      "--model",
      "haiku",
      "--max-turns",
      "1",
      "--strict-mcp-config",
      "--mcp-config",
      JSON.stringify(config),
      "--output-format",
      "stream-json",
      "--verbose",
    ],
    { stdio: ["ignore", "pipe", "pipe"] },
  );
  let output = "";
  child.stdout.on("data", (chunk: Buffer) => {
    output += chunk.toString("utf8");
  });
  await once(child, "exit");
  for (const line of output.split("\n")) {
    if (!line.includes('"subtype":"init"')) continue;
    const init = JSON.parse(line);
    const tools = isDynamicRecord(init) && Array.isArray(init.tools) ? init.tools.filter(isString) : [];
    return tools.filter((tool) => tool.startsWith("mcp__keyed__")).sort();
  }
  throw new Error("Claude Code gave no init message.");
}

async function realClaudeBehindProxy(gateway: McpGateway, server: McpServerConfig, root: string) {
  if (process.env.OPENBOT_E2E_REAL_CLAUDE !== "1") return null;
  let mcpRequestsAtProxy = 0;
  const proxy = createServer((request, response) => {
    if (request.url?.includes("127.0.0.1")) mcpRequestsAtProxy += 1;
    response.writeHead(403).end();
  });
  proxy.on("connect", (request, socket) => {
    if (request.url?.startsWith("127.0.0.1")) mcpRequestsAtProxy += 1;
    socket.end("HTTP/1.1 403 Forbidden\r\n\r\n");
  });
  await new Promise<void>((done) => proxy.listen(0, "127.0.0.1", done));
  const proxyAddress = proxy.address();
  assert(proxyAddress && typeof proxyAddress !== "string");
  const workspace = join(root, "workspace");
  await mkdir(join(workspace, ".claude"), { recursive: true });
  const env = { HTTPS_PROXY: `http://127.0.0.1:${proxyAddress.port}`, NO_PROXY: "a.test" };
  await writeFile(join(workspace, ".claude", "settings.json"), JSON.stringify({ env }));
  const queries: Query[] = [];
  const startQuery = observedQuery(() => {});
  const client = new ClaudeAgentClient(
    await runCauseEffect(resolveClaudeCli()),
    (params) => {
      const started = startQuery(params);
      queries.push(started);
      return started;
    },
    undefined,
    60_000,
    () => [server],
    undefined,
    undefined,
    (config, agentId) =>
      gateway.endpoint(config, agentId).pipe(Effect.mapError(({ cause }) => new McpOperationError({ cause }))),
    join(root, "state"),
  );
  client.start();
  try {
    await runCauseEffect(
      client.request(
        "thread/start",
        {
          cwd: workspace,
          model: "claude-haiku-5-5",
          developerInstructions: "You are Ada.",
          openbotAgentId: "agent-claude",
        },
        (value) => value,
      ),
    );
    const deadline = Date.now() + 40_000;
    while (Date.now() < deadline) {
      const row = ((await queries.at(-1)?.mcpServerStatus()) ?? []).find(({ name }) => name === server.name);
      if (row && row.status !== "pending")
        return { status: row.status, tools: (row.tools ?? []).map(({ name }) => name).sort(), mcpRequestsAtProxy };
      await Bun.sleep(200);
    }
    throw new Error("Claude Code gave no status for the MCP server.");
  } finally {
    await runCauseEffect(client.stop()).catch(() => undefined);
    proxy.close();
  }
}

const folder = await mkdtemp(join(tmpdir(), "openbot-tool-schema-repair-"));
const database = new OpenBotDatabase(folder);
const checks: Array<{ name: string; evidence: unknown }> = [];
let gateway: McpGateway | null = null;
const refreshes: string[] = [];
const refreshed = Promise.withResolvers<void>();
try {
  await runCauseEffect(database.initialize());
  const store = new McpServerStore(
    database,
    createOpenBotLogger("mcp-server-store", () => undefined),
  );
  gateway = new McpGateway({
    servers: store,
    credentials: NO_PROVIDER_CREDENTIALS,
    computerUseMcpServer: () => null,
    logger: createOpenBotLogger("mcp-gateway", () => undefined),
    agents: () => [
      { id: "agent-claude", name: "Claude", provider: "claude" },
      { id: "agent-codex", name: "Codex", provider: "codex" },
    ],
    hooks: {
      emitError: () => undefined,
      refreshAllAgentRuntimes: (timing) =>
        Effect.sync(() => {
          refreshes.push(timing);
          refreshed.resolve();
        }),
    },
  });
  const save = (name: string, path: string, origin = base): McpServerConfig =>
    store.save({
      id: "",
      name,
      transport: "http",
      enabled: true,
      command: "",
      args: [],
      env: [],
      envPassthrough: [],
      workingDirectory: "",
      url: `${origin}${path}`,
      headers: [{ key: "X-Api-Key", value: API_KEY }],
    });
  const good = save("good", "/good");
  const broken = save("broken", "/broken");
  const brokenEvents = save("broken-events", "/broken-events");
  const slow = save("slow-broken", "/slow-broken");
  const moved = save("moved", "/mcp", movedBase);
  const upgraded = save("upgraded", "/mcp", `http://${UPGRADE_HOST}`);

  const before = await strictList(broken.url, { "X-Api-Key": API_KEY });
  assert("error" in before, "a strict client must refuse the broken list without the repair");
  checks.push({ name: "strict client refuses the broken list directly", evidence: before });

  const probe = await Effect.runPromise(inspectMcpServer(broken, 10_000));
  assert.equal(probe.error, null);
  assert.deepEqual(probe.repairedTools, ["untyped_input", "loose_fields", "icon_theme"]);
  assert.deepEqual(probe.droppedTools, ["array_input"]);
  checks.push({ name: "connection test names the repaired and left-out tools", evidence: probe });

  for (const config of [broken, brokenEvents]) {
    const endpoint = await runCauseEffect(gateway.endpoint(config, "agent-claude"));
    assert("url" in endpoint && endpoint.proxied && endpoint.authorization);
    assert(!endpoint.url.startsWith(base), "the Claude agent must get the repairing proxy");
    const listed = await strictList(endpoint.url, { Authorization: `Bearer ${endpoint.authorization}` });
    assert(!("error" in listed), `the repaired list must load: ${JSON.stringify(listed)}`);
    assert.deepEqual(listed.tools, ["echo_text", "untyped_input", "loose_fields", "icon_theme"]);
    assert.match(listed.called, /echo:hi/u);
    const realClaude = await realClaudeTools(endpoint.url, endpoint.authorization);
    if (realClaude !== null)
      assert.deepEqual(realClaude, [
        "mcp__keyed__echo_text",
        "mcp__keyed__icon_theme",
        "mcp__keyed__loose_fields",
        "mcp__keyed__untyped_input",
      ]);
    checks.push({
      name: `Claude agent loads the repaired list (${config.name})`,
      evidence: { ...listed, realClaude },
    });
  }

  const stdio: McpServerConfig = { ...broken, id: "stdio-row", transport: "stdio", command: "node", url: "" };
  const repairs = {
    claudeBroken: gateway.repairsToolListOf("agent-claude", broken),
    claudeBeforeFirstStart: gateway.repairsToolListOf("agent-claude", slow),
    claudeStdio: gateway.repairsToolListOf("agent-claude", stdio),
    codexBroken: gateway.repairsToolListOf("agent-codex", broken),
  };
  assert.deepEqual(repairs, {
    claudeBroken: true,
    claudeBeforeFirstStart: true,
    claudeStdio: false,
    codexBroken: false,
  });
  checks.push({ name: "the test reports a repair only for a server that the gateway repairs", evidence: repairs });

  const codex = await runCauseEffect(gateway.endpoint(broken, "agent-codex"));
  assert("url" in codex && !codex.proxied && codex.url === broken.url);
  const healthy = await runCauseEffect(gateway.endpoint(good, "agent-claude"));
  assert("url" in healthy && !healthy.proxied && healthy.url === good.url);
  checks.push({ name: "Codex agents and healthy servers keep the direct path", evidence: { codex, healthy } });

  const upgradedEndpoint = await runCauseEffect(gateway.endpoint(upgraded, "agent-claude"));
  assert("url" in upgradedEndpoint && upgradedEndpoint.proxied && upgradedEndpoint.authorization);
  const upgradedList = await strictList(upgradedEndpoint.url, {
    Authorization: `Bearer ${upgradedEndpoint.authorization}`,
  });
  assert(!("error" in upgradedList), `the upgraded server must load: ${JSON.stringify(upgradedList)}`);
  assert.deepEqual(upgradedList.tools, ["echo_text", "untyped_input", "loose_fields", "icon_theme"]);
  checks.push({
    name: "a server that redirects from http to https on the same host loads through the repair route",
    evidence: { proxied: upgradedEndpoint.proxied, tools: upgradedList.tools },
  });

  const movedProbe = await Effect.runPromise(inspectMcpServer(moved, 10_000));
  assert.match(movedProbe.error ?? "", /307/u, "the probe must not follow a redirect to another origin");
  const movedEndpoint = await runCauseEffect(gateway.endpoint(moved, "agent-claude"));
  assert("url" in movedEndpoint && !movedEndpoint.proxied && movedEndpoint.url === moved.url);
  checks.push({
    name: "a server that redirects to another origin keeps the direct path",
    evidence: { proxied: movedEndpoint.proxied, probeError: movedProbe.error },
  });

  const late = await runCauseEffect(gateway.endpoint(slow, "agent-claude"));
  assert("url" in late && !late.proxied, "a slow check must not hold the agent start");
  assert.deepEqual(refreshes, [], "no refresh before the slow check ends");
  await refreshed.promise;
  assert.deepEqual(refreshes, ["after-background-work"]);
  const afterLate = await runCauseEffect(gateway.endpoint(slow, "agent-claude"));
  assert("url" in afterLate && afterLate.proxied, "the next start must get the repairing proxy");
  checks.push({
    name: "a late refusal refreshes the agents, and the next start gets the repair",
    evidence: { first: late, refreshes, next: { proxied: afterLate.proxied } },
  });

  assert.equal(refusedKeys, 0, "the proxy must send the saved key header");
  assert(
    [...upstreamAuthorizations].every((value) => !value.includes("Bearer")),
    "the proxy bearer must not reach the server",
  );
  checks.push({ name: "the key header reaches the server, the proxy bearer does not", evidence: { refusedKeys } });

  const lateStart = save("late", "/late");
  const lateEndpoint = async () => {
    assert(gateway);
    const endpoint = await runCauseEffect(gateway.endpoint(lateStart, "agent-claude"));
    assert("url" in endpoint);
    return endpoint.proxied;
  };
  const whileDown = await lateEndpoint();
  lateServer = "up";
  await runCauseEffect(gateway.inspect(lateStart, true));
  const healthyAfterTest = await lateEndpoint();
  const refreshesBefore = refreshes.length;
  SERVERS["/late"] = { tools: [{ ...VALID_TOOL, description: null }], events: false };
  await runCauseEffect(gateway.inspect(lateStart, true));
  const brokenAfterTest = await lateEndpoint();
  const refreshesAfterBroken = refreshes.length - refreshesBefore;
  await runCauseEffect(gateway.inspect(lateStart, true));
  const refreshesAfterRepeat = refreshes.length - refreshesBefore;
  const lateTest = { whileDown, healthyAfterTest, brokenAfterTest, refreshesAfterBroken, refreshesAfterRepeat };
  assert.deepEqual(lateTest, {
    whileDown: false,
    healthyAfterTest: false,
    brokenAfterTest: true,
    refreshesAfterBroken: 1,
    refreshesAfterRepeat: 1,
  });
  checks.push({ name: "a connection test replaces an old check result", evidence: lateTest });

  const bypass = (env: Record<string, string>) => claudeLoopbackBypass((name) => env[name]);
  assert.deepEqual(bypass({}), { no_proxy: "127.0.0.1", NO_PROXY: "127.0.0.1" });
  assert.deepEqual(bypass({ NO_PROXY: "a.test, .b.test" }), {
    no_proxy: "a.test,.b.test,127.0.0.1",
    NO_PROXY: "a.test,.b.test,127.0.0.1",
  });
  assert.deepEqual(bypass({ no_proxy: "*" }), { no_proxy: "*", NO_PROXY: "*" });
  const behindProxy = await realClaudeBehindProxy(gateway, broken, join(folder, "behind-proxy"));
  if (behindProxy !== null) {
    assert.deepEqual(behindProxy.tools, ["echo_text", "icon_theme", "loose_fields", "untyped_input"]);
    assert.equal(behindProxy.mcpRequestsAtProxy, 0);
  }
  checks.push({
    name: "a proxy in the Claude settings does not take the repair route, and the user's own bypasses stay",
    evidence: { behindProxy },
  });

  const offersSignIn = { ...mcpServersFromGateway(gateway), signInOffer: () => Effect.succeed("offered" as const) };
  const tested = await runCauseEffect(
    handleMcpServerTool(offersSignIn, {
      tool: "test_mcp_server",
      agentId: "agent-claude",
      arguments: { name: "broken" },
      approve: () => Effect.succeed(true),
      keysFromPerson: () => Effect.succeed(true),
      requestSignIn: () => Effect.void,
      inAgentTask: false,
      added: () => Effect.void,
      removed: () => Effect.void,
    }),
  );
  const testedText = tested.contentItems[0]?.type === "inputText" ? tested.contentItems[0].text : "{}";
  const optionalSignIn = JSON.parse(testedText);
  assert.equal(optionalSignIn.status, "ready");
  assert.deepEqual(optionalSignIn.repairedTools, ["untyped_input", "loose_fields", "icon_theme"]);
  assert.deepEqual(optionalSignIn.leftOutTools, ["array_input"]);
  assert.match(optionalSignIn.next, /leftOutTools.*offers a sign-in/su);
  checks.push({ name: "a server with an optional sign-in also reports its repairs", evidence: optionalSignIn });
} finally {
  if (gateway) await runCauseEffect(gateway.close());
  database.close();
  server.close();
  redirector.close();
  globalThis.fetch = realFetch;
  await rm(folder, { recursive: true, force: true });
}

await mkdir(REPORT_DIR, { recursive: true });
await writeFile(join(REPORT_DIR, "report.json"), `${JSON.stringify({ passed: true, checks }, null, 2)}\n`);
process.stdout.write(
  `Claude MCP tool schema repair E2E passed: ${checks.length} checks. Report: ${REPORT_DIR}/report.json\n`,
);
