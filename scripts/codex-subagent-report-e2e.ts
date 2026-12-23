import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { isRecord } from "../src/backend/protocol";

const OUT = resolve(import.meta.dirname, "../.openbot-build/codex-subagent-report-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-codex-subagent-report-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const turnLog = join(root, "turns.json");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
process.env.FAKE_CODEX_TURN_LOG = turnLog;
const secret = ["ghp", "A1b2C3d4E5f6".repeat(3)].join("_");
process.env.FAKE_SECRET = secret;
const MEMBER = { id: "member-remote", name: "Sam" };
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_CODEX = `#!/usr/bin/env node
const { appendFileSync, existsSync, writeFileSync } = require("node:fs");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.172.0\\n");
  process.exit(0);
}
const config = { config: { mcp_servers: {} }, layers: [] };
let buffer = "";
let turns = 0;
let tokens = 100;
let threads = 0;
let endWorking = () => {};
const toolAnswers = new Map();
const callTool = (threadId, turnId, tool) =>
  new Promise((done) => {
    const id = "tool-" + (toolAnswers.size + 1);
    toolAnswers.set(id, done);
    write({ id, method: "item/tool/call", params: { threadId, turnId, callId: id, namespace: "openbot", tool, arguments: {} } });
  });
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const step = (ms) => new Promise((done) => setTimeout(done, ms));
const activity = (threadId, turnId, child, kind) => {
  const item = { type: "subAgentActivity", id: "activity-" + child + "-" + kind, kind, agentThreadId: child, agentPath: "/root/" + child };
  write({ method: "item/started", params: { threadId, turnId, item } });
  write({ method: "item/completed", params: { threadId, turnId, item } });
};
const startChild = (threadId, turnId, child) => {
  activity(threadId, turnId, child, "started");
  write({ method: "turn/started", params: { threadId: child, turn: { id: child + "-turn", status: "inProgress" } } });
};
const endChild = (threadId, turnId, child, answer, status) => {
  write({ method: "item/completed", params: { threadId: child, turnId: child + "-turn", item: { type: "agentMessage", id: child + "-answer", text: answer } } });
  write({ method: "item/started", params: { threadId, turnId, item: { type: "subAgentActivity", id: "activity-" + child + "-completed", kind: "completed", agentThreadId: child, agentPath: "/root/" + child } } });
  write({ method: "turn/completed", params: { threadId: child, turn: { id: child + "-turn", status } } });
  write({ method: "item/completed", params: { threadId, turnId, item: { type: "subAgentActivity", id: "activity-" + child + "-completed", kind: "completed", agentThreadId: child, agentPath: "/root/" + child } } });
};
const startLinkedChild = async (threadId, turnId, child) => {
  startChild(threadId, turnId, child);
  while (!(await callTool(child, child + "-turn", "read_agent")).success) await step(20);
};
const finish = (threadId, turnId, text) => {
  write({ method: "item/completed", params: { threadId, turnId, item: { type: "agentMessage", id: "answer-" + turnId, text, phase: "final_answer" } } });
  write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
};
async function runTurn(threadId, turnId, input) {
  const seen = (marker) => input.includes(marker);
  const facts = { a: seen("RESULT_A"), b: seen("RESULT_B"), c: seen("RESULT_C"), d: seen("RESULT_D"), e: seen("RESULT_E"), framed: seen("Subagent report from OpenBot") };
  if (seen("AFTER_ENDED")) {
    finish(threadId, turnId, "Facts: " + JSON.stringify(facts));
    return;
  }
  if (seen("ROUTINE_CHILD")) {
    startChild(threadId, turnId, "child-q");
    await step(20);
    finish(threadId, turnId, "One subagent runs.");
    writeFileSync(process.env.FAKE_CODEX_TURN_LOG + ".ROUTINE_CHILD", turnId);
    return;
  }
  const usage = (added = 10) => {
    tokens += added;
    const count = { totalTokens: tokens, inputTokens: tokens, cachedInputTokens: 0, outputTokens: 0, reasoningOutputTokens: 0 };
    write({ method: "thread/tokenUsage/updated", params: { threadId, turnId, tokenUsage: { total: count, last: { ...count, totalTokens: 10, inputTokens: 10 }, modelContextWindow: null } } });
  };
  const answerItem = (id, text) => ({ type: "agentMessage", id: id + turnId, text, phase: "final_answer" });
  if (seen("RESULT_R")) {
    const listed = await callTool(threadId, turnId, "list_agents");
    writeFileSync(process.env.FAKE_CODEX_TURN_LOG + ".LISTED", JSON.stringify(listed));
    finish(threadId, turnId, "Reported.");
    return;
  }
  if (seen("FINAL_CASE")) {
    await startLinkedChild(threadId, turnId, "child-r");
    await startLinkedChild(threadId, turnId, "child-t");
    usage();
    write({ method: "item/started", params: { threadId, turnId, item: answerItem("answer-", "") } });
    await step(50);
    endChild(threadId, turnId, "child-r", "RESULT_R with key " + process.env.FAKE_SECRET + " end.", "completed");
    await step(50);
    write({ method: "item/completed", params: { threadId, turnId, item: answerItem("answer-", "Two subagents run.") } });
    usage();
    write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
    await step(150);
    endChild(threadId, turnId, "child-t", "RESULT_T after the turn.", "completed");
    return;
  }
  if (["RESULT_V", "RESULT_W", "RESULT_X", "RESULT_Y", "RESULT_1"].some((name) => seen(name))) return finish(threadId, turnId, "Reported.");
  if (seen("IN_FLIGHT_CASE")) {
    await startLinkedChild(threadId, turnId, "child-v");
    usage();
    write({ method: "item/completed", params: { threadId: "child-v", turnId: "child-v-turn", item: { type: "agentMessage", id: "v-answer", text: "RESULT_V after the request started." } } });
    write({ method: "turn/completed", params: { threadId: "child-v", turn: { id: "child-v-turn", status: "completed" } } });
    write({ method: "item/started", params: { threadId, turnId, item: answerItem("answer-", "") } });
    activity(threadId, turnId, "child-v", "completed");
    await step(50);
    write({ method: "item/completed", params: { threadId, turnId, item: answerItem("answer-", "The final text.") } });
    usage();
    write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
    return;
  }
  if (seen("RESUMED_CASE")) {
    await startLinkedChild(threadId, turnId, "child-1");
    write({ method: "item/completed", params: { threadId: "child-1", turnId: "child-1-turn", item: { type: "agentMessage", id: "1-note", text: "OLD_NOTE before the interrupt." } } });
    activity(threadId, turnId, "child-1", "interrupted");
    await step(50);
    write({ method: "turn/completed", params: { threadId: "child-1", turn: { id: "child-1-turn", status: "interrupted" } } });
    await step(50);
    activity(threadId, turnId, "child-1", "interacted");
    write({ method: "turn/started", params: { threadId: "child-1", turn: { id: "child-1-turn", status: "inProgress" } } });
    while (!(await callTool("child-1", "child-1-turn", "read_agent")).success) await step(20);
    finish(threadId, turnId, "The subagent works again.");
    await step(150);
    endChild(threadId, turnId, "child-1", "RESULT_1 after new work.", "completed");
    return;
  }
  if (seen("REPEATED_COUNT_CASE")) {
    usage();
    await startLinkedChild(threadId, turnId, "child-y");
    endChild(threadId, turnId, "child-y", "RESULT_Y while the last request runs.", "completed");
    await step(50);
    usage(0);
    write({ method: "item/started", params: { threadId, turnId, item: answerItem("answer-", "") } });
    usage();
    finish(threadId, turnId, "The final text.");
    return;
  }
  if (seen("WAITED_CASE")) {
    const spawn = { type: "collabAgentToolCall", id: "spawn-z", tool: "spawnAgent", senderThreadId: threadId, prompt: "Count.", model: "gpt-5.5" };
    write({ method: "turn/started", params: { threadId: "child-z", turn: { id: "child-z-turn", status: "inProgress" } } });
    write({ method: "item/completed", params: { threadId, turnId, item: { ...spawn, status: "completed", receiverThreadIds: ["child-z"], agentsStates: { "child-z": { status: "running", message: null } } } } });
    while (!(await callTool("child-z", "child-z-turn", "read_agent")).success) await step(20);
    write({ method: "item/completed", params: { threadId: "child-z", turnId: "child-z-turn", item: { type: "agentMessage", id: "z-answer", text: "RESULT_Z that the wait returned." } } });
    write({ method: "turn/completed", params: { threadId: "child-z", turn: { id: "child-z-turn", status: "completed" } } });
    write({ method: "turn/started", params: { threadId: "child-2", turn: { id: "child-2-turn", status: "inProgress" } } });
    write({ method: "item/completed", params: { threadId, turnId, item: { ...spawn, id: "spawn-2", status: "completed", receiverThreadIds: ["child-2"], agentsStates: { "child-2": { status: "running", message: null } } } } });
    while (!(await callTool("child-2", "child-2-turn", "read_agent")).success) await step(20);
    write({ method: "item/completed", params: { threadId: "child-2", turnId: "child-2-turn", item: { type: "agentMessage", id: "2-answer", text: "RESULT_Z2 of the failed subagent." } } });
    write({ method: "turn/completed", params: { threadId: "child-2", turn: { id: "child-2-turn", status: "failed" } } });
    await step(100);
    write({ method: "item/completed", params: { threadId, turnId, item: { ...spawn, id: "wait-z", tool: "wait", status: "failed", receiverThreadIds: ["child-z", "child-2"], agentsStates: { "child-z": { status: "completed", message: "RESULT_Z that the wait returned." }, "child-2": { status: "errored", message: "It failed." } } } } });
    usage();
    write({ method: "item/started", params: { threadId, turnId, item: answerItem("answer-", "") } });
    finish(threadId, turnId, "The subagent is done.");
    return;
  }
  if (seen("UNSAVED_END_CASE")) {
    const spawn = { type: "collabAgentToolCall", id: "spawn-4", tool: "spawnAgent", status: "completed", senderThreadId: threadId, prompt: "Count.", model: "gpt-5.5", receiverThreadIds: ["child-4"] };
    write({ method: "turn/started", params: { threadId: "child-4", turn: { id: "child-4-turn", status: "inProgress" } } });
    write({ method: "item/completed", params: { threadId, turnId, item: { ...spawn, agentsStates: { "child-4": { status: "running", message: null } } } } });
    while (!(await callTool("child-4", "child-4-turn", "read_agent")).success) await step(20);
    write({ method: "turn/completed", params: { threadId: "child-4", turn: { id: "child-4-turn", status: "completed" } } });
    await step(150);
    write({ method: "item/completed", params: { threadId, turnId, item: answerItem("answer-", "The subagent is done.") } });
    await step(150);
    writeFileSync(process.env.FAKE_CODEX_TURN_LOG + ".UNSAVED_END_CASE", turnId);
    while (!existsSync(process.env.FAKE_CODEX_TURN_LOG + ".END")) await step(20);
    write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
    return;
  }
  if (["RESULT_5", "RESULT_6"].some((name) => seen(name))) return finish(threadId, turnId, "Reported.");
  if (seen("FOLLOW_UP_CASE")) {
    const five = { threadId: "child-5" };
    await startLinkedChild(threadId, turnId, "child-5");
    activity(threadId, turnId, "child-5", "interacted");
    finish(threadId, turnId, "The subagent has two parts.");
    await step(150);
    endChild(threadId, turnId, "child-5", "RESULT_5 of the first part.", "completed");
    write({ method: "turn/started", params: { ...five, turn: { id: "child-5-next", status: "inProgress" } } });
    await step(300);
    write({ method: "item/completed", params: { ...five, turnId: "child-5-next", item: { type: "agentMessage", id: "5-next", text: "RESULT_6 of the second part." } } });
    write({ method: "turn/completed", params: { ...five, turn: { id: "child-5-next", status: "completed" } } });
    activity(threadId, turnId, "child-5", "completed");
    return;
  }
  if (seen("OLD_TOOLS_CASE")) {
    const spawn = { type: "collabAgentToolCall", id: "spawn-3", tool: "spawnAgent", status: "completed", senderThreadId: threadId, prompt: "Count.", model: "gpt-5.5", receiverThreadIds: ["child-3"] };
    write({ method: "turn/started", params: { threadId: "child-3", turn: { id: "child-3-turn", status: "inProgress" } } });
    write({ method: "item/completed", params: { threadId, turnId, item: { ...spawn, agentsStates: { "child-3": { status: "running", message: null } } } } });
    while (!(await callTool("child-3", "child-3-turn", "read_agent")).success) await step(20);
    usage();
    write({ method: "item/completed", params: { threadId: "child-3", turnId: "child-3-turn", item: { type: "agentMessage", id: "3-answer", text: "RESULT_3 during a command." } } });
    write({ method: "turn/completed", params: { threadId: "child-3", turn: { id: "child-3-turn", status: "completed" } } });
    await step(50);
    usage();
    write({ method: "item/started", params: { threadId, turnId, item: answerItem("answer-", "") } });
    finish(threadId, turnId, "The subagent is done.");
    return;
  }
  if (seen("EARLY_END_CASE")) {
    const child = { threadId: "child-x", turnId: "child-x-turn" };
    write({ method: "turn/started", params: { threadId: "child-x", turn: { id: "child-x-turn", status: "inProgress" } } });
    write({ method: "item/completed", params: { ...child, item: { type: "agentMessage", id: "x-answer", text: "RESULT_X before the link." } } });
    write({ method: "turn/completed", params: { threadId: "child-x", turn: { id: "child-x-turn", status: "completed" } } });
    await step(100);
    activity(threadId, turnId, "child-x", "started");
    activity(threadId, turnId, "child-x", "completed");
    finish(threadId, turnId, "One subagent runs.");
    return;
  }
  if (seen("CUT_CASE")) {
    await startLinkedChild(threadId, turnId, "child-w");
    endChild(threadId, turnId, "child-w", "RESULT_W before the process ended.", "completed");
    await step(200);
    process.exit(1);
  }
  if (seen("RESULT_U")) return finish(threadId, turnId, "Reported.");
  if (seen("FAILED_CASE")) {
    await startLinkedChild(threadId, turnId, "child-u");
    endChild(threadId, turnId, "child-u", "RESULT_U before the turn failed.", "completed");
    await step(50);
    write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "failed", error: { message: "The model stopped." } } } });
    return;
  }
  if (seen("DELIVERED_CASE")) {
    await startLinkedChild(threadId, turnId, "child-s");
    usage();
    const command = { type: "commandExecution", id: "command-" + turnId, command: "sleep 1", status: "inProgress" };
    write({ method: "item/started", params: { threadId, turnId, item: command } });
    await step(50);
    endChild(threadId, turnId, "child-s", "RESULT_S that Codex gives to the model.", "completed");
    await step(50);
    write({ method: "item/completed", params: { threadId, turnId, item: { ...command, status: "completed" } } });
    usage();
    write({ method: "item/started", params: { threadId, turnId, item: answerItem("answer-", "") } });
    finish(threadId, turnId, "The subagent is done.");
    return;
  }
  const hold = ["ROUTINE_HOLD", "LATER_HOLD"].find((name) => seen(name));
  if (hold) {
    writeFileSync(process.env.FAKE_CODEX_TURN_LOG + "." + hold, turnId);
    return;
  }
  if (seen("Run two subagents.")) {
    startChild(threadId, turnId, "child-a");
    startChild(threadId, turnId, "child-b");
    await step(20);
    finish(threadId, turnId, "Two subagents run.");
    await step(150);
    endChild(threadId, turnId, "child-a", "RESULT_A from the first subagent.", "completed");
    await step(300);
    endChild(threadId, turnId, "child-b", "RESULT_B from the second subagent.", "completed");
    return;
  }
  if (seen("STOP_CASE")) {
    startChild(threadId, turnId, "child-c");
    await step(20);
    finish(threadId, turnId, "One subagent runs.");
    await step(150);
    endChild(threadId, turnId, "child-c", "RESULT_C from the stopped subagent.", "interrupted");
    writeFileSync(process.env.FAKE_CODEX_TURN_LOG + ".stopped", "1");
    return;
  }
  if (seen("LOST_CASE")) {
    startChild(threadId, turnId, "child-d");
    startChild(threadId, turnId, "child-e");
    await step(20);
    finish(threadId, turnId, "Two subagents run.");
    await step(150);
    endChild(threadId, turnId, "child-d", "RESULT_D from the subagent that finished.", "completed");
    await step(150);
    writeFileSync(process.env.FAKE_CODEX_TURN_LOG + ".lost", "1");
    process.exit(1);
  }
  if (seen("INTERRUPT_CASE")) {
    startChild(threadId, turnId, "child-g");
    startChild(threadId, turnId, "child-h");
    await step(20);
    finish(threadId, turnId, "Two subagents run.");
    await step(150);
    endChild(threadId, turnId, "child-g", "RESULT_G from the subagent that finished.", "completed");
    await step(150);
    activity(threadId, turnId, "child-h", "interrupted");
    write({ method: "turn/completed", params: { threadId: "child-h", turn: { id: "child-h-turn", status: "interrupted" } } });
    return;
  }
  const held = [["USER_STOP", "i", "j"], ["ROUTINE_STOP", "k", "l"], ["LATER_STOP", "m", "n"], ["ENDED_STOP", "o", "p"]].find(([name]) => seen(name));
  if (held) {
    const [name, finished, working] = held;
    startChild(threadId, turnId, "child-" + finished);
    startChild(threadId, turnId, "child-" + working);
    await step(20);
    finish(threadId, turnId, "Two subagents run.");
    await step(150);
    endChild(threadId, turnId, "child-" + finished, "RESULT_" + finished.toUpperCase() + " from the subagent that finished.", "completed");
    await step(150);
    endWorking = () => endChild(threadId, turnId, "child-" + working, "RESULT_" + working.toUpperCase(), "completed");
    writeFileSync(process.env.FAKE_CODEX_TURN_LOG + "." + name, turnId);
    return;
  }
  if (seen("END_WORKING")) {
    finish(threadId, turnId, "The other subagent ends.");
    await step(150);
    endWorking();
    return;
  }
  if (seen("QUIET_CASE")) {
    startChild(threadId, turnId, "child-f");
    await step(20);
    finish(threadId, turnId, "One subagent runs.");
    await step(150);
    endChild(threadId, turnId, "child-f", "RESULT_F from the subagent.", "completed");
    return;
  }
  if (seen("RESULT_F")) {
    write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
    return;
  }
  finish(threadId, turnId, "Facts: " + JSON.stringify(facts));
}
const answer = (message) => {
  const params = message.params || {};
  switch (message.method) {
    case "initialize": return write({ id: message.id, result: {} });
    case "account/read": return write({ id: message.id, result: { account: { type: "chatgpt", email: "codex@example.com" } } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: "gpt-6.2-astra", displayName: "GPT-6.2 Astra" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": return write({ id: message.id, result: config });
    case "config/batchWrite": return write({ id: message.id, result: {} });
    case "thread/start": return write({ id: message.id, result: { thread: { id: "thread-" + process.pid + "-" + ++threads, turns: [] } } });
    case "thread/resume": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/archive": return write({ id: message.id, result: {} });
    case "thread/turns/list":
    case "thread/items/list": return write({ id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/interrupt": {
      write({ id: message.id, result: {} });
      return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: params.turnId, status: "interrupted" } } });
    }
    case "turn/start": {
      const input = JSON.stringify(params.input || []);
      appendFileSync(process.env.FAKE_CODEX_TURN_LOG, JSON.stringify(input) + "\\n");
      const turnId = "turn-" + process.pid + "-" + ++turns;
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      void runTurn(params.threadId, turnId, input);
      return;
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
      else if (toolAnswers.has(message.id)) toolAnswers.get(message.id)(message.result);
    }
    newline = buffer.indexOf("\\n");
  }
});
setInterval(() => {}, 1000);
`;

interface Facts {
  a: boolean;
  b: boolean;
  c: boolean;
  d: boolean;
  e: boolean;
  framed: boolean;
}

interface Report {
  passed: boolean;
  turns?: number;
  reportTurn?: Facts | null;
  afterStopTurn?: Facts | null;
  afterProcessLossTurn?: Facts | null;
  turnsAfterProcessLoss?: number;
  quietReportTurn?: { status: string; errors: number };
  reportsAfterAgentInterrupt?: number;
  reportsAfterUserStop?: number;
  reportsAfterRoutineStop?: number;
  reportsAfterLaterStop?: number;
  reportsAfterEndedStop?: number;
  reportsOfDeliveredAnswer?: number;
  reportsAfterFailedTurn?: number;
  reportsOfInFlightAnswer?: number;
  reportsAfterCutTurn?: number;
  reportsOfEarlyEnd?: number;
  reportsAfterRepeatedCount?: number;
  reportsOfWaitedAnswer?: number;
  reportsWithOldTools?: number;
  followUpReports?: number[];
  followUpRequesters?: string[];
  resumedReports?: { withResult: number; withOldNote: number };
  finalTextReport?: {
    reports: number;
    hasBoth: boolean;
    showsSecret: boolean;
    requesterIds: string[];
    listsHidden: boolean;
  };
  reportMarkers?: number;
  plainReportMessages?: number;
  error?: string;
}

const report: Report = { passed: false };

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unused,
  endTakeover: () => {},
  userControlTabFor: () => null,
  awaitUserControlRelease: unused,
  resolveUploadTarget: unused,
  handleDynamicTool: unused,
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

const turnInputs = (): string[] => {
  try {
    return readFileSync(turnLog, "utf8")
      .split("\n")
      .slice(0, -1)
      .map((line) => JSON.parse(line));
  } catch {
    return [];
  }
};

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
let hiddenAgentId = "";
const agents = new AgentService({
  store,
  mailbox,
  browser,
  requestTimeoutMs: 5_000,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  channelRemotePerson: (personId) => personId === MEMBER.id,
  channelPersonAgentLevel: (personId, agentId) =>
    personId === MEMBER.id && agentId === hiddenAgentId ? "none" : "manage",
});

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Codex subagent reports",
      description: "Checks the report of Codex subagents that end after the turn.",
      avatarSeed: "codex-subagent-report",
      avatarHue: null,
      initialMessage: "Run two subagents.",
    }),
  );
  const idle = () =>
    !agents
      .listQueue(agent.id)
      .deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));
  const factsOf = (text: string | undefined): Facts | undefined => {
    if (!text?.startsWith("Facts: ")) return undefined;
    const facts = JSON.parse(text.slice("Facts: ".length));
    if (!isRecord(facts)) return undefined;
    return {
      a: facts.a === true,
      b: facts.b === true,
      c: facts.c === true,
      d: facts.d === true,
      e: facts.e === true,
      framed: facts.framed === true,
    };
  };
  const answers = async () =>
    (await runCauseEffect(agents.readConversation(agent.id))).messages.flatMap((message) => {
      const facts = factsOf(message.text);
      return facts ? [facts] : [];
    });

  await waitFor("the report turn", () => turnInputs().length >= 2);
  await waitFor("the report turn to end", idle);
  report.reportTurn = (await answers())[0] ?? null;

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "STOP_CASE" }));
  await waitFor("the stopped subagent", () => {
    try {
      return readFileSync(`${turnLog}.stopped`, "utf8") === "1";
    } catch {
      return false;
    }
  });
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "AFTER" }));
  await waitFor("the turn after the stop", () => turnInputs().some((input) => input.includes("AFTER")));
  await waitFor("the answer after the stop", () => idle() && turnInputs().length >= 4);
  const all = await answers();
  report.afterStopTurn = all.at(-1) ?? null;
  report.turns = turnInputs().length;
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "LOST_CASE" }));
  await waitFor("the lost Codex process", () => {
    try {
      return readFileSync(`${turnLog}.lost`, "utf8") === "1";
    } catch {
      return false;
    }
  });
  await waitFor("the report after the process loss", () => turnInputs().some((input) => input.includes("RESULT_D")));
  await waitFor("the report turn after the process loss to end", () => idle() && turnInputs().length >= 6);
  const afterLoss = await answers();
  report.afterProcessLossTurn = afterLoss.at(-1) ?? null;
  report.turnsAfterProcessLoss = turnInputs().length;
  const endedTurns: string[] = [];
  let quietErrors = 0;
  agents.on("event", (event) => {
    if (event.type === "error") quietErrors += 1;
    if (event.type === "turn-completed") endedTurns.push(event.status);
  });
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "QUIET_CASE" }));
  const quietStatus = await waitFor("the report turn with no answer to end", () => idle() && endedTurns[1]);
  report.quietReportTurn = { status: quietStatus, errors: quietErrors };
  const reportsWith = (marker: string) => turnInputs().filter((input) => input.includes(marker)).length;
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "INTERRUPT_CASE" }));
  await waitFor("the report after a sibling was interrupted", () => reportsWith("RESULT_G") > 0 && idle());
  report.reportsAfterAgentInterrupt = reportsWith("RESULT_G");
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "USER_STOP" }));
  const turnAt = (name: string) =>
    waitFor(`the turn of ${name}`, () => {
      try {
        return readFileSync(`${turnLog}.${name}`, "utf8");
      } catch {
        return null;
      }
    });
  const nextTurnEnds = async (text: string) => {
    await runCauseEffect(agents.sendMessage({ agentId: agent.id, text }));
    await waitFor(`the turn of ${text}`, () => reportsWith(text) > 0 && idle());
  };
  await runCauseEffect(agents.interrupt(agent.id, await turnAt("USER_STOP")));
  await nextTurnEnds("AFTER_USER");
  report.reportsAfterUserStop = reportsWith("RESULT_I");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "ROUTINE_STOP" }));
  await turnAt("ROUTINE_STOP");
  const startRoutine = async (instruction: string) => {
    const routine = agents.createRoutine({
      agentId: agent.id,
      name: instruction,
      instruction,
      active: false,
      timezone: "UTC",
      schedule: { kind: "daily", time: "03:00" },
    });
    const run = await runCauseEffect(agents.testRoutine({ agentId: agent.id, routineId: routine.id }));
    return { agentId: agent.id, routineId: routine.id, runId: run.id };
  };
  const heldRun = await startRoutine("ROUTINE_HOLD");
  await turnAt("ROUTINE_HOLD");
  await runCauseEffect(agents.stopRoutineRun(heldRun));
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "END_WORKING" }));
  await waitFor("the report after a routine stop", () => reportsWith("RESULT_L") > 0 && idle());
  report.reportsAfterRoutineStop = reportsWith("RESULT_K");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "LATER_STOP" }));
  await turnAt("LATER_STOP");
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "LATER_HOLD" }));
  await runCauseEffect(agents.interrupt(agent.id, await turnAt("LATER_HOLD")));
  await waitFor("the end of the stopped turn", idle);
  await nextTurnEnds("AFTER_LATER");
  report.reportsAfterLaterStop = reportsWith("RESULT_M");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "ENDED_STOP" }));
  await turnAt("ENDED_STOP");
  await startRoutine("ROUTINE_CHILD");
  const endedRoutineTurnId = await turnAt("ROUTINE_CHILD");
  await waitFor("the end of the routine turn", () =>
    agents.listTasks(agent.id).tasks.some((task) => task.title === "ROUTINE_CHILD" && task.outcome === "completed"),
  );
  await runCauseEffect(agents.interrupt(agent.id, endedRoutineTurnId));
  await nextTurnEnds("AFTER_ENDED");
  report.reportsAfterEndedStop = reportsWith("RESULT_O");

  await nextTurnEnds("DELIVERED_CASE");
  await nextTurnEnds("AFTER_DELIVERED");
  report.reportsOfDeliveredAnswer = reportsWith("RESULT_S");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "FAILED_CASE" }));
  await waitFor("the report after a failed turn", () => reportsWith("RESULT_U") > 0 && idle());
  report.reportsAfterFailedTurn = reportsWith("RESULT_U");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "IN_FLIGHT_CASE" }));
  await waitFor("the report of an in-flight answer", () => reportsWith("RESULT_V") > 0 && idle());
  report.reportsOfInFlightAnswer = reportsWith("RESULT_V");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "REPEATED_COUNT_CASE" }));
  await waitFor("the report after a repeated token count", () => reportsWith("RESULT_Y") > 0 && idle());
  report.reportsAfterRepeatedCount = reportsWith("RESULT_Y");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "RESUMED_CASE" }));
  await waitFor("the report of a resumed subagent", () => reportsWith("RESULT_1") > 0 && idle());
  report.resumedReports = { withResult: reportsWith("RESULT_1"), withOldNote: reportsWith("OLD_NOTE") };

  await nextTurnEnds("WAITED_CASE");
  await nextTurnEnds("AFTER_WAITED");
  report.reportsOfWaitedAnswer = reportsWith("RESULT_Z");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "FOLLOW_UP_CASE" }, MEMBER));
  await waitFor(
    "the reports of both parts",
    () => reportsWith("RESULT_5") > 0 && reportsWith("RESULT_6") > 0 && idle(),
  );
  report.followUpReports = [reportsWith("RESULT_5"), reportsWith("RESULT_6")];
  const followUps = (await runCauseEffect(agents.readConversation(agent.id))).messages.filter((message) =>
    /RESULT_[56]/u.test(message.text),
  );
  report.followUpRequesters = followUps.map((message) =>
    mailbox.requesterIds(message.exchange?.messageId ?? "").join(),
  );

  await nextTurnEnds("OLD_TOOLS_CASE");
  await nextTurnEnds("AFTER_OLD_TOOLS");
  report.reportsWithOldTools = reportsWith("RESULT_3");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "EARLY_END_CASE" }));
  await waitFor("the report of an early end", () => reportsWith("RESULT_X") > 0 && idle());
  report.reportsOfEarlyEnd = reportsWith("RESULT_X");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "CUT_CASE" }));
  await waitFor("the report after a cut turn", () => reportsWith("RESULT_W") > 0 && idle());
  report.reportsAfterCutTurn = reportsWith("RESULT_W");

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "UNSAVED_END_CASE" }));
  const unsavedTurnId = await turnAt("UNSAVED_END_CASE");
  const findDeliveries = mailbox.findDeliveriesByTurn.bind(mailbox);
  let endReads = 0;
  mailbox.findDeliveriesByTurn = (agentId, turnId) => {
    if (turnId === unsavedTurnId && ++endReads === 2) throw new Error("A read at the end of the turn fails.");
    return findDeliveries(agentId, turnId);
  };
  writeFileSync(`${turnLog}.END`, "1");
  await waitFor("the failed end of the turn", () => endReads >= 2 && idle());
  mailbox.findDeliveriesByTurn = findDeliveries;

  hiddenAgentId = (
    await runCauseEffect(
      store.createAgent({ name: "Hidden", description: "Not for members.", avatarSeed: "hidden", avatarHue: null }),
    )
  ).id;
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "FINAL_CASE" }, MEMBER));
  const listed = await turnAt("LISTED");
  await waitFor("the end of the report turn", idle);
  const finalReport = turnInputs().filter((input) => input.includes("RESULT_R"));
  const finalMarker = (await runCauseEffect(agents.readConversation(agent.id))).messages.find((message) =>
    message.text.includes("RESULT_R"),
  );
  report.finalTextReport = {
    reports: finalReport.length,
    hasBoth: finalReport[0]?.includes("RESULT_T") === true,
    showsSecret: `${finalReport.join("")}${finalMarker?.text ?? secret}`.includes(secret),
    requesterIds: [...mailbox.requesterIds(finalMarker?.exchange?.messageId ?? "")],
    listsHidden: !listed.includes(agent.id) || listed.includes(hiddenAgentId),
  };
  const snapshot = await runCauseEffect(agents.readConversation(agent.id));
  const withReport = snapshot.messages.filter((message) => message.text.includes("Subagent completed:"));
  const isMarker = (message: (typeof withReport)[number]) =>
    message.exchange?.direction === "incoming" && message.exchange.senderAgentId === agent.id;
  report.reportMarkers = withReport.filter(isMarker).length;
  report.plainReportMessages = withReport.filter((message) => !isMarker(message)).length;
  report.passed =
    report.turns === 4 &&
    JSON.stringify(report.reportTurn) ===
      JSON.stringify({ a: true, b: true, c: false, d: false, e: false, framed: true }) &&
    JSON.stringify(report.afterStopTurn) ===
      JSON.stringify({ a: false, b: false, c: false, d: false, e: false, framed: false }) &&
    all.length === 2 &&
    report.turnsAfterProcessLoss === 6 &&
    JSON.stringify(report.afterProcessLossTurn) ===
      JSON.stringify({ a: false, b: false, c: false, d: true, e: false, framed: true }) &&
    afterLoss.length === 3 &&
    report.quietReportTurn.status === "completed" &&
    report.quietReportTurn.errors === 0 &&
    report.reportsAfterAgentInterrupt === 1 &&
    report.reportsAfterUserStop === 0 &&
    report.reportsAfterRoutineStop === 1 &&
    report.reportsAfterLaterStop === 0 &&
    report.reportsAfterEndedStop === 0 &&
    report.reportsOfDeliveredAnswer === 0 &&
    report.reportsAfterFailedTurn === 1 &&
    report.reportsOfInFlightAnswer === 1 &&
    report.reportsAfterCutTurn === 1 &&
    report.reportsOfEarlyEnd === 1 &&
    report.reportsAfterRepeatedCount === 1 &&
    report.reportsOfWaitedAnswer === 0 &&
    report.reportsWithOldTools === 0 &&
    JSON.stringify(report.followUpReports) === "[1,1]" &&
    JSON.stringify(report.followUpRequesters) === JSON.stringify([MEMBER.id, MEMBER.id]) &&
    JSON.stringify(report.resumedReports) === JSON.stringify({ withResult: 1, withOldNote: 0 }) &&
    JSON.stringify(report.finalTextReport) ===
      JSON.stringify({
        reports: 1,
        hasBoth: true,
        showsSecret: false,
        requesterIds: [MEMBER.id],
        listsHidden: false,
      }) &&
    report.reportMarkers === 15 &&
    report.plainReportMessages === 0;
  if (!report.passed)
    report.error =
      "Expected one report turn with both answers after the first turn, no report for the stopped subagent, four turns in all, each report only as an incoming message marker in the chat, a report with the finished answer after the Codex process is lost, a report turn with no answer that ends with no error, one report with the finished answer after a sibling was interrupted, no report after a user stop, also of a later turn or of an ended routine turn, one report after a routine stop in another thread, no report of an answer that Codex gave to the running turn, also with the older subagent tools, or that a wait returned, one report with the member limits for each part of a subagent with follow-up work, one report after a failed turn, of an answer that came after the last request, also with a repeated token count, of a subagent that worked again after an interrupt, of a subagent that ended before OpenBot knew its chat, and after a turn that the Codex process cut, and, after a turn whose end OpenBot could not save, one masked report with the member limits for a subagent that ended during the final text.";
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.passed) process.exitCode = 1;
}
