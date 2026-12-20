import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, WORKFLOW_BUILDER_AGENT_ID } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { getRecord, getString, isRecord } from "../src/backend/protocol";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/workflow-builder-peer-tools-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-builder-peer-tools-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const logPath = join(root, "protocol.jsonl");
const controlPath = join(root, "control.json");
const fakeCodex = join(root, "codex");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
process.env.OPENBOT_FAKE_CODEX_LOG = logPath;
process.env.OPENBOT_FAKE_CODEX_CONTROL = controlPath;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_CODEX = `#!/usr/bin/env node
const fs = require("node:fs");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.172.0\\n");
  process.exit(0);
}
const log = (entry) => fs.appendFileSync(process.env.OPENBOT_FAKE_CODEX_LOG, JSON.stringify(entry) + "\\n");
const control = () => JSON.parse(fs.readFileSync(process.env.OPENBOT_FAKE_CODEX_CONTROL, "utf8"));
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
let buffer = "";
let threads = 0;
let turns = 0;
const pending = new Map();
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const textOf = (input) => (input || []).filter((part) => part.type === "text").map((part) => part.text).join("\\n");
const finishTurn = (threadId, turnId, text) => {
  const item = { type: "agentMessage", id: "message-" + turnId, text, phase: "final_answer" };
  write({ method: "item/completed", params: { threadId, turnId, item } });
  write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
};
const callTools = (threadId, turnId, calls) => {
  const ids = calls.map((call) => "tool-" + turnId + ":" + call.label);
  pending.set(turnId, { threadId, open: new Set(ids) });
  calls.forEach((call, index) => {
    const request = { id: ids[index], method: "item/tool/call", params: { threadId, turnId, callId: ids[index], namespace: "openbot", tool: call.tool, arguments: call.arguments } };
    log({ method: request.method, id: request.id, params: request.params, result: null, error: null });
    write(request);
  });
};
const peerCalls = (peer) => [
  { label: "send_message", tool: "send_message", arguments: { recipientAgentIds: [peer], text: "PEER-NOTE from the caller.", expectsReply: false } },
  { label: "tool_call-send_message", tool: "tool_call", arguments: { name: "openbot.send_message", arguments: { recipientAgentIds: [peer], text: "PEER-NOTE through tool_call.", expectsReply: false } } },
  { label: "send_to_channel", tool: "send_to_channel", arguments: { channelId: "no-channel", text: "Channel work." } },
  { label: "interrupt_agent", tool: "interrupt_agent", arguments: { agentId: peer, reason: "Stop." } },
  { label: "list_agents", tool: "list_agents", arguments: {} },
];
const answer = (message) => {
  const params = message.params || {};
  switch (message.method) {
    case "initialize": return write({ id: message.id, result: {} });
    case "account/read": return write({ id: message.id, result: { account: { type: "chatgpt", email: "codex@example.com" } } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: "gpt-5.5", displayName: "GPT-5.5" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": return write({ id: message.id, result: config });
    case "config/batchWrite": return write({ id: message.id, result: {} });
    case "thread/start":
    case "thread/resume": {
      const threadId = message.method === "thread/start" ? "thread-" + (++threads) : params.threadId;
      return write({ id: message.id, result: { thread: { id: threadId, turns: [] } } });
    }
    case "thread/name/set": return write({ id: message.id, result: {} });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/turns/list":
    case "thread/items/list": return write({ id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/start": {
      const turnId = "turn-" + (++turns);
      const threadId = params.threadId;
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId, turn: { id: turnId } } });
      const text = textOf(params.input);
      if (text.includes("CALL-PEER-TOOLS")) return callTools(threadId, turnId, peerCalls(control().peer));
      return setTimeout(() => finishTurn(threadId, turnId, "Done."), 20);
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
      log({ method: message.method ?? null, id: message.id ?? null, params: message.params ?? null, result: message.result ?? null, error: message.error ?? null });
      if (message.method && message.id !== undefined) answer(message);
      else if (!message.method) {
        for (const [turnId, turn] of pending) {
          if (!turn.open.delete(message.id)) continue;
          if (turn.open.size === 0) {
            pending.delete(turnId);
            finishTurn(turn.threadId, turnId, "Tools called.");
          }
        }
      }
    }
    newline = buffer.indexOf("\\n");
  }
});
`;

const LABELS = ["send_message", "tool_call-send_message", "send_to_channel", "interrupt_agent", "list_agents"] as const;
type Label = (typeof LABELS)[number];

interface ToolOutcome {
  success: boolean | null;
  text: string;
}

interface CaseReport {
  caller: string;
  outcomes: Partial<Record<Label, ToolOutcome>>;
  peerNotes: number;
  passed: boolean;
}

