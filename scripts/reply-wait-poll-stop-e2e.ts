import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { getRecord, getString, isRecord } from "../src/backend/protocol";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/reply-wait-poll-stop-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-reply-wait-poll-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const logPath = join(root, "protocol.jsonl");
const controlPath = join(root, "control.json");
const fakeCodex = join(root, "codex");
const MAX_POLLS = 20;
const WORK_STEPS = 12;

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
process.env.OPENBOT_FAKE_CODEX_LOG = logPath;
process.env.OPENBOT_FAKE_CODEX_CONTROL = controlPath;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { workStepKey } = await import("../src/backend/agent/thread-items");
const { observedQuery, startClaudeAgent } = await import("./claude-agent-harness");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_CODEX = `#!/usr/bin/env node
const fs = require("node:fs");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.172.0\\n");
  process.exit(0);
}
const MAX_POLLS = ${MAX_POLLS};
const WORK_STEPS = ${WORK_STEPS};
const workTurns = new Map();
const checkItems = new Map();
const requestPlans = new Map();
const RESULTS = { release: "TEAMMATE-RESULT the report is fine.", early: "EARLY-RESULT the report is early.", pair: "PAIR-RESULT one part is fine." };
const requestNext = (threadId, turnId) => {
  const plan = requestPlans.get(turnId);
  const teammate = plan.teammates.shift();
  callTool(threadId, turnId, "openbot.send_message", { recipientAgentIds: [teammate], text: "TEAMMATE-" + plan.scenario + "-" + plan.teammates.length + " please check the report.", expectsReply: true });
};
const log = (entry) => fs.appendFileSync(process.env.OPENBOT_FAKE_CODEX_LOG, JSON.stringify(entry) + "\\n");
const control = () => JSON.parse(fs.readFileSync(process.env.OPENBOT_FAKE_CODEX_CONTROL, "utf8"));
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
let buffer = "";
let threads = 0;
let turns = 0;
let items = 0;
let calls = 0;
let ownRequestId = null;
const toolCalls = new Map();
const pollCounts = new Map();
const endedTurns = new Set();
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const textOf = (input) => (input || []).filter((part) => part.type === "text").map((part) => part.text).join("\\n");
const userItem = (threadId, turnId, input) => {
  const item = { type: "userMessage", id: "user-" + (++items), content: input };
  write({ method: "item/started", params: { threadId, turnId, item } });
  write({ method: "item/completed", params: { threadId, turnId, item } });
};
const finishTurn = (threadId, turnId, text) => {
  if (endedTurns.has(turnId)) return;
  endedTurns.add(turnId);
  const item = { type: "agentMessage", id: "message-" + turnId, text, phase: "final_answer" };
  write({ method: "item/completed", params: { threadId, turnId, item } });
  write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
};
const toolItem = (threadId, turnId, fields) => {
  const item = { id: "step-" + (++items), status: "completed", ...fields };
  write({ method: "item/started", params: { threadId, turnId, item: { ...item, status: "inProgress" } } });
  write({ method: "item/completed", params: { threadId, turnId, item } });
};
const callTool = (threadId, turnId, name, args, finishes = false) => {
  const id = "tool-" + (++calls);
  toolCalls.set(id, { threadId, turnId, name, finishes });
  write({ id, method: "item/tool/call", params: { threadId, turnId, callId: "call-" + calls, namespace: "openbot", tool: "tool_call", arguments: { name, arguments: args } } });
};
const poll = (threadId, turnId) => {
  if (endedTurns.has(turnId)) return;
  const count = (pollCounts.get(turnId) || 0) + 1;
  pollCounts.set(turnId, count);
  if (workTurns.has(turnId)) {
    if (count > WORK_STEPS) return finishTurn(threadId, turnId, "All parts are done.");
    const numbers = workTurns.get(turnId) === "NUMBERS";
    toolItem(threadId, turnId, numbers
      ? { type: "commandExecution", command: "python3 next_batch.py", aggregatedOutput: "processed batch " + count + " of 12", exitCode: 0 }
      : { type: "commandExecution", command: "build part-" + "abcdefghijklmnop"[count], aggregatedOutput: "ok", exitCode: 0 });
  } else {
    if (count > MAX_POLLS) return finishTurn(threadId, turnId, "Still no news.");
    toolItem(threadId, turnId, { type: "mcpToolCall", server: "muse", tool: "bash", arguments: JSON.stringify({ command: "sleep 15; cat journal.md", description: "Look again " + "abcdefghijklmnopqrstuvwxyz"[count] }), result: JSON.stringify({ chunk_id: "exec-" + count + "-1", output: "no news" }) });
    toolItem(threadId, turnId, { type: "mcpToolCall", server: "muse", tool: "report_progress", arguments: JSON.stringify({ text: "No news at check " + "abcdefghijklmnopqrstuvwxyz"[count] }), result: "" });
  }
  const item = { type: "mcpToolCall", id: "step-" + (++items), server: "muse", tool: "mcp__openbot__tool_call", arguments: JSON.stringify({ name: "openbot.history_read", arguments: {} }) };
  write({ method: "item/started", params: { threadId, turnId, item: { ...item, status: "inProgress" } } });
  checkItems.set(turnId, { ...item, status: "completed", result: "history " + "abcdefghijklmnopqrstuvwxyz"[count] });
  log({ method: "check", params: { threadId } });
  callTool(threadId, turnId, "openbot.history_read", {});
};
const finishOnRelease = (threadId, turnId, key = "release") => {
  const timer = setInterval(() => {
    if (!control()[key]) return;
    clearInterval(timer);
    finishTurn(threadId, turnId, RESULTS[key]);
  }, 25);
};
const answerOnRelease = (threadId, turnId) => {
  const timer = setInterval(() => {
    if (!control().answerTo) return;
    clearInterval(timer);
    callTool(threadId, turnId, "openbot.send_message", { recipientAgentIds: [control().answerTo], text: "TEAMMATE-ANSWER done." }, true);
  }, 25);
};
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
      write({ id: message.id, result: { thread: { id: threadId, turns: [] } } });
      return;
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
      userItem(threadId, turnId, params.input);
      const text = textOf(params.input);
      if (text.includes("ASK-AND-POLL")) return callTool(threadId, turnId, "openbot.send_message", { recipientAgentIds: [control().recipient], text: "TEAMMATE-REQUEST please check the report.", expectsReply: true });
      if (text.includes("PAIR-RESULT") || text.includes("ANY-NEWS")) return setTimeout(() => poll(threadId, turnId), 300);
      const [, scenario, teammates] = /ASK-(WORK|NUMBERS|EARLY|LATER|PAIR) (\\S+)/.exec(text) || [];
      if (scenario) {
        if (scenario === "WORK" || scenario === "NUMBERS") workTurns.set(turnId, scenario);
        requestPlans.set(turnId, { scenario, teammates: teammates.split(",") });
        return requestNext(threadId, turnId);
      }
      if (text.includes("TEAMMATE-EARLY")) return finishOnRelease(threadId, turnId, "early");
      if (text.includes("TEAMMATE-PAIR-1")) return finishOnRelease(threadId, turnId, "pair");
      if (/TEAMMATE-(LAST|WORK|NUMBERS|LATER|PAIR)/.test(text)) return;
      if (text.includes("the report is early")) return finishTurn(threadId, turnId, "Read the early reply.");
      if (text.includes("TEAMMATE-ANSWER"))
        return callTool(threadId, turnId, "openbot.send_message", { recipientAgentIds: [control().recipient], text: "TEAMMATE-LAST please check the first request again.", replyToMessageId: ownRequestId });
      if (text.includes("TEAMMATE-FOLLOW-UP")) return answerOnRelease(threadId, turnId);
      if (text.includes("TEAMMATE-RESULT")) {
        ownRequestId = /This replies to message: (\\S+)/.exec(text)[1];
        const replyToMessageId = /Message ID: (\\S+)/.exec(text)[1];
        return callTool(threadId, turnId, "openbot.send_message", { recipientAgentIds: [control().recipient], text: "TEAMMATE-FOLLOW-UP please check it again.", replyToMessageId });
      }
      if (text.includes("TEAMMATE-REQUEST")) return finishOnRelease(threadId, turnId);
      setTimeout(() => finishTurn(threadId, turnId, "Answered."), 30);
      return;
    }
    case "turn/steer":
      return write({ id: message.id, error: { code: -32600, message: "no active turn to steer" } });
    case "turn/interrupt": {
      endedTurns.add(params.turnId);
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
      if (message.method && message.id !== undefined) {
        log({ method: message.method, id: message.id, params: message.params ?? null });
        answer(message);
      } else if (!message.method && toolCalls.has(message.id)) {
        const call = toolCalls.get(message.id);
        toolCalls.delete(message.id);
        log({ method: "tool-result", id: message.id, params: { threadId: call.threadId, turnId: call.turnId, name: call.name, result: message.result ?? null } });
        const checkItem = checkItems.get(call.turnId);
        if (checkItem && !endedTurns.has(call.turnId)) write({ method: "item/completed", params: { threadId: call.threadId, turnId: call.turnId, item: checkItem } });
        checkItems.delete(call.turnId);
        const plan = requestPlans.get(call.turnId);
        if (plan?.teammates.length > 0) requestNext(call.threadId, call.turnId);
        else if (plan?.scenario === "LATER" || plan?.scenario === "PAIR") finishTurn(call.threadId, call.turnId, "I asked for the report.");
        else if (call.finishes) finishTurn(call.threadId, call.turnId, "Answered the follow-up.");
        else setTimeout(() => poll(call.threadId, call.turnId), 40);
      } else log({ method: message.method ?? null, id: message.id ?? null, params: message.params ?? null });
    }
    newline = buffer.indexOf("\\n");
  }
});
`;

