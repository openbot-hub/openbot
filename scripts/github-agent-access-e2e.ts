import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  AGENT_PROVIDERS,
  type AgentSummary,
  COMPUTER_USE_MCP_SERVER_ID,
  COMPUTER_USE_MCP_SERVER_NAME,
  DEFAULT_MCP_SERVER_ACCESS,
  defaultProviderModel,
  GITHUB_CONNECTOR_MCP_SERVER_ID,
  GITHUB_CONNECTOR_MCP_SERVER_NAME,
  type McpServerConfig,
} from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { mcpServerConfig } from "./mcp-e2e-support";
import { refusingMcpHost } from "./mcp-link-e2e-support";
import { idleAgentBrowser, linkedServerSender, readJsonl, waitForProvider } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/github-agent-access-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-github-agent-access-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const logPath = join(root, "providers.jsonl");
const grantedPath = join(root, "granted");
const releasedPath = join(root, "released");
const GH_CONFIG = join(root, "github", "gh");
const PROVIDERS = ["antigravity", "codex", "claude"] as const satisfies readonly (typeof AGENT_PROVIDERS)[number][];
type Tested = (typeof PROVIDERS)[number];
const MODELS: Record<Tested, string> = {
  antigravity: "gemini-flash",
  codex: "gpt-5.5",
  claude: defaultProviderModel("claude"),
};
const executables: Record<Tested, string> = {
  antigravity: join(root, "antigravity"),
  codex: join(root, "codex"),
  claude: join(root, "claude"),
};

mkdirSync(join(home, ".claude"), { recursive: true });
delete process.env.GH_CONFIG_DIR;
Object.assign(process.env, {
  HOME: home,
  GEMINI_HOME: join(home, ".gemini"),
  CODEX_HOME: join(home, ".codex"),
  CLAUDE_CONFIG_DIR: join(home, ".claude"),
  OPENBOT_ANTIGRAVITY_PATH: executables.antigravity,
  OPENBOT_CODEX_PATH: executables.codex,
  OPENBOT_CLAUDE_PATH: executables.claude,
});

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { NO_PROVIDER_CREDENTIALS } = await import("../src/backend/provider-drivers");
const { saveMcpLinkTool } = await import("../src/backend/agent/mcp-link-tools");
const { mcpTaskSenderId } = await import("../src/backend/agent/mcp-task-access");
const { manageOpenBotMcp } = await import("../src/main/mcp-management");
const { OpenBotMcpServer } = await import("../src/main/openbot-mcp-server");
const { MCP_ACCESS_FILE, McpAccessStore } = await import("../src/main/mcp-access-store");

const HEAD = `#!${process.execPath}
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const NL = String.fromCharCode(10);
const log = (entry) => fs.appendFileSync(${JSON.stringify(logPath)}, JSON.stringify({ pid: process.pid, ghConfig: process.env.GH_CONFIG_DIR ?? null, ...entry }) + NL);
const lines = (handle) => {
  let buffer = "";
  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (chunk) => {
    buffer += chunk;
    for (let index = buffer.indexOf(NL); index >= 0; index = buffer.indexOf(NL)) {
      const line = buffer.slice(0, index).trim();
      buffer = buffer.slice(index + 1);
      if (line) handle(JSON.parse(line));
    }
  });
  process.stdin.on("end", () => process.exit(0));
};
const write = (message) => fs.writeSync(1, JSON.stringify(message) + NL);
const saysTaskLimit = (text) => text.includes("the agents on other servers are off in it");
const marker = (text) => text.includes("OpenBot thread title.") ? null : text.match(/MARK-[0-9]+-end/g)?.at(-1) ?? null;
`;

