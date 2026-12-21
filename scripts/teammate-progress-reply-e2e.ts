import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { THREAD_TITLE_MARKER } from "../src/backend/agent/thread-title";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/teammate-progress-reply-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-teammate-progress-reply-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const install = join(root, "antigravity");
const fakeAgy = join(install, "1.5.4", "bin", "antigravity");
const logPath = join(root, "agy.jsonl");
const NL = "\n";
const SAME_TURN_RESULT = ["Status: done", "Result: SAME-TURN-RESULT", "Evidence: none"].join(NL);
const DIRECT_RESULT = ["**Status:** done", "Result: DIRECT-RESULT", "Evidence: none"].join(NL);

process.env.HOME = home;
process.env.GEMINI_HOME = join(home, ".gemini");
process.env.OPENBOT_ANTIGRAVITY_PATH = fakeAgy;
process.env.FAKE_AGY_LOG = logPath;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_AGY = `#!/usr/bin/env node
const fs = require("node:fs");
const NL = String.fromCharCode(10);
if (process.argv[2] === "--version") {
  process.stdout.write("1.5.4" + NL);
  process.exit(0);
}
const log = (entry) => fs.appendFileSync(process.env.FAKE_AGY_LOG, JSON.stringify(entry) + NL);
const write = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + NL);
const MODELS = ["gemini-asker", "gemini-ack", "gemini-result"];
const servers = new Map();
const current = new Map();
let sessions = 0;
const setup = (sessionId) => ({ sessionId, models: { availableModels: MODELS.map((modelId) => ({ modelId, name: modelId })), currentModelId: current.get(sessionId) ?? MODELS[0] } });
const update = (sessionId, value) => write({ method: "session/update", params: { sessionId, update: value } });
async function bridge(server, session, body) {
  const headers = { "content-type": "application/json", accept: "application/json, text/event-stream" };
  for (const header of server.headers ?? []) headers[header.name] = header.value;
  if (session.id) headers["mcp-session-id"] = session.id;
  const response = await fetch(server.url, { method: "POST", headers, body: JSON.stringify({ jsonrpc: "2.0", ...body }) });
  session.id = response.headers.get("mcp-session-id") ?? session.id;
  return response.text();
}
async function sendMessage(sessionId, args) {
  const server = (servers.get(sessionId) ?? []).find((entry) => entry.name === "openbot");
  const session = { id: null };
  await bridge(server, session, { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fake-agy", version: "1" } } });
  await bridge(server, session, { method: "notifications/initialized" });
  await bridge(server, session, { id: 2, method: "tools/call", params: { name: "tool_call", arguments: { name: "openbot.send_message", arguments: args } } });
}
const after = (text, prefix) => {
  const start = text.lastIndexOf(prefix);
  if (start < 0) return undefined;
  const from = start + prefix.length;
  return text.slice(from, text.indexOf('"', from));
};
function prompt(message, params, text) {
  const sessionId = params.sessionId;
  const model = current.get(sessionId) ?? MODELS[0];
  log({ model, text });
  const done = (answer) => {
    update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: answer } });
    write({ id: message.id, result: { stopReason: "end_turn" } });
  };
  const marker = text.lastIndexOf("--- current message ---");
  const latest = marker < 0 ? text : text.slice(marker);
  if (model === "gemini-asker" && latest.includes("ASK-TEAMMATE ")) {
    const recipient = latest.slice(latest.lastIndexOf("ASK-TEAMMATE ")).split(NL)[0].split(" ")[1];
    return sendMessage(sessionId, { recipientAgentIds: [recipient], text: "PING-NOW", expectsReply: true }).then(() => done("Asked."));
  }
  if (latest.includes("PING-NOW") && model !== "gemini-asker") {
    const sender = after(latest, 'recipientAgentIds ["');
    const replyTo = after(latest, 'replyToMessageId "');
    if (model === "gemini-ack")
      return sendMessage(sessionId, { recipientAgentIds: [sender], text: "ON-IT", replyToMessageId: replyTo, expectsReply: false }).then(() => done(${JSON.stringify(SAME_TURN_RESULT)}));
    return sendMessage(sessionId, { recipientAgentIds: [sender], text: ${JSON.stringify(DIRECT_RESULT)}, replyToMessageId: replyTo, expectsReply: false }).then(() => done("Sent."));
  }
  done("Noted.");
}
function handle(message) {
  const params = message.params ?? {};
  if (message.id === undefined) return;
  if (message.method === "initialize")
    return write({ id: message.id, result: { protocolVersion: 1, authMethods: [], agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } } } });
  if (message.method === "session/new") {
    const sessionId = "agy-" + process.pid + "-" + ++sessions;
    servers.set(sessionId, params.mcpServers ?? []);
    return write({ id: message.id, result: setup(sessionId) });
  }
  if (message.method === "session/resume" || message.method === "session/load") {
    servers.set(params.sessionId, params.mcpServers ?? []);
    return write({ id: message.id, result: setup(params.sessionId) });
  }
  if (message.method === "session/set_model") {
    current.set(params.sessionId, params.modelId);
    return write({ id: message.id, result: {} });
  }
  if (message.method === "session/prompt") {
    const text = params.prompt.map((block) => block.text ?? "").join("");
    if (text.includes(${JSON.stringify(THREAD_TITLE_MARKER)})) {
      update(params.sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: '{"title":"Work"}' } });
      return write({ id: message.id, result: { stopReason: "end_turn" } });
    }
    return prompt(message, params, text);
  }
  write({ id: message.id, result: {} });
}
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf(NL)) >= 0) {
    const line = buffer.slice(0, index);
    buffer = buffer.slice(index + 1);
    if (line.trim()) handle(JSON.parse(line));
  }
});
setInterval(() => {}, 1000);
`;