const STAND_IN_CLAUDE = `#!${process.execPath}
const { randomUUID } = require("node:crypto");
const write = (message) => process.stdout.write(JSON.stringify({ ...message, uuid: randomUUID(), parent_tool_use_id: null, session_id: sessionId }) + "\\n");
const args = process.argv.slice(2);
const sessionId = args[args.indexOf("--session-id") + 1] || randomUUID();
const step = (id, name, input, content) => {
  write({ type: "assistant", message: { id: "msg_" + id, type: "message", role: "assistant", model: "claude-opus-5-6", content: [{ type: "tool_use", id, name, input }], stop_reason: "tool_use", usage: { input_tokens: 1, output_tokens: 1 } } });
  write({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, content }] } });
};
require("node:readline").createInterface({ input: process.stdin }).on("line", (line) => {
  const message = JSON.parse(line);
  if (message.type === "control_request")
    return process.stdout.write(JSON.stringify({ type: "control_response", response: { subtype: "success", request_id: message.request_id, response: { commands: [], models: [], agents: [], account: {} } } }) + "\\n");
  if (message.type !== "user") return;
  step("edit-1", "Edit", { file_path: "/tmp/report.md", old_string: "one", new_string: "two" }, "The file was updated.");
  step("edit-2", "Edit", { file_path: "/tmp/report.md", old_string: "two", new_string: "three" }, "The file was updated.");
  step("read-1", "Read", { file_path: "/tmp/journal.md" }, "1 no news");
  step("read-2", "Read", { file_path: "/tmp/journal.md" }, "1 no news");
  step("bash-1", "Bash", { command: "sleep 15; cat journal.md", description: "Check again" }, "no news");
  step("bash-2", "Bash", { command: "sleep 15; cat journal.md", description: "Wait for the reply" }, "no news");
  step("check-1", "mcp__openbot__tool_call", { name: "openbot.history_read", arguments: {} }, "history a");
  write({ type: "result", subtype: "success", is_error: false, result: "Done.", user_message_uuid: message.uuid, user_message_uuids: [message.uuid], terminal_reason: "completed", duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 }, permission_denials: [] });
});
`;