const FAKES: Record<Tested, string> = {
  antigravity: `${HEAD}
if (process.argv[2] === "--version") { process.stdout.write("1.5.15" + NL); process.exit(0); }
const send = (message) => write({ jsonrpc: "2.0", ...message });
const models = { availableModels: [{ modelId: "gemini-flash", name: "gemini-flash" }], currentModelId: "gemini-flash" };
const servers = new Map();
const held = new Map();
let sessions = 0;
lines((message) => {
  const params = message.params ?? {};
  if (message.method === "session/cancel") {
    const id = held.get(params.sessionId);
    if (id !== undefined) send({ id, result: { stopReason: "cancelled" } });
    return;
  }
  if (message.id === undefined || !message.method) return;
  if (message.method === "initialize")
    return send({ id: message.id, result: { protocolVersion: 1, authMethods: [], agentCapabilities: { loadSession: true, mcpCapabilities: { http: true, sse: true }, sessionCapabilities: { resume: {} } } } });
  if (["session/new", "session/resume", "session/load"].includes(message.method)) {
    const sessionId = params.sessionId ?? "agy-" + process.pid + "-" + ++sessions;
    servers.set(sessionId, (params.mcpServers ?? []).map((server) => server.name));
    return send({ id: message.id, result: { sessionId, models } });
  }
  if (message.method === "session/prompt") {
    const text = JSON.stringify(params.prompt);
    log({ provider: "antigravity", marker: marker(text), saysTaskLimit: saysTaskLimit(text), servers: servers.get(params.sessionId) ?? [] });
    if (text.includes("HOLD " + marker(text))) return void held.set(params.sessionId, message.id);
    send({ method: "session/update", params: { sessionId: params.sessionId, update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Done." } } } });
    return send({ id: message.id, result: { stopReason: "end_turn" } });
  }
  send({ id: message.id, result: {} });
});
`,
  codex: `${HEAD}
if (process.argv.includes("--version")) { process.stdout.write("codex-cli 0.167.2" + NL); process.exit(0); }
const configs = new Map();
const asked = new Map();
let threads = 0;
let turns = 0;
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
const results = {
  initialize: {},
  "account/read": { account: { type: "chatgpt", email: "codex@example.com" } },
  "account/rateLimits/read": { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null },
  "model/list": { data: [{ model: "gpt-5.5", displayName: "GPT-5.5" }] },
  "plugin/list": { marketplaces: [] },
  "config/read": config,
  "config/batchWrite": {},
  "thread/unsubscribe": { status: "Unsubscribed" },
  "thread/turns/list": { data: [], nextCursor: null },
  "thread/items/list": { data: [], nextCursor: null },
};
lines((message) => {
  const params = message.params ?? {};
  if (!message.method) return void asked.get(message.id)?.(message.result);
  if (message.id === undefined) return;
  if (message.method in results) return write({ id: message.id, result: results[message.method] });
  if (message.method === "thread/start" || message.method === "thread/resume") {
    const threadId = params.threadId ?? "thread-" + process.pid + "-" + ++threads;
    configs.set(threadId, params.config ?? {});
    return write({ id: message.id, result: { thread: { id: threadId, turns: [] } } });
  }
  if (message.method === "thread/read") return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
  if (message.method === "turn/start") {
    const { threadId } = params;
    const turnId = "turn-" + ++turns;
    const text = JSON.stringify(params.input);
    const given = configs.get(threadId) ?? {};
    write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
    write({ method: "turn/started", params: { threadId, turn: { id: turnId } } });
    const finish = (suggested) => {
      log({ provider: "codex", marker: marker(text), saysTaskLimit: saysTaskLimit(text), servers: Object.keys(given.mcp_servers ?? {}), ghConfig: given["shell_environment_policy.set.GH_CONFIG_DIR"] ?? null, suggested });
      write({ method: "item/completed", params: { threadId, turnId, item: { type: "agentMessage", id: "message-" + turnId, text: "Done.", phase: "final_answer" } } });
      write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
    };
    const searches = text.includes("SEARCH MARK-");
    if (!text.includes("SUGGEST") && !searches) return finish(null);
    const id = "ask-" + turnId;
    asked.set(id, (result) => finish(JSON.stringify(result)));
    const ask = () => write({ id, method: "item/tool/call", params: { threadId, turnId, callId: id, namespace: "openbot", ...(searches ? { tool: "tool_search", arguments: { query: "issues" } } : { tool: "suggest_marketplace_app", arguments: { app: "github" } }) } });
    if (!text.includes("LATE")) return ask();
    const wait = setInterval(() => {
      if (!fs.existsSync(${JSON.stringify(grantedPath)})) return;
      clearInterval(wait);
      ask();
    }, 20);
    return;
  }
  write({ id: message.id, error: { code: -32601, message: "Method not found: " + message.method } });
});
`,
  claude: `${HEAD}
const args = process.argv.slice(2);
if (args.includes("--version")) { process.stdout.write("2.1.329 (Claude Code)" + NL); process.exit(0); }
if (args[0] === "auth") { write({ loggedIn: true, authMethod: "claude.ai", apiProvider: "firstParty", email: "claude@example.com", subscriptionType: "max" }); process.exit(0); }
const option = (name) => {
  const index = args.findIndex((arg) => arg === name || arg.startsWith(name + "="));
  if (index < 0) return null;
  return args[index] === name ? (args[index + 1] ?? null) : args[index].slice(name.length + 1);
};
const sessionId = option("--resume") ?? option("--session-id") ?? randomUUID();
const servers = args.flatMap((arg, index) => {
  if (args[index - 1] !== "--mcp-config") return [];
  const text = arg.trim().startsWith("{") ? arg : fs.readFileSync(arg, "utf8");
  return Object.keys(JSON.parse(text).mcpServers ?? {});
});
const frame = (message) => ({ ...message, parent_tool_use_id: null, session_id: sessionId, uuid: randomUUID() });
lines((message) => {
  if (message.type === "control_request")
    return write({ type: "control_response", response: { subtype: "success", request_id: message.request_id, response: { commands: [], agents: [], models: [{ value: ${JSON.stringify(MODELS.claude)}, displayName: "Claude", description: "Stand-in" }], account: {} } } });
  if (message.type !== "user") return;
  if (args.includes("--no-session-persistence")) return finish(message);
  log({ provider: "claude", marker: marker(JSON.stringify(message.message)), saysTaskLimit: saysTaskLimit(JSON.stringify(message.message)), servers });
  if (!JSON.stringify(message.message).includes("HOLD MARK-")) return finish(message);
  const wait = setInterval(() => {
    if (!fs.existsSync(${JSON.stringify(releasedPath)})) return;
    clearInterval(wait);
    finish(message);
  }, 20);
});
function finish(message) {
  const usage = { input_tokens: 1, output_tokens: 1 };
  write(frame({ type: "assistant", user_message_uuid: message.uuid, message: { id: "msg_" + randomUUID(), type: "message", role: "assistant", model: ${JSON.stringify(MODELS.claude)}, content: [{ type: "text", text: "Done." }], stop_reason: "end_turn", usage } }));
  write(frame({ type: "result", subtype: "success", is_error: false, result: "Done.", user_message_uuid: message.uuid, user_message_uuids: [message.uuid], terminal_reason: "completed", duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0, usage, permission_denials: [] }));
}
`,
};

