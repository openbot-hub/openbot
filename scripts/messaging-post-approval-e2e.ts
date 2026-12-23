import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { localizeSourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import type { MessagingCredentials } from "../src/backend/messaging/messaging-service";
import type { MessagingAdapter, MessagingDriver, MessagingIngress } from "../src/backend/messaging/messaging-types";

const OUT = resolve(import.meta.dirname, "../.openbot-build/messaging-post-approval-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-post-approval-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const fakeLog = join(root, "codex.jsonl");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { MessagingService } = await import("../src/backend/messaging/messaging-service");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { SidebarLayoutStore } = await import("../src/backend/sidebar-layout-store");

const HOLD_MARK = "HOLD-THIS-TURN";
const mergeTask = join(root, "merge-task");
const PERSON = { id: "local", name: "Alex" };
const WORKSPACE = "T-post-approval";
const PLACE = "C-general";

const FAKE_CODEX = `#!/usr/bin/env node
const { appendFileSync, existsSync, readFileSync, writeFileSync } = require("node:fs");
const { createHash } = require("node:crypto");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.160.1\\n");
  process.exit(0);
}
const LOG = ${JSON.stringify(fakeLog)};
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
let buffer = "";
let threads = 0;
let turns = 0;
const waiting = new Map();
const claimOf = (step) => LOG + "." + createHash("sha256").update(step).digest("hex");
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const log = (entry) => appendFileSync(LOG, JSON.stringify(entry) + "\\n");
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const endings = new Map();
const fail = (threadId, turnId, message) => {
  const error = { message, codexErrorInfo: "badRequest", additionalDetails: null };
  write({ method: "error", params: { threadId, turnId, error, willRetry: false } });
  write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "failed", error } } });
};
const finish = (threadId, turnId) => {
  const { text = "Done.", wake } = endings.get(turnId) ?? {};
  const item = { type: "agentMessage", id: "message-" + turnId, text, phase: "final_answer" };
  write({ method: "item/completed", params: { threadId, turnId, item } });
  write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
  if (!wake) return;
  const wakeId = "turn-" + (++turns);
  write({ method: "turn/started", params: { threadId, turn: { id: wakeId }, unprompted: true, continues: [turnId] } });
  setTimeout(() => runCall(threadId, wakeId, wake), 300);
};
const runCall = (threadId, turnId, text) => {
  if (text.includes("Select the channel members who respond.")) {
    endings.set(turnId, { text: JSON.stringify({ taskId: readFileSync(${JSON.stringify(mergeTask)}, "utf8") }) });
    return finish(threadId, turnId);
  }
  const steps = [...text.matchAll(/<<ARGS([\\s\\S]*?)ARGS>>|<<PACKED([A-Za-z0-9_-]+)PACKED>>|${HOLD_MARK}(?: again)*|STEP-FILE-[a-z]+/g)].map(
    ([mark, plain, packed]) =>
      plain ? plain.replace(/\\\\"/g, '"') : packed ? Buffer.from(packed, "base64url").toString("utf8") : mark.startsWith("STEP-FILE-") ? readFileSync(LOG + "." + mark, "utf8") : mark,
  );
  const open = steps.filter((candidate) => !existsSync(claimOf(candidate)));
  const step =
    open.findLast((candidate) => !candidate.startsWith(${JSON.stringify(HOLD_MARK)})) ??
    open.at(-1);
  if (step === undefined) {
    setTimeout(() => {
      if (![...waiting.values()].some((call) => call.turnId === turnId)) finish(threadId, turnId);
    }, 20);
    return;
  }
  writeFileSync(claimOf(step), "");
  if (step.startsWith(${JSON.stringify(HOLD_MARK)})) return;
  const id = "tool-" + turnId;
  waiting.set(id, { threadId, turnId });
  const { __tool, __answer, __wake, __after, __error, ...args } = JSON.parse(step);
  if (__error) return fail(threadId, turnId, __error);
  endings.set(turnId, { text: __answer, wake: __wake });
  const call = () => {
    if (__after && !existsSync(__after)) {
      writeFileSync(__after + ".waits", "");
      return setTimeout(call, 25);
    }
    write({
      id,
      method: "item/tool/call",
      params: {
        threadId,
        turnId,
        callId: "call-" + turnId,
        namespace: "openbot",
        tool: "tool_call",
        arguments: { name: "openbot." + __tool, arguments: args },
      },
    });
  };
  call();
};
const answer = (message) => {
  const params = message.params || {};
  switch (message.method) {
    case "initialize": return write({ id: message.id, result: {} });
    case "account/read": return write({ id: message.id, result: { account: { type: "chatgpt", email: "codex@example.com" } } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: "gpt-6-luna", displayName: "GPT-6 Luna" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": return write({ id: message.id, result: config });
    case "config/batchWrite": return write({ id: message.id, result: {} });
    case "thread/start": return write({ id: message.id, result: { thread: { id: "thread-" + (++threads), turns: [] } } });
    case "thread/resume": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/turns/list":
    case "thread/items/list": return write({ id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/start": {
      const turnId = "turn-" + (++turns);
      const text = (params.input || []).map((item) => item.text || "").join("\\n");
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      return runCall(params.threadId, turnId, text);
    }
    case "turn/steer": {
      const text = (params.input || []).map((item) => item.text || "").join("\\n");
      write({ id: message.id, result: { turnId: params.expectedTurnId } });
      const item = { type: "userMessage", id: "user-" + message.id, clientId: params.clientUserMessageId, content: params.input };
      write({ method: "item/started", params: { threadId: params.threadId, turnId: params.expectedTurnId, item } });
      write({ method: "item/completed", params: { threadId: params.threadId, turnId: params.expectedTurnId, item } });
      return runCall(params.threadId, params.expectedTurnId, text);
    }
    case "turn/interrupt": {
      write({ id: message.id, result: {} });
      return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: params.turnId, status: "interrupted" } } });
    }
    default:
      return write({ id: message.id, error: { code: -32601, message: "Method not found: " + message.method } });
  }
};
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline = buffer.indexOf("\\n");
  while (newline >= 0) {
    const line = buffer.slice(0, newline);
    buffer = buffer.slice(newline + 1);
    if (line) {
      const message = JSON.parse(line);
      if (message.method && message.id !== undefined) answer(message);
      else if (!message.method && waiting.has(message.id)) {
        const turn = waiting.get(message.id);
        waiting.delete(message.id);
        log({ turnId: turn.turnId, result: message.result ?? null, error: message.error ?? null });
        finish(turn.threadId, turn.turnId);
      }
    }
    newline = buffer.indexOf("\\n");
  }
});
`;

interface ToolLog {
  turnId: string;
  result: { success: boolean; contentItems: { type: string; text: string }[] } | null;
  error: unknown;
}

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unused,
  endTakeover: () => {},
  resolveUploadTarget: unused,
  handleDynamicTool: unused,
  userControlTabFor: () => null,
  awaitUserControlRelease: unused,
  onChanged: () => () => {},
  onControlChanged: () => () => {},
  onDocumentChanged: () => () => {},
  clearControls: () => {},
  endControl: () => {},
  close: () => Effect.void,
  clearAgentSession: () => Effect.void,
  shareTab: () => undefined,
  unshareThread: () => undefined,
  agentTab: () => null,
};

const ingress: MessagingIngress = {
  acquire: () => () => {},
  state: () => "online",
  onState: () => () => {},
  handle: () => {},
  telegram: { available: () => false, call: unused, download: unused, upload: unused },
  reconnect: () => {},
  discord: unused,
  onDiscordRoutes: () => () => {},
  onLinkedRoutes: () => () => {},
};

const slackPosts: string[] = [];
let nextTs = 1_700_000_000;
function posted(text: string): string {
  slackPosts.push(text);
  nextTs += 1;
  return `${nextTs}.000100`;
}

const adapter: MessagingAdapter = {
  platform: "slack",
  identify: () =>
    Effect.succeed({
      workspaceId: WORKSPACE,
      workspaceName: "Acme",
      botUserId: "UBOT",
      appId: "A-post-approval",
      missingScopes: [],
    }),
  post: (_target, body) => Effect.sync(() => posted(body.text)),
  edit: (_target, id) => Effect.succeed(id),
  remove: () => Effect.void,
  postPrivate: unused,
  react: () => Effect.void,
  postAnswer: (_target, markdown) => Effect.sync(() => posted(markdown)),
  upload: unused,
  history: () => Effect.succeed([]),
  recent: unused,
  download: unused,
  authorName: () => Effect.succeed("Tom"),
  placeName: () => Effect.succeed("#general"),
  places: () => Effect.succeed({ places: [{ id: PLACE, name: "#general", kind: "channel" }] }),
  mention: (userId) => `<@${userId}>`,
};

const driver: MessagingDriver = {
  platform: "slack",
  requiredCredential: "botToken",
  createAdapter: () => adapter,
  createTransport: () => ({
    start: (started) => started.state("connected"),
    reconnect: () => {},
    stop: () => Effect.void,
  }),
};

function memoryCredentials(): MessagingCredentials {
  const values = new Map<string, Record<string, string>>();
  return {
    keys: () => [...values.keys()],
    status: (connectionId) => (values.has(connectionId) ? "saved" : "missing"),
    get: (connectionId) => values.get(connectionId) ?? null,
    set: (connectionId, value) => Effect.sync(() => void values.set(connectionId, value)),
    clear: (connectionId) => Effect.sync(() => void values.delete(connectionId)),
    retain: (connectionIds) =>
      Effect.sync(() => {
        for (const key of values.keys()) if (!connectionIds.has(key)) values.delete(key);
      }),
  };
}

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

function toolLogs(): ToolLog[] {
  let text = "";
  try {
    text = readFileSync(fakeLog, "utf8");
  } catch {
    return [];
  }
  return text
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

const report: {
  calls: { name: string; success: boolean; text: string }[];
  checks: { name: string; passed: boolean }[];
  unverified: string[];
  passed: boolean;
  error?: string;
} = {
  calls: [],
  checks: [],
  unverified: [
    "A turn that answers a Slack, Discord, Telegram or WhatsApp message: it posts with no card, as before, and this check does not run one.",
    "The real platform APIs: a fake Slack adapter stands in for them.",
  ],
  passed: false,
};

function pass(name: string, condition: boolean, detail?: string) {
  report.checks.push({ name, passed: condition });
  assert.ok(condition, detail ? `${name}: ${detail}` : name);
}

let autoApprove = false;
await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const sidebar = new SidebarLayoutStore(join(userData, "sidebar-layout.json"));
const agents = new AgentService({
  store,
  mailbox,
  browser,
  sidebarLayout: sidebar,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  timezone: () => "UTC",
  approvalAutomation: {
    autoApproves: () => autoApprove,
    set: () => Effect.succeed({ defaultAutoApprove: autoApprove, autoApproveOverrides: {} }),
  },
});
const credentials = memoryCredentials();
const messaging = new MessagingService({
  threads: agents.messaging,
  agents: {
    listAgents: () => agents.listAgents(),
    respondToApproval: (input) => agents.respondToApproval(input),
    approvalExecutionThreadId: (requestId) => agents.approvalExecutionThreadId(requestId),
    onEvent: () => () => {},
    createAgentProfile: (input) => agents.createAgentProfile(input),
    createMemory: (input) => agents.createMemory(input),
    ensureDeletable: (agentId) => agents.ensureAgentDeletable(agentId),
    deleteAgent: (agentId) => agents.deleteAgent(agentId),
    sidebarChatIds: () => agents.sidebarChatIds(),
  },
  credentials,
  drivers: [driver],
  downloadsRoot: join(userData, "messaging-downloads"),
  ingress,
  sidebar,
});

const approvals: { requestId: string | number; reason: string | null }[] = [];
agents.on("event", (event) => {
  if (event.type === "approval") approvals.push({ requestId: event.approval.requestId, reason: event.approval.reason });
});

function idle(agentId: string) {
  return waitFor("the turn to end", () =>
    agents
      .listQueue(agentId)
      .deliveries.every((delivery) => !["queued", "starting", "running"].includes(delivery.status)),
  );
}

async function logged(name: string, before: number) {
  const entry = await waitFor(`${name} tool result`, () => toolLogs()[before]);
  const text = entry.result?.contentItems.map((item) => item.text).join("\n") ?? JSON.stringify(entry.error);
  report.calls.push({ name, success: entry.result?.success === true, text });
  return text;
}

interface ToolArgs {
  connection?: string;
  place?: string;
  text?: string;
  embeds?: { image: { url: string } }[];
  recipientAgentIds?: string[];
  title?: string;
  brief?: string;
  channelId?: string;
  recipientAgentId?: string;
  task?: string;
  expectedResult?: string;
  sourceMessageIds?: string[];
  __answer?: string;
  __wake?: string;
  __after?: string;
  __error?: string;
}

const callText = (tool: string, args: ToolArgs) =>
  `Do this step: <<ARGS${JSON.stringify({ __tool: tool, ...args })}ARGS>>`;

const packedCallText = (tool: string, args: ToolArgs) =>
  `Do this step: <<PACKED${Buffer.from(JSON.stringify({ __tool: tool, ...args })).toString("base64url")}PACKED>>`;

async function runRoutine(agentId: string, name: string, instruction: string) {
  const routine = agents.createRoutine({
    agentId,
    name,
    instruction,
    active: false,
    timezone: "UTC",
    schedule: { kind: "daily", time: "09:00" },
  });
  await runCauseEffect(agents.testRoutine({ agentId, routineId: routine.id }));
}

async function fromChat(name: string, agentId: string, tool: string, args: ToolArgs) {
  const before = toolLogs().length;
  await runCauseEffect(agents.sendMessage({ agentId, text: callText(tool, args) }, PERSON));
  return { result: logged(name, before), done: () => idle(agentId) };
}

try {
  await runCauseEffect(sidebar.initialize());
  await runCauseEffect(agents.initialize());
  const record = agents.messaging.store.ensureConnection("slack", WORKSPACE, "Acme");
  agents.messaging.store.updateConnection(record.connectionId, { enabled: true });
  await runCauseEffect(credentials.set(record.connectionId, { botToken: "fake-bot-token-for-post-approval" }));
  await runCauseEffect(messaging.start());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Writer",
      description: "Writer posts team updates.",
      avatarSeed: "writer",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await idle(agent.id);
  const post = (text: string) => ({ connection: record.connectionId, place: PLACE, text });

  const listed = await fromChat("list places", agent.id, "messaging_list_places", { connection: record.connectionId });
  await listed.result;
  await listed.done();
  pass("Listing places shows no card", approvals.length === 0, JSON.stringify(approvals));

  const declinedCall = await fromChat("post declined", agent.id, "messaging_post", post("Declined update"));
  const declinedCard = await waitFor("the card of the declined post", () => approvals[0]);
  pass("No post goes out while the card waits", slackPosts.length === 0, JSON.stringify(slackPosts));
  pass(
    "The card names the place, the workspace and the text",
    declinedCard.reason?.includes("#general") === true &&
      declinedCard.reason.includes("Acme (Slack)") &&
      declinedCard.reason.includes("Declined update"),
    String(declinedCard.reason),
  );
  await runCauseEffect(agents.respondToApproval({ requestId: declinedCard.requestId, decision: "decline" }));
  const declined = await declinedCall.result;
  await declinedCall.done();
  pass("A declined post does not go out", slackPosts.length === 0, JSON.stringify(slackPosts));
  pass("The agent learns that the user declined", declined.includes('"declined"'), declined);

  const acceptedCall = await fromChat("post accepted", agent.id, "messaging_post", post("Accepted update"));
  const acceptedCard = await waitFor("the card of the accepted post", () => approvals[1]);
  await runCauseEffect(agents.respondToApproval({ requestId: acceptedCard.requestId, decision: "accept" }));
  const accepted = await acceptedCall.result;
  await acceptedCall.done();
  pass("An accepted post goes out once", slackPosts.join("|") === "Accepted update", JSON.stringify(slackPosts));
  pass("The agent gets the posted result", accepted.includes('"posted":true'), accepted);

  autoApprove = true;
  const fullCall = await fromChat("post at full access", agent.id, "messaging_post", post("Full access update"));
  const fullCard = await waitFor("the card at Full access", () => approvals[2]);
  pass("Full access still shows the card before a post from chat", slackPosts.length === 1, JSON.stringify(slackPosts));
  await runCauseEffect(agents.respondToApproval({ requestId: fullCard.requestId, decision: "accept" }));
  await fullCall.result;
  await fullCall.done();
  pass("The post goes out after the card at Full access", slackPosts.at(-1) === "Full access update");

  autoApprove = false;
  const before = toolLogs().length;
  await runRoutine(agent.id, "Daily post", callText("messaging_post", post("Routine update")));
  const routineResult = await logged("post from a routine run", before);
  await idle(agent.id);
  pass(
    "A routine run posts with no card",
    approvals.length === 3 && slackPosts.at(-1) === "Routine update" && routineResult.includes('"posted":true'),
    JSON.stringify({ approvals: approvals.length, slackPosts, routineResult }),
  );

  const planner = await runCauseEffect(
    agents.createAgentProfile({ name: "Planner", description: "Planner", avatarSeed: "planner", avatarHue: null }),
  );
  const askWriter = (text: string) => callText("send_message", { recipientAgentIds: [agent.id], text });
  const settled = () => Promise.all([idle(planner.id), idle(agent.id)]);

  const steerDelivery = async (send: () => Promise<{ deliveries: { id: string }[] }>) => {
    const longTurn = await waitFor("the long turn of the teammate", () => {
      const running = agents.listQueue(agent.id).deliveries.find((delivery) => delivery.status === "running");
      return running?.turnId;
    });
    const delivery = (await send()).deliveries[0];
    assert.ok(delivery, "The message has no delivery.");
    await runCauseEffect(
      agents.steerQueuedMessage({ agentId: agent.id, deliveryId: delivery.id, expectedTurnId: longTurn }),
    );
  };
  const steerIntoLongTurn = (text: string) =>
    steerDelivery(() => runCauseEffect(agents.sendMessage({ agentId: agent.id, text }, PERSON)));

  const beforeTeammate = toolLogs().length;
  await runRoutine(planner.id, "Post through Writer", askWriter(packedCallText("messaging_post", post("Team update"))));
  await logged("routine asks a teammate", beforeTeammate);
  const teammateResult = await logged("post of the teammate that a routine asked", beforeTeammate + 1);
  await settled();
  pass(
    "A teammate that a routine asked posts with no card",
    approvals.length === 3 && slackPosts.at(-1) === "Team update" && teammateResult.includes('"posted":true'),
    JSON.stringify({ approvals: approvals.length, slackPosts, teammateResult }),
  );

  const beforeSteer = toolLogs().length;
  await runRoutine(planner.id, "Work through Writer", askWriter(HOLD_MARK));
  await logged("routine gives a teammate long work", beforeSteer);
  await steerIntoLongTurn(callText("messaging_post", post("Steered update")));
  const steeredCard = await waitFor("the card of the steered post", () => approvals[3]);
  pass(
    "A person's message in a turn that serves a routine still shows the card",
    steeredCard.reason?.includes("Steered update") === true && !slackPosts.includes("Steered update"),
    JSON.stringify({ reason: steeredCard.reason, slackPosts }),
  );
  await runCauseEffect(agents.respondToApproval({ requestId: steeredCard.requestId, decision: "decline" }));
  await logged("steered post declined", beforeSteer + 1);
  await settled();

  const editor = await runCauseEffect(
    agents.createAgentProfile({ name: "Editor", description: "Editor", avatarSeed: "editor", avatarHue: null }),
  );
  const beforeRelay = toolLogs().length;
  await runRoutine(planner.id, "Relay through Writer", askWriter(`${HOLD_MARK} again`));
  await logged("routine gives a teammate more long work", beforeRelay);
  await steerIntoLongTurn(
    callText("send_message", {
      recipientAgentIds: [editor.id],
      text: packedCallText("messaging_post", post("Relayed update")),
    }),
  );
  const relayedCard = await waitFor("the card of the relayed post", () => approvals[4]);
  pass(
    "A teammate that a person asked in a turn that serves a routine still shows the card",
    relayedCard.reason?.includes("Relayed update") === true && !slackPosts.includes("Relayed update"),
    JSON.stringify({ reason: relayedCard.reason, slackPosts }),
  );
  await runCauseEffect(agents.respondToApproval({ requestId: relayedCard.requestId, decision: "decline" }));
  await logged("relayed post declined", beforeRelay + 2);
  await settled();
  await idle(editor.id);

  const imageUrl = "https://example.com/launch.png";
  const imageCall = await fromChat("image embed", agent.id, "messaging_post", {
    connection: record.connectionId,
    place: PLACE,
    embeds: [{ image: { url: imageUrl } }],
  });
  const imageCard = await waitFor("the card of the image embed", () => approvals[5]);
  pass("The card shows the link of an embed image", imageCard.reason?.includes(imageUrl) === true);
  await runCauseEffect(agents.respondToApproval({ requestId: imageCard.requestId, decision: "decline" }));
  await imageCall.result;
  await imageCall.done();

  const postStep = (text: string, ending: Pick<ToolArgs, "__answer" | "__after"> = {}) =>
    packedCallText("messaging_post", { ...post(text), ...ending });
  const postsWithNoCard = async (name: string, updates: string[], start: () => Promise<unknown>) => {
    const cards = approvals.length;
    await start();
    await waitFor(name, () => approvals.length > cards || updates.every((update) => slackPosts.includes(update)));
    pass(name, approvals.length === cards, JSON.stringify({ cards: approvals.slice(cards), slackPosts }));
    await Promise.all([settled(), idle(editor.id)]);
  };
  const waitsForCard = async (name: string, update: string, start: () => Promise<unknown>) => {
    const cards = approvals.length;
    await start();
    const card = await waitFor(name, () => approvals[cards] ?? (slackPosts.includes(update) && { reason: null }));
    pass(name, card.reason?.includes(update) === true && !slackPosts.includes(update), JSON.stringify(slackPosts));
    if ("requestId" in card)
      await runCauseEffect(agents.respondToApproval({ requestId: card.requestId, decision: "decline" })).catch(
        (error) => assert.match(String(error), /no longer active/),
      );
    await Promise.all([settled(), idle(editor.id)]);
    return card.reason ?? "";
  };
  const ask = (text: string) => runCauseEffect(agents.sendMessage({ agentId: planner.id, text }, PERSON));
  const channelId = randomUUID();
  await runCauseEffect(
    agents.channels.command(
      {
        type: "save",
        operationId: randomUUID(),
        channelId,
        draft: {
          name: "updates",
          title: "",
          instructions: "",
          members: [{ agentId: editor.id }, { agentId: agent.id }],
          leadAgentId: editor.id,
        },
      },
      PERSON,
    ),
  );
  const listPlaces = { connection: record.connectionId };
  const inTask = (first: string, second: string) =>
    callText("start_task", { title: "Digest", brief: postStep(first, { __answer: postStep(second) }) });
  const inWake = (update: string) => callText("messaging_list_places", { ...listPlaces, __wake: postStep(update) });
  const inChannel = (first: string, second: string) =>
    callText("send_to_channel", {
      channelId,
      recipientAgentIds: [editor.id],
      text: postStep(first, { __answer: postStep(second) }),
    });

  await postsWithNoCard(
    "A task that a routine started, and the turn that gets its report, post with no card",
    ["Routine task update", "Routine report update"],
    () => runRoutine(planner.id, "Digest", inTask("Routine task update", "Routine report update")),
  );
  await postsWithNoCard("A turn that wakes up after a routine run posts with no card", ["Routine wake update"], () =>
    runRoutine(planner.id, "Wake", inWake("Routine wake update")),
  );
  await postsWithNoCard(
    "A channel that a routine asked, and the turn that gets its result, post with no card",
    ["Routine channel update", "Routine result update"],
    () => runRoutine(planner.id, "Channel", inChannel("Routine channel update", "Routine result update")),
  );
  const channelRoutine = async (
    textOf: (requestMessageId: string) => string,
    recipientAgentId: string | null = editor.id,
  ) => {
    const requestMessageId = randomUUID();
    await runCauseEffect(
      agents.channels.command(
        {
          type: "request",
          operationId: randomUUID(),
          channelId,
          text: textOf(requestMessageId),
          recipientAgentId,
          requestMessageId,
          origin: { kind: "routine", routineId: "routine-e2e", routineName: "Channel digest", runId: randomUUID() },
        },
        PERSON,
      ),
    );
    return requestMessageId;
  };
  const assignToWriter = (task: string) => (requestMessageId: string) =>
    callText("channel_assign", {
      recipientAgentId: agent.id,
      task,
      expectedResult: "The update is posted.",
      sourceMessageIds: [requestMessageId],
    });
  await postsWithNoCard("A channel routine run posts with no card", ["Channel routine update"], () =>
    channelRoutine(() => postStep("Channel routine update")),
  );
  await postsWithNoCard("A member that a channel routine run asked posts with no card", ["Member update"], () =>
    channelRoutine(assignToWriter(postStep("Member update"))),
  );
  const memberAnswerOf = async (requestMessageId: string) => {
    const answer = await waitFor("the member's answer", () => {
      const part = agents.channels.store
        .tasks(channelId)
        .find((task) => task.parentTaskId !== null && task.sourceMessageIds.includes(requestMessageId));
      return (
        part?.state === "completed" &&
        agents.channels.store.messages(channelId).find((message) => message.taskId === part.id)
      );
    });
    await idle(agent.id);
    return answer.id;
  };
  const sendInChannel = (text: string, replyToMessageId: string | null, recipientAgentId: string) =>
    runCauseEffect(
      agents.channels.command(
        {
          type: "send",
          operationId: randomUUID(),
          channelId,
          text,
          recipientAgentId,
          replyToMessageId,
          attachmentDraftIds: [],
        },
        PERSON,
      ),
    );
  const answerWith = (text: string) => callText("messaging_list_places", { ...listPlaces, __answer: postStep(text) });
  await waitsForCard(
    "A person's reply to a member's part of a channel routine run shows the card",
    "Reply update",
    async () => {
      const answerId = await memberAnswerOf(await channelRoutine(assignToWriter("Read the notes.")));
      await sendInChannel(postStep("Reply update"), answerId, agent.id);
    },
  );
  const leadMayPost = join(root, "lead-may-post");
  const leadHolds = packedCallText("messaging_list_places", {
    ...listPlaces,
    __answer: postStep("Lead update", { __after: leadMayPost }),
  });
  await waitsForCard(
    "The lead of a channel routine run shows the card after a person's reply to a member's part",
    "Lead update",
    async () => {
      const answerId = await memberAnswerOf(await channelRoutine(assignToWriter(leadHolds)));
      await waitFor("the lead's step", () => existsSync(`${leadMayPost}.waits`));
      await sendInChannel(
        callText("messaging_list_places", { ...listPlaces, __answer: "The date is added." }),
        answerId,
        agent.id,
      );
      await waitFor("the member's second turn", () =>
        agents.channels.store.messages(channelId).some((message) => message.message.text === "The date is added."),
      );
      await writeFile(leadMayPost, "");
    },
  );
  await waitsForCard(
    "The result of channel work of a routine that a person joined shows the card",
    "Returned update",
    async () => {
      await runRoutine(
        planner.id,
        "Joined channel",
        callText("send_to_channel", { channelId, recipientAgentIds: [editor.id], text: "Read the launch notes." }),
      );
      const request = await waitFor("the answered channel request", () =>
        agents.channels.store
          .tasks(channelId)
          .find((task) => task.instruction === "Read the launch notes." && task.state === "completed"),
      );
      await Promise.all([settled(), idle(editor.id)]);
      await sendInChannel(answerWith("Returned update"), request.requestMessageId, editor.id);
    },
  );
  await waitsForCard(
    "The result of the second member that a person joined shows the card",
    "Second return update",
    async () => {
      await runRoutine(
        planner.id,
        "Two members",
        callText("send_to_channel", {
          channelId,
          recipientAgentIds: [editor.id, agent.id],
          text: "Read the two plans.",
        }),
      );
      const answer = await waitFor("both answers", () => {
        const parts = agents.channels.store
          .tasks(channelId)
          .filter((task) => task.instruction === "Read the two plans.");
        const second = parts.find((task) => task.ownerAgentId === agent.id);
        return (
          parts.length === 2 &&
          parts.every((task) => task.state === "completed") &&
          agents.channels.store
            .messages(channelId)
            .find((message) => message.taskId === second?.id && message.author.kind === "agent")
        );
      });
      await Promise.all([settled(), idle(editor.id)]);
      await sendInChannel(answerWith("Second return update"), answer.id, agent.id);
    },
  );
  const mergeAndTransfer = async (update: string, text: string, ownerId: string, nextOwnerId: string) => {
    await runCauseEffect(
      agents.channels.command(
        {
          type: "send",
          operationId: randomUUID(),
          channelId,
          text,
          recipientAgentId: null,
          replyToMessageId: null,
          attachmentDraftIds: [],
        },
        PERSON,
      ),
    );
    const heldTask = (agentId: string) =>
      waitFor("a held turn of the person's request", () => {
        const assignments = agents.channels.store.assignments(channelId);
        return agents.channels.store
          .tasks(channelId)
          .find(
            (task) =>
              task.instruction === text &&
              task.ownerAgentId === agentId &&
              assignments.some((assignment) => assignment.taskId === task.id && assignment.turnId !== null),
          );
      });
    const open = await heldTask(ownerId);
    if (text.includes("@Editor @Writer")) {
      const other = await heldTask(nextOwnerId);
      await runCauseEffect(
        agents.channels.command(
          { type: "stop", operationId: randomUUID(), channelId, taskId: other.id, recipientAgentId: null },
          PERSON,
        ),
      );
    }
    await writeFile(mergeTask, open.id);
    await channelRoutine(
      (requestMessageId) =>
        callText("channel_transfer", {
          recipientAgentId: nextOwnerId,
          task: postStep(update),
          expectedResult: "The update is posted.",
          sourceMessageIds: [requestMessageId],
        }),
      null,
    );
  };
  await waitsForCard(
    "A transferred task that holds a person's request and a routine's request shows the card",
    "Merged update",
    () => mergeAndTransfer("Merged update", `@Editor ${HOLD_MARK} again again`, editor.id, agent.id),
  );
  await waitsForCard(
    "The same transfer by the second member that the person asked shows the card",
    "Second merged update",
    () =>
      mergeAndTransfer(
        "Second merged update",
        `@Editor @Writer ${HOLD_MARK} again again again ${HOLD_MARK} again again again again`,
        agent.id,
        editor.id,
      ),
  );
  for (let index = 0; index < INPUT_LIMITS.agents; index += 1)
    await runCauseEffect(
      agents.channels.postNote({ operationId: randomUUID(), channelId, author: PERSON, text: `Note ${index}` }),
    );
  const noteIds = agents.channels.store
    .messages(channelId)
    .flatMap((message) => (message.message.text.startsWith("Note ") ? [message.id] : []));
  const beforeLongTransfer = toolLogs().length;
  const longTransferId = await channelRoutine(() =>
    callText("channel_transfer", {
      recipientAgentId: agent.id,
      task: "Read all notes.",
      expectedResult: "The notes are read.",
      sourceMessageIds: noteIds,
    }),
  );
  const longTransfer = await logged("transfer with too many sources", beforeLongTransfer);
  await Promise.all([settled(), idle(editor.id)]);
  pass(
    "A transfer with too many sources is refused, and the channel stays readable",
    noteIds.length === INPUT_LIMITS.agents &&
      longTransfer.includes("Give fewer source messages") &&
      agents.channels.store.tasks(channelId).some((task) => task.requestMessageId === longTransferId),
    longTransfer,
  );
  await waitsForCard(
    "A message with no known source in a routine's turn shows the card",
    "Unknown update",
    async () => {
      await runRoutine(planner.id, "Unknown source", askWriter(`${HOLD_MARK}${" again".repeat(7)}`));
      await steerDelivery(() =>
        runCauseEffect(
          mailbox.enqueue({
            sender: { kind: "agent", agentId: agent.id },
            recipientAgentIds: [agent.id],
            text: postStep("Unknown update"),
            draftIds: [],
            replyToMessageId: null,
            expectsReply: false,
            idempotencyKey: "start-task:from-an-older-version",
          }),
        ),
      );
    },
  );
  const failsWith = (update: string) => askWriter(packedCallText("fail", { __error: postStep(update) }));
  await postsWithNoCard("A routine posts with no card after its teammate failed", ["Failed update"], () =>
    runRoutine(planner.id, "Failed teammate", failsWith("Failed update")),
  );
  await waitsForCard("A person's request shows the card after the teammate failed", "Asked failed update", () =>
    ask(failsWith("Asked failed update")),
  );
  const closedTask = (update: string, name: string, hold: string) => {
    const mark = `STEP-FILE-${name}`;
    writeFileSync(`${fakeLog}.${mark}`, JSON.stringify({ __tool: "messaging_post", ...post(update) }));
    return askWriter(packedCallText("start_task", { title: `Close ${mark}`, brief: `${HOLD_MARK}${hold}` }));
  };
  const closeHeldTask = async (start: () => Promise<unknown>) => {
    const before = toolLogs().length;
    await start();
    const started = await waitFor("the started task", () =>
      toolLogs()
        .slice(before)
        .flatMap((entry) => entry.result?.contentItems.map((item) => /"taskId":"([^"]+)"/.exec(item.text)?.[1]) ?? [])
        .find((taskId) => taskId !== undefined),
    );
    const heldTurn = database.connection.prepare(
      "SELECT 1 FROM projection_threads WHERE thread_id = (SELECT thread_id FROM projection_agent_threads WHERE thread_id = ?) AND active_turn_id IS NOT NULL",
    );
    await waitFor("the held turn of the task", () => heldTurn.get(started));
    await runCauseEffect(agents.closeTask({ agentId: agent.id, taskId: started }));
  };
  await postsWithNoCard("A teammate posts for a routine with no card after its task closed", ["Released update"], () =>
    closeHeldTask(() =>
      runRoutine(planner.id, "Closed task", closedTask("Released update", "routine", " again".repeat(5))),
    ),
  );
  await waitsForCard(
    "A teammate shows the card for a person's request after its task closed",
    "Asked released update",
    () => closeHeldTask(() => ask(closedTask("Asked released update", "person", " again".repeat(6)))),
  );
  const tellOwnChat = (update: string) =>
    callText("send_message", { recipientAgentIds: [editor.id], text: postStep(update) });
  await postsWithNoCard(
    "A note from a channel routine run to the agent's own chat posts with no card",
    ["Own update"],
    () => channelRoutine(() => tellOwnChat("Own update")),
  );
  await waitsForCard(
    "A note from a person's channel request to the agent's own chat shows the card",
    "Asked own update",
    () => sendInChannel(tellOwnChat("Asked own update"), null, editor.id),
  );
  const linked = await runCauseEffect(
    agents.createAgent({
      name: "Linked",
      description: "Linked keeps an old chat.",
      avatarSeed: "linked",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await idle(linked.id);
  const linkedThreadId = agents.listAgents().find((item) => item.id === linked.id)?.threadId;
  assert.ok(linkedThreadId, "The agent has no main chat.");
  const oldLink = agents.messaging.store.ensureLink({
    connectionId: record.connectionId,
    agentId: linked.id,
    platformChannelId: PLACE,
    threadKey: "old-thread",
    isDirect: false,
    title: "#general",
  });
  database.connection
    .prepare("UPDATE projection_messaging_threads SET thread_id = ? WHERE link_id = ?")
    .run(linkedThreadId, oldLink.linkId);
  await waitsForCard("A main chat that is also an old chat-app thread shows the card", "Linked update", () =>
    runCauseEffect(agents.sendMessage({ agentId: linked.id, text: postStep("Linked update") }, PERSON)),
  );
  await idle(linked.id);
  await waitsForCard("A task that a person asked for shows the card", "Asked task update", () =>
    ask(callText("start_task", { title: "Asked digest", brief: postStep("Asked task update") })),
  );
  await waitsForCard("A turn that wakes up after a person's request shows the card", "Asked wake update", () =>
    ask(inWake("Asked wake update")),
  );
  await waitsForCard("A channel that a person asked through an agent shows the card", "Asked channel update", () =>
    ask(
      callText("send_to_channel", {
        channelId,
        recipientAgentIds: [editor.id],
        text: postStep("Asked channel update"),
      }),
    ),
  );
  const lines = "First line\n\n- Second line";
  const longReason = await waitsForCard("A post with more than one line shows the card", lines, () =>
    ask(postStep(lines)),
  );
  pass(
    "The card of a post with more than one line is translated",
    localizeSourceText(longReason, "de") === `In #general in Acme (Slack) posten:\n${lines}`,
    localizeSourceText(longReason, "de"),
  );

  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await runCauseEffect(messaging.stop()).catch(() => {});
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