interface ToolResultEntry {
  name: string;
  text: string;
}

const report: {
  sendMessageNote: string | null;
  pollResults: string[];
  interruptedAfterPolls: number | null;
  firstDeliveryStatus: string | null;
  wakeTurnInput: string | null;
  followUpNote: string | null;
  answerNote: string | null;
  ownRequestFollowUpNote: string | null;
  workTurns: Record<string, { checks: number; notes: number; interrupts: number }>;
  laterTurnChecks: number | null;
  secondTeammateChecks: number | null;
  chatAppRequest: { checks: number; notes: number; interrupts: number } | null;
  claudeSteps: Record<string, string | null> | null;
  earlyReply: { checksBeforeReply: number; checks: number; nextTurnHasReply: boolean } | null;
  passed: boolean;
  error?: string;
} = {
  sendMessageNote: null,
  pollResults: [],
  interruptedAfterPolls: null,
  firstDeliveryStatus: null,
  wakeTurnInput: null,
  followUpNote: null,
  answerNote: null,
  ownRequestFollowUpNote: null,
  workTurns: {},
  laterTurnChecks: null,
  secondTeammateChecks: null,
  chatAppRequest: null,
  claudeSteps: null,
  earlyReply: null,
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

function entries(method: string, threadId: string): unknown[] {
  return completeLines(readFileSync(logPath, "utf8"))
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line))
    .filter(
      (entry) =>
        isRecord(entry) &&
        getString(entry, "method") === method &&
        getString(getRecord(entry, "params"), "threadId") === threadId,
    )
    .map((entry) => getRecord(entry, "params"));
}