interface Entry {
  pid: number;
  provider: Tested;
  marker: string | null;
  saysTaskLimit: boolean;
  servers: string[];
  ghConfig: string | null;
  suggested?: string | null;
}

interface Seen {
  step: string;
  provider: Tested;
  process: number;
  githubTools: boolean;
  githubSignIn: boolean;
}

interface TaskSession {
  step: string;
  provider: Tested;
  process: number;
  saysTaskLimit: boolean;
  apps: string[];
  office: boolean;
}

const report: {
  passed: boolean;
  turns: Seen[];
  tasks: TaskSession[];
  suggestion?: string;
  stopped?: string;
  error?: string;
} = {
  passed: false,
  turns: [],
  tasks: [],
};

const github = createServer((request, response) => {
  const chunks: Buffer[] = [];
  request.on("data", (chunk: Buffer) => chunks.push(chunk));
  request.on("end", () => {
    if (request.method !== "POST") return void response.writeHead(405).end();
    const { id, method, params } = JSON.parse(Buffer.concat(chunks).toString("utf8"));
    if (id === undefined) return void response.writeHead(202).end();
    const result =
      method === "initialize"
        ? {
            protocolVersion: params.protocolVersion,
            capabilities: { tools: {} },
            serverInfo: { name: "github", version: "1" },
          }
        : { tools: [{ name: "list_issues", description: "Issues.", inputSchema: { type: "object", properties: {} } }] };
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ jsonrpc: "2.0", id, result }));
  });
});

