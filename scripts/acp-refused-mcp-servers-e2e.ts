import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";
import type { Transport } from "@modelcontextprotocol/sdk/shared/transport.js";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import { sourceTextValues } from "@openbot/i18n/source";
import { Effect } from "effect";
import type { AgentClient } from "../src/backend/agent-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import type { McpForwarder, McpServerDrop } from "../src/backend/mcp-provider-shapes";
import { getRecord, getString } from "../src/backend/protocol";
import { requireProviderDriver } from "../src/backend/provider-drivers";
import { CustomAgentStore } from "../src/main/custom-agent-store";
import { installFakeAgent, readJsonl, runTurn, stopClients, xorCipher } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/acp-refused-mcp-servers-e2e");

const DYNAMIC_TOOLS = [
  {
    type: "namespace",
    name: "openbot",
    description: "OpenBot tools",
    tools: [{ type: "function", name: "send_message", description: "Send a message", inputSchema: { type: "object" } }],
  },
];

const USER_SERVER: McpServerConfig = {
  id: "user-server",
  name: "user_server",
  transport: "stdio",
  enabled: true,
  command: "/bin/sh",
  args: ["-c", "sleep 120"],
  env: [],
  envPassthrough: [],
  workingDirectory: "",
  url: "",
  headers: [],
};

const FORWARDER: McpForwarder = {
  command: process.execPath,
  args: [
    `--cwd=${dirname(process.execPath)}`,
    resolve(import.meta.dirname, "../resources/agent-runtime/mcp-http-forwarder.mjs"),
  ],
};

const UNREACHABLE_PROXY = "http://127.0.0.1:9";

interface AgentOptions {
  http: "false" | "omit" | "empty";
  error?: "refusal" | "other" | "stdio";
  sessions?: "kept" | "lost";
  accepts?: "none" | "stdio" | "all";
  startFailureAt?: number;
  forwarder?: McpForwarder | null;
  servers?: McpServerConfig[];
}

interface LogLine {
  event: "open" | "prompt";
  method?: string;
  servers?: number;
  sessionId?: string | null;
  refused?: boolean;
  toolsNote?: boolean;
  toolResults?: string[];
}

interface Phase {
  opens: LogLine[];
  prompts: LogLine[];
  reply?: string;
  error?: string | null;
  startError?: string;
}

interface Report {
  passed: boolean;
  phases: Record<string, Phase>;
  drops?: McpServerDrop[];
}

const root = await mkdtemp(join(tmpdir(), "openbot-acp-refused-mcp-e2e-"));
const report: Report = { passed: false, phases: {} };
const clients: AgentClient[] = [];
const drops: McpServerDrop[] = [];
const workspace = join(root, "workspace");

function asTransport(inner: StreamableHTTPServerTransport): Transport {
  const transport: Transport = {
    start: () => inner.start(),
    send: (message, options) => inner.send(message, options),
    close: () => inner.close(),
  };
  inner.onmessage = (message, extra) => transport.onmessage?.(message, extra);
  inner.onclose = () => transport.onclose?.();
  return transport;
}

async function startUserHttpServer(): Promise<{ config: McpServerConfig; closedSessions: string[]; stop: () => void }> {
  const transports = new Map<string, StreamableHTTPServerTransport>();
  const closedSessions: string[] = [];
  const server = createServer((request, response) => {
    if (request.headers["x-user-key"] !== "user-key") {
      response.writeHead(401).end();
      return;
    }
    const known = transports.get(String(request.headers["mcp-session-id"]));
    if (known) {
      void known.handleRequest(request, response);
      return;
    }
    const transport = new StreamableHTTPServerTransport({
      sessionIdGenerator: randomUUID,
      onsessioninitialized: (id) => {
        transports.set(id, transport);
      },
      onsessionclosed: (id) => {
        closedSessions.push(id);
      },
    });
    const mcp = new McpServer({ name: "user-http", version: "1.0.0" });
    mcp.registerTool("look_up", {}, () => ({ content: [{ type: "text", text: "from the user server" }] }));
    void mcp.connect(asTransport(transport)).then(() => transport.handleRequest(request, response));
  });
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const config: McpServerConfig = {
    ...USER_SERVER,
    id: "user-http",
    name: "user_http",
    transport: "http",
    command: "",
    args: [],
    url: `http://127.0.0.1:${address.port}/mcp`,
    headers: [{ key: "x-user-key", value: "user-key" }],
  };
  return { config, closedSessions, stop: () => server.closeAllConnections() ?? server.close() };
}