function toolResults(threadId: string): ToolResultEntry[] {
  return entries("tool-result", threadId).map((params) => {
    const result = getRecord(params, "result");
    const items = isRecord(result) && Array.isArray(result.contentItems) ? result.contentItems : [];
    return {
      name: getString(params, "name") ?? "",
      text: items.flatMap((item) => (isRecord(item) && typeof item.text === "string" ? [item.text] : [])).join("\n"),
    };
  });
}

function assertStoppedBeforeLastResult(threadId: string): void {
  const steps = completeLines(readFileSync(logPath, "utf8"))
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line))
    .filter((entry) => getString(getRecord(entry, "params"), "threadId") === threadId);
  const stop = steps.findIndex((entry) => getString(entry, "method") === "turn/interrupt");
  const results = steps.slice(0, stop).filter((entry) => {
    const params = getRecord(entry, "params");
    return getString(entry, "method") === "tool-result" && getString(params, "name") === "openbot.history_read";
  });
  const checks = entries("check", threadId).length;
  assert.equal(results.length, checks - 1, "the agent got the result of the last check before the stop");
}

async function checksAtStop(label: string, threadId: string): Promise<number> {
  await waitFor(`OpenBot to stop ${label}`, () => entries("turn/interrupt", threadId).length === 1);
  assertStoppedBeforeLastResult(threadId);
  return entries("check", threadId).length;
}

function checksOf(threadId: string): string[] {
  return toolResults(threadId)
    .filter((result) => result.name === "openbot.history_read")
    .map((result) => result.text);
}