for (const provider of PROVIDERS) await writeFile(executables[provider], FAKES[provider], { mode: 0o755 });
await new Promise<void>((listening) => github.listen(0, "127.0.0.1", listening));
const address = github.address();
assert.ok(address && typeof address === "object", "The stand-in GitHub server has no port.");
const githubServer = mcpServerConfig({
  id: GITHUB_CONNECTOR_MCP_SERVER_ID,
  name: GITHUB_CONNECTOR_MCP_SERVER_NAME,
  url: `http://127.0.0.1:${address.port}/mcp`,
});

const computerUseServer: McpServerConfig = {
  ...githubServer,
  id: COMPUTER_USE_MCP_SERVER_ID,
  name: COMPUTER_USE_MCP_SERVER_NAME,
};

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const access = new McpAccessStore(join(userData, MCP_ACCESS_FILE));
assert.equal(await runCauseEffect(access.load()), true);
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => !PROVIDERS.some((tested) => tested === provider)),
  busyMessageMode: () => "queue",
  mcpAgentAccess: (mcpServerId, agentId) => access.allowsAgent(mcpServerId, agentId),
  computerUseMcpServer: () => computerUseServer,
  githubConnector: { mcpServer: () => githubServer, mcpAuthorization: () => Effect.succeed("stand-in") },
  listedMarketplaceApps: () => ["github"],
  credentials: {
    ...NO_PROVIDER_CREDENTIALS,
    mcpServers: () => agents.enabledMcpServers(),
    providerStateDirectory: join(userData, "provider-state"),
    agentEnvironment: (_inherited, _gitConfig, agentId): Record<string, string> =>
      agentId === undefined || access.allowsAgent(GITHUB_CONNECTOR_MCP_SERVER_ID, agentId)
        ? { GH_CONFIG_DIR: GH_CONFIG }
        : {},
  },
});

let marks = 0;
const idle = (agentId: string) =>
  agents
    .listQueue(agentId)
    .deliveries.every((delivery) => !["queued", "starting", "running"].includes(delivery.status));

async function turn(step: string, agent: AgentSummary, provider: Tested, text = "Hello."): Promise<Entry> {
  const mark = `MARK-${++marks}-end`;
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: `${text} ${mark}` }));
  const entry = await waitForProvider(
    `${provider} to get "${step}"`,
    async () => (await readJsonl<Entry>(logPath)).find((candidate) => candidate.marker === mark),
    20_000,
  );
  report.turns.push({
    step,
    provider,
    process: entry.pid,
    githubTools: entry.servers.some((name) => name.includes("github")),
    githubSignIn: entry.ghConfig === GH_CONFIG,
  });
  if (!text.includes("HOLD")) await waitForProvider(`"${step}" to end`, () => idle(agent.id), 20_000);
  return entry;
}

async function providerEntry(step: string, provider: Tested, send: (mark: string) => Promise<unknown>): Promise<Entry> {
  const mark = `MARK-${++marks}-end`;
  await send(mark);
  return waitForProvider(
    `${provider} to get "${step}"`,
    async () => (await readJsonl<Entry>(logPath)).find((candidate) => candidate.marker === mark),
    20_000,
  );
}