const report: { refusal: string; cases: CaseReport[]; passed: boolean; error?: string } = {
  refusal: sourceText("error.backend.workflowBuilderPeerTool"),
  cases: [],
  passed: false,
};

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

function logEntries(): unknown[] {
  return completeLines(readFileSync(logPath, "utf8"))
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line));
}

function toolOutcomes(threadId: string): Partial<Record<Label, ToolOutcome>> {
  const entries = logEntries();
  const outcomes: Partial<Record<Label, ToolOutcome>> = {};
  for (const label of LABELS) {
    const reply = entries.find(
      (entry) =>
        isRecord(entry) &&
        getString(entry, "method") === null &&
        typeof entry.id === "string" &&
        entry.id.endsWith(`:${label}`) &&
        entries.some(
          (call) =>
            isRecord(call) &&
            getString(call, "method") === "item/tool/call" &&
            call.id === entry.id &&
            getString(getRecord(call, "params"), "threadId") === threadId,
        ),
    );
    if (!isRecord(reply)) continue;
    const result = getRecord(reply, "result");
    outcomes[label] = {
      success: typeof result?.success === "boolean" ? result.success : null,
      text: JSON.stringify(reply.result ?? reply.error),
    };
  }
  return outcomes;
}

async function waitFor<T>(
  label: string,
  read: () => T | null | undefined | false | Promise<T | null | undefined | false>,
  timeoutMs = 20_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
await writeFile(controlPath, JSON.stringify({}));
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  busyMessageMode: () => "steer",
});

async function runCaller(callerId: string, peerId: string): Promise<CaseReport> {
  await writeFile(controlPath, JSON.stringify({ peer: peerId }));
  await runCauseEffect(agents.sendMessage({ agentId: callerId, text: "CALL-PEER-TOOLS now." }));
  const threadId = await waitFor(`${callerId}: the provider thread`, () => {
    return store.activeProviderSession(callerId)?.externalSessionId;
  });
  const outcomes = await waitFor(`${callerId}: all tool results`, () => {
    const current = toolOutcomes(threadId);
    return LABELS.every((label) => current[label]) ? current : null;
  });
  await waitFor(
    `${callerId}: the idle conversation`,
    async () => (await runCauseEffect(agents.readConversation(callerId))).activeTurnId === null,
  );
  const peerSnapshot = await runCauseEffect(agents.readConversation(peerId));
  const result: CaseReport = {
    caller: callerId,
    outcomes,
    peerNotes: peerSnapshot.messages.filter((message) => message.text.includes("PEER-NOTE")).length,
    passed: false,
  };
  report.cases.push(result);
  return result;
}

try {
  await runCauseEffect(agents.initialize());
  await runCauseEffect(store.getOrCreate(WORKFLOW_BUILDER_AGENT_ID, "Workflow builder", "Workflow builder"));
  const peer = await runCauseEffect(
    agents.createAgent({
      name: "Peer",
      description: "Receives messages from other agents.",
      avatarSeed: "peer",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  const teammate = await runCauseEffect(
    agents.createAgent({
      name: "Teammate",
      description: "A normal agent that messages the peer.",
      avatarSeed: "teammate",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  for (const agent of [peer, teammate])
    await waitFor(`${agent.name}: the first answer`, () =>
      agents.listQueue(agent.id).deliveries.every((delivery) => delivery.status === "completed"),
    );

  const builderCase = await runCaller(WORKFLOW_BUILDER_AGENT_ID, peer.id);
  for (const label of ["send_message", "tool_call-send_message", "send_to_channel", "interrupt_agent"] as const) {
    const outcome = builderCase.outcomes[label];
    assert.equal(outcome?.success, false, `builder: ${label} was not refused`);
    assert.ok(outcome?.text.includes(report.refusal), `builder: ${label} has another error: ${outcome?.text}`);
  }
  assert.equal(builderCase.outcomes.list_agents?.success, true, "builder: list_agents stopped working");
  assert.equal(builderCase.peerNotes, 0, "builder: a message reached the peer");
  builderCase.passed = true;

  const teammateCase = await runCaller(teammate.id, peer.id);
  assert.equal(teammateCase.outcomes.send_message?.success, true, "teammate: send_message failed");
  assert.equal(teammateCase.outcomes["tool_call-send_message"]?.success, true, "teammate: tool_call failed");
  for (const label of LABELS) {
    assert.ok(
      !teammateCase.outcomes[label]?.text.includes(report.refusal),
      `teammate: ${label} got the builder refusal`,
    );
  }
  await waitFor("teammate: both notes reach the peer", async () => {
    const snapshot = await runCauseEffect(agents.readConversation(peer.id));
    return snapshot.messages.filter((message) => message.text.includes("PEER-NOTE")).length >= 2;
  });
  teammateCase.passed = true;
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  writeFileSync(join(OUT, "protocol.jsonl"), readFileSync(logPath, "utf8"));
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