async function askTeammates(
  scenario: "WORK" | "NUMBERS" | "EARLY" | "LATER" | "PAIR" | "CHAT-APP",
  teammates = 1,
): Promise<{ agentId: string; threadId: string; teammateIds: string[] }> {
  const create = (name: string, initialMessage: string) =>
    runCauseEffect(
      agents.createAgent({
        name,
        description: "Takes part in the reply wait check.",
        avatarSeed: name.toLowerCase().replaceAll(" ", "-"),
        avatarHue: null,
        initialMessage,
      }),
    );
  const ids: string[] = [];
  for (let index = 0; index < teammates; index += 1) {
    const teammate = await create(`${scenario} teammate ${index}`, "Hello.");
    await waitFor(
      "the new teammate to be free",
      () => agents.listQueue(teammate.id).deliveries[0]?.status === "completed",
    );
    ids.push(teammate.id);
  }
  const coordinator = await create(`${scenario} coordinator`, `ASK-${scenario} ${ids.join(",")}`);
  const threadId = await waitFor(
    "the new coordinator session",
    () => store.activeProviderSession(coordinator.id)?.externalSessionId,
  );
  return { agentId: coordinator.id, threadId, teammateIds: ids };
}

async function claudeStepKeys(): Promise<Record<string, string | null>> {
  const executable = join(root, "claude");
  await writeFile(executable, STAND_IN_CLAUDE, { mode: 0o755 });
  const agent = startClaudeAgent(
    { executable, version: "2.1.329", source: "system" },
    observedQuery(() => {}),
    { userSetup: false, requestTimeoutMs: 20_000 },
  );
  const keys: Record<string, string | null> = {};
  agent.client.on("notification", ({ method, params }) => {
    const item = method === "item/completed" ? getRecord(params, "item") : null;
    const [id, type] = [getString(item, "id"), getString(item, "type")];
    if (item && id && type === "toolCall") keys[id] = workStepKey({ ...item, type });
  });
  try {
    const threadId = await agent.startThread({ cwd: root, model: "claude-opus-5-6", developerInstructions: "Test." });
    await agent.runTurn(threadId, "claude-opus-5-6", "Do the steps.");
  } finally {
    await agent.stop();
  }
  return keys;
}

function sentNotes(threadId: string): (string | null)[] {
  return toolResults(threadId)
    .filter((result) => result.name === "openbot.send_message")
    .map((result) => getString(JSON.parse(result.text), "note") ?? null);
}

function inputText(params: unknown): string {
  const input = isRecord(params) && Array.isArray(params.input) ? params.input : [];
  return input.flatMap((part) => (isRecord(part) && typeof part.text === "string" ? [part.text] : [])).join("\n");
}