async function taskTurn(
  step: string,
  agent: AgentSummary,
  provider: Tested,
  send: (text: string) => Promise<unknown>,
): Promise<TaskSession> {
  const entry = await providerEntry(step, provider, (mark) => send(`Hello. ${mark}`));
  await waitForProvider(`"${step}" to end`, () => idle(agent.id), 20_000);
  const apps = entry.servers.filter((name) => name.includes("github") || name.includes(COMPUTER_USE_MCP_SERVER_NAME));
  const office = entry.servers.some((name) => name.includes("office"));
  const session = { step, provider, process: entry.pid, saysTaskLimit: entry.saysTaskLimit, apps, office };
  report.tasks.push(session);
  return session;
}

function runs(pid: number): boolean {
  try {
    return process.kill(pid, 0);
  } catch {
    return false;
  }
}

async function checkLinkedServerTask(agent: AgentSummary, provider: Tested): Promise<void> {
  const own = await taskTurn("a task of the user", agent, provider, (text) =>
    runCauseEffect(agents.startTask({ agentId: agent.id, text })),
  );
  assert.equal(own.apps.length, 2, `${provider}: a task of the user has Computer Use and GitHub: ${own.apps}`);
  assert.equal(own.office, true, `${provider}: a task of the user has the connection to another OpenBot server`);
  assert.equal(own.saysTaskLimit, false, `${provider}: a task of the user has no note about a limit`);

  const sender = await linkedServerSender(store.mcpRoot, agent.id);
  let taskId = "";
  const linked = await taskTurn("a task from a linked server", agent, provider, async (text) => {
    taskId = (await runCauseEffect(agents.startTask({ agentId: agent.id, text }, sender))).id;
  });
  assert.deepEqual(linked.apps, [], `${provider}: a task from a linked server has no Computer Use and no apps`);

  await runCauseEffect(agents.refreshAllAgentRuntimes("now"));
  const reopened = await taskTurn("the reopened task from a linked server", agent, provider, (text) =>
    runCauseEffect(agents.sendMessage({ agentId: agent.id, taskId, text }, sender)),
  );
  assert.deepEqual(reopened.apps, [], `${provider}: a reopened task from a linked server has no apps`);
  assert.equal(linked.saysTaskLimit, false, `${provider}: the message of a linked server has no note for the user`);

  const person = await taskTurn("a message of the user in the task from a linked server", agent, provider, (text) =>
    runCauseEffect(agents.sendMessage({ agentId: agent.id, taskId, text })),
  );
  assert.deepEqual(person.apps, [], `${provider}: the task has no apps when the user writes in it`);
  assert.equal(person.saysTaskLimit, true, `${provider}: the agent gets the reason why the task has no apps`);

  await linkedServerSender(store.mcpRoot, agent.id, { actions: ["tasks", "apps"] });
  const key = await taskTurn("the same task for an app key with its apps action", agent, provider, (text) =>
    runCauseEffect(agents.sendMessage({ agentId: agent.id, taskId, text }, sender)),
  );
  assert.equal(key.apps.length, 1, `${provider}: an app key gives the apps without Computer Use: ${key.apps}`);
  assert.ok(key.apps[0]?.includes("github"), `${provider}: an app key gives GitHub: ${key.apps}`);
  assert.equal(key.office, false, `${provider}: an app key gives no connection to another OpenBot server`);

  const PEER = "peer-host";
  await linkedServerSender(store.mcpRoot, agent.id, { allAgents: true, peerHostId: PEER });
  const permitApps = (on: boolean) => Effect.runPromise(saveMcpLinkTool(store.mcpRoot, sender.id, PEER, "apps", on));
  const linkedTurn = (step: string) =>
    taskTurn(step, agent, provider, (text) =>
      runCauseEffect(agents.sendMessage({ agentId: agent.id, taskId, text }, sender)),
    );
  await permitApps(true);
  const permitted = await linkedTurn("the same task after the apps permission goes on");
  assert.equal(permitted.apps.length, 2, `${provider}: the task gets Computer Use and GitHub: ${permitted.apps}`);
  assert.equal(permitted.office, false, `${provider}: the task gets no connection to another OpenBot server`);
  const kept = await linkedTurn("the next turn with the apps permission");
  assert.equal(kept.process, permitted.process, `${provider}: an unchanged permission keeps the session`);
  const personWithApps = await taskTurn("a message of the user with the apps permission", agent, provider, (text) =>
    runCauseEffect(agents.sendMessage({ agentId: agent.id, taskId, text })),
  );
  assert.equal(personWithApps.apps.length, 2, `${provider}: the task keeps the apps when the user writes in it`);
  assert.equal(personWithApps.office, false, `${provider}: the user's message gives no connection to another server`);
  assert.equal(personWithApps.saysTaskLimit, false, `${provider}: the agent gets no note that the apps are off`);
  await permitApps(false);
  const withdrawn = await linkedTurn("the same task after the apps permission goes off");
  assert.deepEqual(withdrawn.apps, [], `${provider}: the next turn has no apps after the permission goes off`);
  await permitApps(true);
  const again = await linkedTurn("the same task after the apps permission goes on again");
  assert.equal(again.apps.length, 2, `${provider}: the task gets the apps again: ${again.apps}`);
  await runCauseEffect(agents.endWithdrawnApps());
  assert.equal(runs(again.process), true, `${provider}: a session with the permission stays open`);
  await permitApps(false);
  await runCauseEffect(agents.endWithdrawnApps());
  if (provider === "claude")
    await waitForProvider("the session with the apps to end without a new message", () => !runs(again.process), 10_000);

  await turn("the agent's own chat after a task from a linked server", agent, provider);
  expectGitHub(true);
}