async function agentClient(
  name: string,
  {
    http,
    error = "refusal",
    sessions = "kept",
    accepts = "none",
    startFailureAt = 0,
    forwarder = null,
    servers = [USER_SERVER],
  }: AgentOptions,
): Promise<{ client: AgentClient; log: string }> {
  const executable = join(root, name, "fake-acp-agent");
  const log = join(root, name, "requests.jsonl");
  await installFakeAgent(executable, "refused-mcp", {
    FAKE_HTTP: http,
    FAKE_ERROR: error,
    FAKE_SESSIONS: sessions,
    FAKE_ACCEPTS: accepts,
    FAKE_START_FAILURE_AT: String(startFailureAt),
    FAKE_WORKSPACE: workspace,
    HTTP_PROXY: UNREACHABLE_PROXY,
    http_proxy: UNREACHABLE_PROXY,
    FAKE_LOG: log,
  });
  const store = new CustomAgentStore({ path: join(root, name, "custom-agents.json"), cipher: xorCipher });
  await runCauseEffect(store.load());
  await runCauseEffect(store.save({ id: name, name, command: executable, args: [], env: [], usagePrompt: null }));
  const driver = requireProviderDriver("acp");
  const context = {
    apiKey: () => null,
    customProviders: () => [],
    mcpServers: () => servers,
    mcpForwarder: () => Effect.succeed(forwarder),
    reportMcpDrops: (_provider: string, dropped: readonly McpServerDrop[]) => drops.push(...dropped),
    customAgents: () => store.configs(),
  };
  const cli = await runCauseEffect(driver.resolveCli());
  const client = driver.createClient(cli, 20_000, context, undefined);
  clients.push(client);
  client.on("request", (request) => {
    client.respond(request.id, {
      success: true,
      contentItems: [{ type: "inputText", text: JSON.stringify(getRecord(request.params, "arguments")) }],
    });
  });
  client.start();
  return { client, log };
}

async function openThread(
  client: AgentClient,
  method: "thread/start" | "thread/resume",
  params: { model: string; threadId?: string },
): Promise<string> {
  const response = await runCauseEffect(
    client.request(
      method,
      { cwd: workspace, dynamicTools: DYNAMIC_TOOLS, developerInstructions: "Answer briefly.", ...params },
      (value) => value,
    ),
  );
  const id = getString(getRecord(response, "thread"), "id");
  assert.ok(id, `${method} answers a thread id.`);
  return id;
}

function fromFirstRefusal(opens: readonly LogLine[]): LogLine[] {
  const first = opens.findIndex((line) => line.refused);
  return first < 0 ? [...opens] : opens.slice(first);
}

async function phase(log: string, seen: number, run: () => Promise<Partial<Phase>>): Promise<[Phase, number]> {
  const result = await run();
  const lines = await readJsonl<LogLine>(log);
  const fresh = lines.slice(seen);
  return [
    {
      ...result,
      opens: fresh.filter((line) => line.event === "open"),
      prompts: fresh.filter((line) => line.event === "prompt"),
    },
    lines.length,
  ];
}