async function waitFor<T>(
  label: string,
  read: () => T | null | undefined | false | Promise<T | null | undefined | false>,
  timeoutMs = 30_000,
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

try {
  await runCauseEffect(agents.initialize());
  const recipient = await runCauseEffect(
    agents.createAgent({
      name: "Reply teammate",
      description: "Answers a request after the script releases it.",
      avatarSeed: "reply-teammate",
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await waitFor("the first teammate answer", () => {
    const deliveries = agents.listQueue(recipient.id).deliveries;
    return deliveries.length === 1 && deliveries[0]?.status === "completed";
  });
  await writeFile(controlPath, JSON.stringify({ recipient: recipient.id }));
  const coordinator = await runCauseEffect(
    agents.createAgent({
      name: "Reply coordinator",
      description: "Sends a request and then keeps checking for the reply.",
      avatarSeed: "reply-coordinator",
      avatarHue: null,
      initialMessage: "ASK-AND-POLL now.",
    }),
  );
  const threadId = await waitFor("the coordinator session", () => {
    const session = store.activeProviderSession(coordinator.id)?.externalSessionId;
    return session && entries("turn/start", session).length === 1 ? session : null;
  });
  await waitFor("OpenBot to stop the polling turn", () => entries("turn/interrupt", threadId).length === 1);
  const polls = toolResults(threadId)
    .filter((result) => result.name === "openbot.history_read")
    .map((result) => result.text);
  report.sendMessageNote = sentNotes(threadId)[0] ?? null;
  report.pollResults = polls;
  report.interruptedAfterPolls = entries("check", threadId).length;
  assert.ok(report.sendMessageNote?.includes("end your turn"), "send_message gave no note to end the turn");
  assert.equal(report.interruptedAfterPolls, 8, "OpenBot did not stop the turn at the eighth check");
  assertStoppedBeforeLastResult(threadId);
  for (const [index, text] of polls.entries()) {
    const [history = "", ...notes] = text.split("\n");
    assert.ok(isRecord(JSON.parse(history)), `poll ${index + 1} did not get the history result`);
    const noted = notes.some((note) => note.includes("Do not check again"));
    assert.equal(noted, index >= 2, `poll ${index + 1} ${noted ? "got" : "did not get"} the reply wait note`);
  }
  const firstDelivery = await waitFor("the first coordinator message to end", () => {
    const delivery = agents.listQueue(coordinator.id).deliveries[0];
    return delivery && delivery.status !== "running" && delivery.status !== "starting" ? delivery : null;
  });
  report.firstDeliveryStatus = firstDelivery.status;
  assert.equal(firstDelivery.status, "completed", "the stopped turn did not end as completed");
  await writeFile(controlPath, JSON.stringify({ recipient: recipient.id, release: true }));
  const wakeInput = await waitFor("the reply to start a coordinator turn", () => {
    const starts = entries("turn/start", threadId);
    return starts.length >= 2 ? inputText(starts[1]) : null;
  });
  report.wakeTurnInput = wakeInput;
  assert.ok(wakeInput.includes("TEAMMATE-RESULT"), "the coordinator turn after the stop has no teammate reply");
  assert.ok(
    wakeInput.includes("kept checking for a teammate reply"),
    "the coordinator turn after the stop has no stop note",
  );
  await waitFor(
    "OpenBot to stop the turn that polls after a follow-up",
    () => entries("turn/interrupt", threadId).length === 2,
  );
  report.followUpNote = sentNotes(threadId)[1] ?? null;
  assert.ok(report.followUpNote?.includes("end your turn"), "the follow-up request got no note to end the turn");
  await writeFile(controlPath, JSON.stringify({ recipient: recipient.id, release: true, answerTo: coordinator.id }));
  const recipientThreadId = store.activeProviderSession(recipient.id)?.externalSessionId;
  assert.ok(recipientThreadId, "the teammate has no session");
  const answers = await waitFor("the teammate to answer the follow-up", () => {
    const notes = sentNotes(recipientThreadId);
    return notes.length > 0 ? notes : null;
  });
  report.answerNote = answers[0] ?? null;
  assert.equal(report.answerNote, null, "an answer to a teammate got the note of a new request");
  await waitFor(
    "OpenBot to stop the turn that polls after a follow-up on its own request",
    () => entries("turn/interrupt", threadId).length === 3,
  );
  report.ownRequestFollowUpNote = sentNotes(threadId)[2] ?? null;
  assert.ok(
    report.ownRequestFollowUpNote?.includes("end your turn"),
    "the follow-up on the own request got no note to end the turn",
  );

  for (const scenario of ["WORK", "NUMBERS"] as const) {
    const worker = await askTeammates(scenario);
    await waitFor("the turn with real work to end", () => {
      const delivery = agents.listQueue(worker.agentId).deliveries[0];
      return delivery?.status === "completed" && checksOf(worker.threadId).length >= WORK_STEPS;
    });
    const checks = checksOf(worker.threadId);
    const notes = checks.filter((text) => text.includes("Do not check again")).length;
    const interrupts = entries("turn/interrupt", worker.threadId).length;
    report.workTurns[scenario] = { checks: checks.length, notes, interrupts };
    assert.deepEqual(report.workTurns[scenario], { checks: WORK_STEPS, notes: WORK_STEPS - 2, interrupts: 0 });
  }

  const early = await askTeammates("EARLY");
  await waitFor("four checks before the early reply", () => checksOf(early.threadId).length >= 4);
  const checksBeforeReply = checksOf(early.threadId).length;
  await writeFile(controlPath, JSON.stringify({ recipient: recipient.id, release: true, early: true }));
  const checks = await checksAtStop("the turn that polls while the reply waits in the queue", early.threadId);
  const nextInput = await waitFor("the early reply to start a turn", () => {
    const starts = entries("turn/start", early.threadId);
    return starts.length >= 2 ? inputText(starts[1]) : null;
  });
  report.earlyReply = { checksBeforeReply, checks, nextTurnHasReply: nextInput.includes("EARLY-RESULT") };
  assert.equal(checks, 8, "an early reply changed the stop");
  assert.ok(report.earlyReply.nextTurnHasReply, "the turn after the stop has no early reply");

  const later = await askTeammates("LATER");
  await waitFor(
    "the turn that asked to end",
    () => agents.listQueue(later.agentId).deliveries[0]?.status === "completed",
  );
  await runCauseEffect(agents.sendMessage({ agentId: later.agentId, text: "ANY-NEWS?" }));
  report.laterTurnChecks = await checksAtStop("the turn of a later user message", later.threadId);
  assert.ok(report.laterTurnChecks <= 9, "a later turn is not stopped after eight checks with no new work");

  const pair = await askTeammates("PAIR", 2);
  await waitFor(
    "the turn that asked two teammates to end",
    () => agents.listQueue(pair.agentId).deliveries[0]?.status === "completed",
  );
  await writeFile(controlPath, JSON.stringify({ recipient: recipient.id, release: true, early: true, pair: true }));
  report.secondTeammateChecks = await checksAtStop("the turn that waits for the second teammate", pair.threadId);
  assert.ok(report.secondTeammateChecks <= 9, "the wait for a second teammate is not stopped");

  const chatApp = await askTeammates("CHAT-APP");
  await waitFor(
    "the first turn of the chat-app agent to end",
    () => agents.listQueue(chatApp.agentId).deliveries[0]?.status === "completed",
  );
  await runCauseEffect(
    mailbox.enqueue({
      sender: { kind: "agent", agentId: chatApp.agentId },
      recipientAgentIds: chatApp.teammateIds,
      text: "TEAMMATE-LATER please check the report.",
      sourcePaths: [],
      idempotencyKey: "chat-app-request",
      messagingReturn: { linkId: "link", authorId: "author", authorName: "Ada", platformMessageId: "1" },
    }),
  );
  await runCauseEffect(agents.sendMessage({ agentId: chatApp.agentId, text: "ANY-NEWS?" }));
  await waitFor("the main chat turn to end by itself", () => {
    const deliveries = agents.listQueue(chatApp.agentId).deliveries;
    return deliveries.length >= 2 && deliveries.every(({ status }) => status === "completed");
  });
  report.chatAppRequest = {
    checks: checksOf(chatApp.threadId).length,
    notes: checksOf(chatApp.threadId).filter((text) => text.includes("Do not check again")).length,
    interrupts: entries("turn/interrupt", chatApp.threadId).length,
  };
  assert.deepEqual(report.chatAppRequest, { checks: MAX_POLLS, notes: 0, interrupts: 0 });

  report.claudeSteps = await claudeStepKeys();
  const { "edit-1": firstEdit, "edit-2": secondEdit, "read-1": firstRead, "read-2": secondRead } = report.claudeSteps;
  assert.ok(firstEdit && secondEdit && firstEdit !== secondEdit, "two Claude edits of one file count as one step");
  assert.ok(firstRead && firstRead === secondRead, "a repeated Claude read with the same result counts as new work");
  assert.ok(report.claudeSteps["bash-1"], "a Claude command has no step key");
  assert.equal(report.claudeSteps["bash-1"], report.claudeSteps["bash-2"], "a new description makes a new Claude step");
  assert.equal(report.claudeSteps["check-1"], null, "a Claude reply check counts as work");
  const titledCommand = (title: string) =>
    workStepKey({
      type: "toolCall",
      toolKind: "execute",
      name: title,
      arguments: { command: "sleep 15; cat journal.md", description: title },
      result: "no news",
    });
  assert.equal(titledCommand("Check again"), titledCommand("Wait for the reply"), "a new title makes a new step");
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
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