async function checkRevokedKey(agent: AgentSummary): Promise<void> {
  const server = new OpenBotMcpServer(store.mcpRoot, { ...refusingMcpHost, agents, mailbox });
  try {
    const key = { name: "office-app", agentIds: [agent.id], resourceIds: [], runsPerHour: 30 };
    const actions = ["tasks", "control", "apps"];
    const { connection } = await manageOpenBotMcp(server, { action: "create", ...key, actions });
    assert.ok(connection, "The new app key has no connection.");
    const id = mcpTaskSenderId(createHash("sha256").update(connection.apiKey).digest("hex"));
    const sender = { id, name: "MCP · office-app" };
    const start = (text: string) => runCauseEffect(agents.startTask({ agentId: agent.id, text }, sender));
    const states = () => mailbox.deliveriesForMember(sender.id).map(({ status }) => status);
    const keyTurnsEnd = () =>
      waitForProvider(
        "the turns of the app key to end",
        () => states().every((state) => state === "completed"),
        20_000,
      );
    const own = await turn("the agent's own chat before the app key is revoked", agent, "claude");
    const ended = await taskTurn("a finished task of an app key", agent, "claude", start);
    await keyTurnsEnd();
    const running = await providerEntry("a running task of an app key", "claude", (mark) => start(`HOLD ${mark}`));
    assert.equal(ended.apps.length, 1, `the finished task has the apps: ${ended.apps}`);
    assert.ok(
      running.servers.some((name) => name.includes("github")),
      "the running task has the apps",
    );
    assert.equal([own, running].every(({ pid }) => runs(pid)) && runs(ended.process), true, "all sessions are open");

    await manageOpenBotMcp(server, { action: "revoke", name: key.name });
    await waitForProvider("the idle session of the revoked key to end", () => !runs(ended.process), 10_000);
    assert.equal(runs(running.pid), true, "a running turn of the revoked key continues");
    assert.equal(runs(own.pid), true, "the session of ordinary work stays open");
    assert.deepEqual(states(), ["completed", "running"], "the turn still runs after the change");
    await writeFile(releasedPath, "");
    await keyTurnsEnd();
    const next = await turn("the agent's own chat after the app key is revoked", agent, "claude");
    assert.equal(next.pid, own.pid, "ordinary work keeps its session");
  } finally {
    await Effect.runPromise(server.stop());
  }
}