try {
  await mkdir(workspace, { recursive: true });
  const first = await agentClient("refused", { http: "false", forwarder: FORWARDER });
  const model = "refused/default";
  let threadId = "";
  const [started, afterStart] = await phase(first.log, 0, async () => {
    threadId = await openThread(first.client, "thread/start", { model });
    const turn = await runTurn(first.client, threadId, { model, text: "Reply with OK only." });
    return { reply: turn.reply, error: turn.error };
  });
  report.phases.started = started;
  assert.deepEqual(
    fromFirstRefusal(started.opens).map((line) => [line.method, line.servers !== 0, line.refused]),
    [
      ["session/new", true, true],
      ["session/new", false, false],
    ],
    "The agent refuses the servers once, and the session opens again without them.",
  );
  assert.equal(started.error, null, "The turn has no error.");
  assert.equal(started.reply, "OK", "The agent answers.");
  assert.deepEqual(
    started.prompts.map((line) => line.toolsNote),
    [true],
    "The instructions tell the model that it has no OpenBot tools.",
  );

  const [second, afterSecond] = await phase(first.log, afterStart, async () => {
    const other = await openThread(first.client, "thread/start", { model });
    const turn = await runTurn(first.client, other, { model, text: "Reply with OK only." });
    return { reply: turn.reply, error: turn.error };
  });
  report.phases.second = second;
  assert.ok(
    second.opens.some((line) => line.method === "session/new"),
    "The second chat opens a session.",
  );
  assert.ok(
    second.opens.every((line) => line.servers === 0 && !line.refused),
    "The same agent process gets no servers again, with no refused request first.",
  );
  assert.equal(second.reply, "OK", "The second chat answers.");

  const restarted = await agentClient("refused", { http: "false", forwarder: FORWARDER });
  const [resumed] = await phase(restarted.log, afterSecond, async () => {
    const id = await openThread(restarted.client, "thread/resume", { threadId, model });
    assert.equal(id, threadId, "The resumed thread keeps its id.");
    const turn = await runTurn(restarted.client, id, { model, text: "Reply with OK only." });
    return { reply: turn.reply, error: turn.error };
  });
  report.phases.resumed = resumed;
  assert.deepEqual(
    fromFirstRefusal(resumed.opens).map((line) => [line.method, line.servers !== 0, line.sessionId]),
    [
      ["session/resume", true, started.prompts[0]?.sessionId],
      ["session/resume", false, started.prompts[0]?.sessionId],
    ],
    "A resume after a restart opens the same session again without the servers.",
  );
  assert.equal(resumed.error, null, "The resumed turn has no error.");
  assert.equal(resumed.reply, "OK", "The resumed chat answers.");

  const forgetful = await agentClient("refused", { http: "false", sessions: "lost" });
  const [lost] = await phase(forgetful.log, (await readJsonl<LogLine>(forgetful.log)).length, async () => {
    const failed = await openThread(forgetful.client, "thread/resume", { threadId, model }).then(
      () => null,
      (error: unknown) => String(error),
    );
    assert.ok(failed, "A session that the agent lost does not open again.");
    return { startError: failed };
  });
  report.phases.lost = lost;
  assert.match(
    lost.startError ?? "",
    /session not found/iu,
    "A session that the agent lost is reported as missing, not as a refusal of MCP servers.",
  );

  const unchanged = await agentClient("unchanged", { http: "omit" });
  const [control] = await phase(unchanged.log, 0, async () => {
    const failed = await openThread(unchanged.client, "thread/start", { model: "unchanged/default" }).then(
      () => null,
      (error: unknown) => String(error),
    );
    assert.ok(failed, "An agent that does not say that it refuses HTTP servers keeps the error.");
    return { startError: failed };
  });
  report.phases.control = control;
  assert.deepEqual(
    fromFirstRefusal(control.opens).map((line) => [line.method, line.servers !== 0]),
    [["session/new", true]],
    "OpenBot does not open the session again for an agent that does not report http: false.",
  );

  const otherError = await agentClient("other", { http: "false", error: "other" });
  const [other] = await phase(otherError.log, 0, async () => {
    const failed = await openThread(otherError.client, "thread/start", { model: "other/default" }).then(
      () => null,
      (error: unknown) => String(error),
    );
    assert.ok(failed, "An error that does not name MCP servers stays an error.");
    return { startError: failed };
  });
  report.phases.other = other;
  assert.deepEqual(
    fromFirstRefusal(other.opens).map((line) => [line.method, line.servers !== 0]),
    [["session/new", true]],
    "OpenBot does not open the session again for an error that is not a refusal of MCP servers.",
  );

  assert.ok(
    drops.every((drop) => drop.name === "OpenBot"),
    "Only the refused sessions report a drop.",
  );
  const dropsBefore = drops.length;
  await writeFile(join(workspace, "bunfig.toml"), 'preload = ["./missing-package.ts"]\n');
  const userHttp = await startUserHttpServer();
  for (const http of ["empty", "omit"] as const) {
    const name = `stdio-${http}`;
    const { client, log } = await agentClient(name, {
      http,
      error: "stdio",
      accepts: "stdio",
      forwarder: FORWARDER,
      servers: [USER_SERVER, userHttp.config],
    });
    const chat = async () => {
      const id = await openThread(client, "thread/start", { model: `${name}/default` });
      const turn = await runTurn(client, id, { model: `${name}/default`, text: "Reply with OK only." });
      return { reply: turn.reply, error: turn.error };
    };
    const [firstChat, seen] = await phase(log, 0, chat);
    report.phases[name] = firstChat;
    assert.equal(firstChat.error, null, "A stdio-only agent has no error.");
    assert.deepEqual(
      fromFirstRefusal(firstChat.opens).map((line) => [line.servers, line.refused]),
      [
        [3, true],
        [3, false],
      ],
      "A stdio-only agent gets the same servers again over stdio.",
    );
    assert.deepEqual(
      firstChat.prompts.map((line) => [line.toolsNote, line.toolResults]),
      [
        [
          false,
          [
            'user_http.look_up: [{"type":"text","text":"from the user server"}]',
            `openbot.send_message: ${JSON.stringify([{ type: "text", text: JSON.stringify({ text: "gr\u2028üß" }) }])}`,
          ],
        ],
      ],
      "The agent calls the tools of the user's HTTP server and of OpenBot through stdio.",
    );
    const [nextChat] = await phase(log, seen, chat);
    report.phases[`${name}-next`] = nextChat;
    assert.ok(
      nextChat.opens.every((line) => !line.refused),
      "The next chat of the same process gets stdio servers at once.",
    );
    assert.equal(nextChat.prompts[0]?.toolResults?.length, 2, "The next chat has the tools.");
  }
  userHttp.stop();
  assert.equal(userHttp.closedSessions.length, 4, "Each forwarder closes its session at its end.");
  assert.equal(drops.length, dropsBefore, "A stdio-only agent that has the tools gets no note.");

  for (const [name, forwarder, attempts] of [
    ["no-runtime", null, 1],
    ["refuses-all", FORWARDER, 2],
  ] as const) {
    const { client, log } = await agentClient(name, { http: "empty", error: "stdio", forwarder });
    const [result] = await phase(log, 0, async () => {
      const id = await openThread(client, "thread/start", { model: `${name}/default` });
      const turn = await runTurn(client, id, { model: `${name}/default`, text: "Reply with OK only." });
      return { reply: turn.reply, error: turn.error };
    });
    report.phases[name] = result;
    assert.equal(result.opens.filter((line) => line.refused).length, attempts);
    assert.equal(result.opens.at(-1)?.servers, 0, "The session opens without servers.");
    assert.equal(result.reply, "OK", "The agent answers without the tools.");
    assert.equal(result.prompts[0]?.toolsNote, true);
  }
  const toolless = await agentClient("first-stdio-failure", {
    http: "false",
    error: "stdio",
    accepts: "stdio",
    startFailureAt: 2,
    forwarder: FORWARDER,
  });
  const [firstStdioFailure] = await phase(toolless.log, 0, async () => {
    for (let chat = 0; chat < 2; chat += 1)
      await openThread(toolless.client, "thread/start", { model: "first-stdio-failure/default" });
    return {};
  });
  report.phases["first-stdio-failure"] = firstStdioFailure;
  assert.deepEqual(
    fromFirstRefusal(firstStdioFailure.opens).map((line) => [line.servers !== 0, line.refused]),
    [
      [true, true],
      [true, true],
      [false, false],
      [true, false],
    ],
    "A temporary failure of the first stdio try removes the servers of that chat only.",
  );

  for (const [name, accepts, startFailureAt, expected] of [
    ["http-start-failure", "all", 1, [true, false, false]],
    ["stdio-start-failure", "stdio", 3, [true, false, true, false]],
  ] as const) {
    const { client, log } = await agentClient(name, {
      http: "empty",
      error: "stdio",
      accepts,
      startFailureAt,
      forwarder: FORWARDER,
    });
    const [result] = await phase(log, 0, async () => {
      const failures: string[] = [];
      for (let chat = 0; chat < 3; chat += 1)
        await openThread(client, "thread/start", { model: `${name}/default` }).catch((error: unknown) =>
          failures.push(String(error)),
        );
      return { startError: failures.join() };
    });
    report.phases[name] = result;
    assert.match(result.startError ?? "", /docs/u, "A server that did not start is an error of that chat only.");
    assert.deepEqual(
      result.opens.filter((line) => line.servers !== 0).map((line) => line.refused),
      expected,
      "The next chat gets the servers again, in the same way as before the failure.",
    );
    assert.deepEqual(result.opens.at(-1)?.servers !== 0, true, "No chat after the failure opens without servers.");
  }
  assert.ok(drops.length > dropsBefore, "The user is told when the agent works without the tools.");

  report.drops = drops;
  const refusedDrops = drops.filter((drop) => drop.name === "OpenBot");
  assert.ok(refusedDrops.length > 0, "The user is told that the agent works without OpenBot's tools.");
  for (const drop of refusedDrops) {
    assert.equal(drop.reason, "failed_in_provider");
    assert.ok(
      sourceTextValues(drop.detail, "error.provider.acpRefusesOpenBotTools"),
      "The note uses the catalog text.",
    );
  }

  report.passed = true;
} finally {
  await stopClients(clients);
  await rm(root, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