interface CaseReport {
  name: string;
  replies: string[];
  progressReplies: boolean[];
  askerSawProgressNote: boolean;
  passed: boolean;
}

const report: { cases: CaseReport[]; passed: boolean; error?: string } = { cases: [], passed: false };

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

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

function prompts(): { model: string; text: string }[] {
  let text = "";
  try {
    text = readFileSync(logPath, "utf8");
  } catch {
    return [];
  }
  return completeLines(text)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

await mkdir(join(install, "1.5.4", "bin"), { recursive: true });
await writeFile(fakeAgy, FAKE_AGY, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "antigravity",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "antigravity"),
});

const idle = (agentId: string) =>
  agents
    .listQueue(agentId)
    .deliveries.every((delivery) => !["queued", "starting", "running"].includes(delivery.status));

try {
  await runCauseEffect(agents.initialize());
  const createAgent = async (name: string, model: string) => {
    const agent = await runCauseEffect(
      agents.createAgent({
        name,
        description: "Works with a teammate.",
        avatarSeed: model,
        avatarHue: null,
        provider: "antigravity",
        model,
        initialMessage: "Hello.",
      }),
    );
    await waitFor(`${name}: the first turn`, () => idle(agent.id));
    return agent;
  };
  const asker = await createAgent("Asker", "gemini-asker");

  const askTeammate = async (name: string, model: string, replyCount: number): Promise<CaseReport> => {
    const teammate = await createAgent(name, model);
    const before = prompts().length;
    await runCauseEffect(agents.sendMessage({ agentId: asker.id, text: `ASK-TEAMMATE ${teammate.id}` }));
    const teammateReplies = () =>
      agents
        .listQueue(asker.id)
        .deliveries.filter((delivery) => delivery.sender.kind === "agent" && delivery.sender.agentId === teammate.id);
    await waitFor(`${name}: ${replyCount} replies`, () => teammateReplies().length >= replyCount);
    await waitFor(`${name}: both agents idle`, () => idle(asker.id) && idle(teammate.id));
    const replies = teammateReplies();
    const result: CaseReport = {
      name,
      replies: replies.map((delivery) => delivery.text),
      progressReplies: replies.map((delivery) => mailbox.isProgressReply(delivery.messageId)),
      askerSawProgressNote: prompts()
        .slice(before)
        .some((entry) => entry.model === "gemini-asker" && entry.text.includes("progress note")),
      passed: false,
    };
    report.cases.push(result);
    return result;
  };

  const acked = await askTeammate("teammate acknowledges, then finishes in the same turn", "gemini-ack", 2);
  assert.deepEqual(
    acked.replies,
    ["ON-IT", SAME_TURN_RESULT],
    "The asker gets the acknowledgement and then the result of the turn.",
  );
  assert.deepEqual(acked.progressReplies, [true, false], "Only the acknowledgement is a progress note.");
  assert.equal(acked.askerSawProgressNote, true, "The asker reads the acknowledgement as a progress note.");
  acked.passed = true;

  const answered = await askTeammate("teammate sends its result with a Status line", "gemini-result", 1);
  assert.deepEqual(answered.replies, [DIRECT_RESULT], "The asker gets exactly one reply.");
  assert.deepEqual(answered.progressReplies, [false], "A reply with a Status line is the result.");
  assert.equal(answered.askerSawProgressNote, false, "The asker reads the result as a result.");
  answered.passed = true;

  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