async function checkSearchHint(agent: AgentSummary, other: AgentSummary): Promise<void> {
  const peerHostId = "hint-host";
  const sender = await linkedServerSender(store.mcpRoot, agent.id, { allAgents: true, peerHostId });
  await Effect.runPromise(saveMcpLinkTool(store.mcpRoot, sender.id, peerHostId, "apps", true));
  const task = await runCauseEffect(agents.startTask({ agentId: agent.id, text: "Hello." }, sender));
  const taskEnds = () =>
    waitForProvider(
      "the linked task to end its turn",
      () => agents.readTask(agent.id, task.id).activeTurnId === null && !mailbox.laneActive(agent.id, task.id),
      20_000,
    );
  const hint = async (step: string, taskId?: string) => {
    const entry = await providerEntry(step, "codex", (mark) =>
      runCauseEffect(agents.sendMessage({ agentId: agent.id, text: `SEARCH ${mark}`, ...(taskId ? { taskId } : {}) })),
    );
    await (taskId ? taskEnds() : waitForProvider(`"${step}" to end`, () => idle(agent.id), 20_000));
    return entry.suggested?.includes("mcpTools") === true;
  };
  const hints = async () => ({
    linked: await hint("a search in linked work", task.id),
    own: await hint("a search in the agent's own chat"),
  });
  await taskEnds();
  assert.deepEqual(await hints(), { linked: true, own: true }, "linked work with only GitHub gets the search hint");

  const config = mcpServerConfig({ name: "notes", url: githubServer.url });
  await runCauseEffect(agents.saveMcpServer({ config }));
  const notes = agents.enabledMcpServers().find(({ name }) => name === "notes");
  assert.ok(notes);
  await allow([other.id]);
  await Effect.runPromise(
    access.set(
      {
        revision: access.revision(),
        mcpServerId: notes.id,
        access: { ...DEFAULT_MCP_SERVER_ACCESS, agents: [other.id] },
      },
      new Set([notes.id]),
    ),
  );
  assert.deepEqual(
    await hints(),
    { linked: false, own: true },
    "linked work gets no search hint for an app that only another agent can use",
  );
  await allow(null);
  await runCauseEffect(agents.removeMcpServer({ mcpServerId: notes.id }));
}

function expectGitHub(on: boolean): void {
  const seen = report.turns.at(-1);
  assert.ok(seen);
  assert.equal(seen.githubTools, on, `${seen.provider}, ${seen.step}: GitHub tools`);
  assert.equal(seen.githubSignIn, on, `${seen.provider}, ${seen.step}: gh and git sign-in`);
}

async function allow(agentIds: readonly string[] | null): Promise<void> {
  const before = access.get(GITHUB_CONNECTOR_MCP_SERVER_ID).agents;
  await Effect.runPromise(
    access.set(
      {
        revision: access.revision(),
        mcpServerId: GITHUB_CONNECTOR_MCP_SERVER_ID,
        access: { ...DEFAULT_MCP_SERVER_ACCESS, agents: agentIds === null ? null : [...agentIds] },
      },
      new Set(),
    ),
  );
  await runCauseEffect(agents.refreshAfterGitHubAccessChange(before, "now"));
}

async function create(name: string, provider: Tested): Promise<AgentSummary> {
  const agent = await runCauseEffect(
    agents.createAgent({
      name,
      description: "Checks GitHub access.",
      avatarSeed: name.toLowerCase().replaceAll(" ", "-"),
      avatarHue: null,
      provider,
      model: MODELS[provider],
      initialMessage: "Start.",
    }),
  );
  await waitForProvider(`${name} to be idle`, () => idle(agent.id), 20_000);
  return agent;
}

try {
  await runCauseEffect(agents.initialize());
  const office = mcpServerConfig({ name: "office", url: `http://127.0.0.1:${address.port}/link/other-host/mcp` });
  await runCauseEffect(agents.saveMcpServer({ config: office }));
  const pairs = [];
  for (const provider of PROVIDERS)
    pairs.push({
      provider,
      coder: await create(`Coder ${provider}`, provider),
      reader: await create(`Reader ${provider}`, provider),
    });

  for (const { provider, reader } of pairs) {
    await turn("open to all agents", reader, provider);
    expectGitHub(true);
  }
  for (const { provider, coder } of pairs) await checkLinkedServerTask(coder, provider);
  const claude = pairs.find(({ provider }) => provider === "claude");
  assert.ok(claude);
  await checkRevokedKey(claude.coder);
  const searching = pairs.find(({ provider }) => provider === "codex");
  assert.ok(searching);
  await checkSearchHint(searching.coder, searching.reader);

  await allow(pairs.map(({ coder }) => coder.id));
  for (const { provider, coder, reader } of pairs) {
    await turn("the agent is not on the list", reader, provider);
    expectGitHub(false);
    await turn("the agent is on the list", coder, provider);
    expectGitHub(true);
  }
  const added = await create("Added later", "codex");
  await turn("an agent added after the list", added, "codex");
  expectGitHub(false);

  const codex = pairs.find(({ provider }) => provider === "codex");
  const gemini = pairs.find(({ provider }) => provider === "antigravity");
  assert.ok(codex && gemini);
  const { suggested } = await turn("the agent asks for a GitHub card", codex.reader, "codex", "SUGGEST");
  assert.ok(suggested?.includes("not_for_you"), `The agent must hear that GitHub is not for it: ${suggested}`);

  const asking = turn("GitHub is given during the turn", codex.reader, "codex", "LATE SUGGEST");
  await waitForProvider(
    "the turn to run",
    async () => (await runCauseEffect(agents.readConversation(codex.reader.id))).activeTurnId,
    10_000,
  );
  await allow([...pairs.map(({ coder }) => coder.id), codex.reader.id]);
  await writeFile(grantedPath, "");
  const late = (await asking).suggested;
  assert.ok(late?.includes("connected_next_turn"), `The running turn must hear to wait for the next one: ${late}`);
  await turn("the turn after GitHub is given", codex.reader, "codex");
  expectGitHub(true);
  report.suggestion = "not_for_you, then connected_next_turn";

  await allow(null);
  await turn("open again", gemini.reader, "antigravity");
  expectGitHub(true);
  const running = await turn("access ends during a turn", gemini.reader, "antigravity", "HOLD");
  expectGitHub(true);
  await allow([gemini.coder.id]);
  const { activeTurnId } = await runCauseEffect(agents.readConversation(gemini.reader.id));
  assert.ok(activeTurnId, "The turn must still run after the change.");
  await runCauseEffect(agents.interrupt(gemini.reader.id, activeTurnId));
  await waitForProvider("Stop to end the turn", () => idle(gemini.reader.id), 10_000);
  report.stopped = "The turn that ran during the change stopped.";
  const next = await turn("the turn after the change", gemini.reader, "antigravity");
  expectGitHub(false);
  assert.notEqual(next.pid, running.pid, "An agent without GitHub must not share the process of the others.");

  await Effect.runPromise(
    access.set(
      { revision: access.revision(), mcpServerId: "other-app", access: { ...DEFAULT_MCP_SERVER_ACCESS, agents: [] } },
      new Set(["other-app"]),
    ),
  );
  assert.equal(
    access.allowsAgent(GITHUB_CONNECTOR_MCP_SERVER_ID, gemini.reader.id),
    false,
    "A change of another app must keep the GitHub list.",
  );
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  github.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
process.exit();
