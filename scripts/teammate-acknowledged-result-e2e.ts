import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { THREAD_TITLE_MARKER } from "../src/backend/agent/thread-title";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import type { AgentClient } from "../src/backend/agent-client";
import { type AppServerNotification, getRecord, getString } from "../src/backend/protocol";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/teammate-acknowledged-result-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-teammate-acknowledged-result-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const install = join(root, "antigravity");
const fakeAgy = join(install, "1.5.4", "bin", "antigravity");
const logPath = join(root, "agy.jsonl");
const NL = "\n";
const QUIET_MS = 4_000;
const RESULT = "The total is 11.";
const FULL_RESULT = ["Status: done", `Result: ${RESULT}`, "Evidence: none"].join(NL);
const PARTIAL = ["Status: partial", "Result: I started.", "Evidence: none"].join(NL);
const ACK = "On it.";
const BACKGROUND_TOOL = "Run the tests in the background";
const JOIN_TOOL = "Read the message that joined";
const WRITE_TOOL = "Wait for the person to write";
const MEDIA_TOOL = "todo_write";
const OPENBOT_TOOL_TITLES = [
  "openbot__remember",
  "openbot__send_message",
  "openbot-send_message: send_message",
  "openbot-remember: remember",
  "mcp_openbot.remember",
  "mcp__openbot__send_message",
  "Run mcp_openbot_send_message",
  "openbot_remember",
  'send_message: {"text": "Done"}',
];
const PRIVATE_REQUEST = "FOR-ME-ONLY";
const PRIVATE_ANSWER = "This is the private answer.";
const SLOW_TASK = "SLOW-TASK";
const SECOND_TASK = "SECOND-WORK";
const SECOND_RESULT = "The average is 5.";
const NO_TASK_RESULT = [
  "Status: blocked",
  "Result: OpenBot note, not written by this teammate: the task for this request ended with no written result. The requested work can be unfinished.",
  "Evidence: none",
  "Unblock: Check what is done, then finish the rest yourself or send the teammate a narrower request.",
].join(NL);

type Step =
  | { reply: string; lateStep?: string; codeBefore?: string; codeAfter?: string }
  | { tool: string; input?: { name: string } | { code: string } | { pattern: string } }
  | { task: string }
  | { say: string };

interface Case {
  name: string;
  steps: Step[];
  later?: { tool: boolean; say: string };
  inTask?: "write" | "close";
  taskSteps?: Step[];
  reportSteps?: Step[];
  reportStepsFor?: string;
  cancelsMessage?: true;
  drawsPicture?: true;
  replies: string[];
}

const CASES: Case[] = [
  { name: "no-acknowledgement", steps: [{ tool: "Read notes" }, { say: RESULT }], replies: [RESULT] },
  {
    name: "acknowledgement-then-work",
    steps: [{ reply: ACK }, { tool: "Read notes" }, { say: RESULT }],
    replies: [ACK, RESULT],
  },
  {
    name: "partial-status-then-work",
    steps: [{ reply: PARTIAL }, { tool: "Read notes" }, { say: RESULT }],
    replies: [PARTIAL, RESULT],
  },
  {
    name: "acknowledgement-then-task",
    steps: [{ reply: ACK }, { task: "TASK-WORK" }, { say: "Started." }],
    replies: [ACK, RESULT],
  },
  {
    name: "task-then-acknowledgement",
    steps: [{ task: "TASK-WORK" }, { reply: ACK }, { say: "Started." }],
    replies: [ACK, RESULT],
  },
  {
    name: "acknowledgement-then-background-work",
    steps: [{ tool: BACKGROUND_TOOL }, { reply: ACK }],
    later: { tool: true, say: RESULT },
    replies: [ACK, RESULT],
  },
  {
    name: "result-then-short-line",
    steps: [{ tool: "Read notes" }, { reply: FULL_RESULT }, { say: "Sent." }],
    replies: [FULL_RESULT],
  },
  {
    name: "plain-result-then-short-line",
    steps: [{ tool: "Read notes" }, { reply: RESULT }, { say: "Sent." }],
    replies: [RESULT],
  },
  { name: "plain-result-then-no-text", steps: [{ tool: "Read notes" }, { reply: RESULT }], replies: [RESULT] },
  {
    name: "result-then-plan-update",
    steps: [{ reply: FULL_RESULT }, { tool: "todo_write" }, { say: "Sent." }],
    replies: [FULL_RESULT],
  },
  {
    name: "result-then-same-text",
    steps: [{ reply: FULL_RESULT }, { tool: "Read notes" }, { say: RESULT }],
    replies: [FULL_RESULT],
  },
  {
    name: "work-with-no-later-text",
    steps: [{ say: "I will look." }, { reply: ACK }, { tool: "Read notes" }],
    replies: [ACK],
  },
  {
    name: "result-then-background-end",
    steps: [{ tool: BACKGROUND_TOOL }, { reply: FULL_RESULT }, { say: "Sent." }],
    later: { tool: false, say: "The test server stopped." },
    replies: [FULL_RESULT],
  },
  {
    name: "result-then-joined-message",
    steps: [{ reply: FULL_RESULT }, { tool: JOIN_TOOL }, { say: PRIVATE_ANSWER }],
    replies: [FULL_RESULT],
  },
  {
    name: "result-then-task-for-joined-message",
    steps: [{ reply: FULL_RESULT }, { tool: JOIN_TOOL }, { task: PRIVATE_REQUEST }, { say: "Started." }],
    replies: [FULL_RESULT],
  },
  {
    name: "task-with-result-in-reply-then-person-writes",
    steps: [{ task: "TASK-WORK" }, { reply: `${ACK} ${RESULT}` }, { say: "Started." }],
    inTask: "write",
    replies: [`${ACK} ${RESULT}`],
  },
  {
    name: "task-result-then-person-writes",
    steps: [{ reply: ACK }, { task: "TASK-WORK" }, { say: "Started." }],
    inTask: "write",
    replies: [ACK, RESULT],
  },
  {
    name: "acknowledged-task-closed",
    steps: [{ reply: ACK }, { task: SLOW_TASK }, { say: "Started." }],
    inTask: "close",
    replies: [ACK, RESULT],
  },
  {
    name: "background-turn-before-task-result",
    steps: [{ reply: ACK }, { tool: BACKGROUND_TOOL }, { task: "TASK-WORK" }, { say: "Started." }],
    later: { tool: true, say: "The tests passed." },
    replies: [ACK, RESULT],
  },
  {
    name: "late-code-step-carries-result",
    steps: [{ reply: FULL_RESULT, lateStep: "execute" }, { say: "Sent." }],
    replies: [FULL_RESULT],
  },
  {
    name: "late-wrapped-step-carries-result",
    steps: [{ reply: FULL_RESULT, lateStep: "openbot-tool_call: tool_call" }, { say: "Sent." }],
    replies: [FULL_RESULT],
  },
  {
    name: "result-then-bookkeeping-code",
    steps: [
      { reply: FULL_RESULT },
      {
        tool: "execute",
        input: { code: 'return await tools.openbot.tool_call({ name: "openbot.remember", arguments: {} })' },
      },
      { tool: "execute", input: { code: 'return await tools.openbot.tool_search({ query: "memory" })' } },
      { say: "Sent." },
    ],
    replies: [FULL_RESULT],
  },
  {
    name: "late-code-acknowledgement-then-work",
    steps: [
      { reply: ACK, lateStep: "execute" },
      {
        tool: "execute",
        input: { code: 'return await tools.openbot.tool_call({ name: "openbot_browser.open", arguments: {} })' },
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "late-code-works-then-sends-result",
    steps: [
      {
        reply: `${FULL_RESULT} I didn't change src/tools.ts. No other tools[0] ran.`,
        lateStep: "execute",
        codeBefore: 'const found = await tools.github.search({ q: "sum" }); ',
      },
      { say: "Sent." },
    ],
    replies: [`${FULL_RESULT} I didn't change src/tools.ts. No other tools[0] ran.`],
  },
  {
    name: "late-code-acknowledges-then-works",
    steps: [
      { reply: ACK, lateStep: "execute", codeAfter: ' return await tools["github"]["search-code"]({ q: "sum" });' },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "code-that-saves-and-works-in-brackets",
    steps: [
      { reply: ACK },
      {
        tool: "execute",
        input: {
          code: 'await tools.openbot.remember({ text: "Sums" }); return await tools["github"]["search-code"]({})',
        },
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "code-with-renamed-tools",
    steps: [
      { reply: ACK },
      {
        tool: "execute",
        input: { code: "await tools.openbot.remember({}); const all = tools; return await all.github.search({})" },
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "late-code-with-apostrophe-in-comment",
    steps: [
      {
        reply: ACK,
        lateStep: "execute",
        codeAfter: " // Let's search\nreturn await tools.github.search({ q: 'sum' });",
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "code-that-works-then-notifies-another-agent",
    steps: [
      { reply: ACK },
      {
        tool: "execute",
        input: {
          code: 'await tools.github.search({}); return await tools.openbot.send_message({ recipientAgentIds: ["other"], text: "FYI", expectsReply: false })',
        },
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "code-that-works-then-replies-to-another-agent",
    steps: [
      { reply: ACK },
      {
        tool: "execute",
        input: {
          code: 'await tools.github.search({}); return await tools.openbot.send_message({ recipientAgentIds: ["other"], text: "FYI", replyToMessageId: "other-request", expectsReply: false })',
        },
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "late-code-acknowledges-works-and-replies-to-another-agent",
    steps: [
      {
        reply: ACK,
        lateStep: "execute",
        codeAfter:
          ' await tools.github.search({}); return await tools.openbot.send_message({ recipientAgentIds: ["other"], text: "FYI", replyToMessageId: "other-request", expectsReply: false })',
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "late-code-with-quote-in-pattern",
    steps: [
      {
        reply: ACK,
        lateStep: "execute",
        codeAfter:
          " const clean = (text) => text.replace(/['/]/g, ''); return await tools.github.search({ q: 'sum' });",
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "late-code-with-quote-in-arrow-pattern",
    steps: [
      {
        reply: ACK,
        lateStep: "execute",
        codeAfter: ` const f = (l) => /["']/.test(l); return await tools.github.search({ q: 'sum' });`,
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "work-that-names-the-reply-field",
    steps: [{ reply: ACK }, { tool: "grep", input: { pattern: "replyToMessageId" } }, { say: RESULT }],
    replies: [ACK, RESULT],
  },
  {
    name: "code-that-saves-and-works",
    steps: [
      { reply: ACK },
      {
        tool: "execute",
        input: {
          code: 'await tools.openbot.remember({ text: "Sums" }); return await tools.github.search({ q: "sum" })',
        },
      },
      { say: RESULT },
    ],
    replies: [ACK, RESULT],
  },
  {
    name: "result-then-bookkeeping",
    steps: [
      { reply: FULL_RESULT },
      ...OPENBOT_TOOL_TITLES.map((tool) => ({ tool })),
      { tool: "openbot-tool_call: tool_call", input: { name: "openbot.remember" } },
      { say: "Sent." },
    ],
    replies: [FULL_RESULT],
  },
  {
    name: "acknowledgement-then-work-tool-title",
    steps: [{ reply: ACK }, { tool: "openbot__list_agents" }, { say: RESULT }],
    replies: [ACK, RESULT],
  },
  {
    name: "acknowledgement-then-picture",
    steps: [{ reply: ACK }, { tool: MEDIA_TOOL }, { say: RESULT }],
    drawsPicture: true,
    replies: [ACK, RESULT],
  },
  {
    name: "message-joins-report-turn",
    steps: [{ reply: ACK }, { task: "TASK-WORK" }, { say: "Started." }],
    reportSteps: [{ tool: JOIN_TOOL }, { say: PRIVATE_ANSWER }],
    replies: [ACK, RESULT],
  },
  {
    name: "message-joins-task-turn",
    steps: [{ reply: ACK }, { task: "TASK-WORK" }, { say: "Started." }],
    taskSteps: [{ tool: JOIN_TOOL }, { say: PRIVATE_ANSWER }],
    replies: [ACK],
  },
  {
    name: "person-writes-while-task-works",
    steps: [{ reply: ACK }, { task: "TASK-WORK" }, { say: "Started." }],
    taskSteps: [{ tool: WRITE_TOOL }, { say: RESULT }],
    replies: [ACK],
  },
  {
    name: "person-cancels-message-while-task-works",
    steps: [{ reply: ACK }, { task: "TASK-WORK" }, { say: "Started." }],
    taskSteps: [{ tool: WRITE_TOOL }, { say: RESULT }],
    cancelsMessage: true,
    replies: [ACK, RESULT],
  },
  {
    name: "message-joins-last-of-two-reports",
    steps: [{ reply: ACK }, { task: "TASK-WORK" }, { task: SECOND_TASK }, { say: "Started." }],
    reportSteps: [{ tool: JOIN_TOOL }, { say: PRIVATE_ANSWER }],
    reportStepsFor: SECOND_RESULT,
    replies: [ACK, `${RESULT}${NL}${NL}${SECOND_RESULT}`],
  },
  {
    name: "message-joins-report-of-closed-task",
    steps: [{ reply: ACK }, { task: SLOW_TASK }, { say: "Started." }],
    inTask: "close",
    reportSteps: [{ tool: JOIN_TOOL }, { say: PRIVATE_ANSWER }],
    replies: [ACK, NO_TASK_RESULT],
  },
];

process.env.HOME = home;
process.env.GEMINI_HOME = join(home, ".gemini");
process.env.OPENBOT_ANTIGRAVITY_PATH = fakeAgy;
process.env.FAKE_AGY_LOG = logPath;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { NO_PROVIDER_CREDENTIALS, requireProviderDriver } = await import("../src/backend/provider-drivers");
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
const CASES = ${JSON.stringify(CASES)};
const MODELS = ["asker", ...CASES.map(({ name }) => name)];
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
async function callTool(sessionId, name, args) {
  const server = (servers.get(sessionId) ?? []).find((entry) => entry.name === "openbot");
  const session = { id: null };
  await bridge(server, session, { id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fake-agy", version: "1" } } });
  await bridge(server, session, { method: "notifications/initialized" });
  const out = await bridge(server, session, { id: 2, method: "tools/call", params: { name: "tool_call", arguments: { name, arguments: args } } });
  log({ tool: name, out: out.slice(0, 600) });
}
const sendMessage = (sessionId, args) => callTool(sessionId, "openbot.send_message", args);
const after = (text, prefix) => {
  const start = text.lastIndexOf(prefix);
  if (start < 0) return undefined;
  const from = start + prefix.length;
  return text.slice(from, text.indexOf('"', from));
};
let tools = 0;
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));
async function runSteps(message, sessionId, steps, latest) {
  for (const step of steps) {
    await settle();
    if (step.reply)
      await callTool(sessionId, "openbot.send_message", { recipientAgentIds: [after(latest, 'recipientAgentIds ["')], text: step.reply, replyToMessageId: after(latest, 'replyToMessageId "'), expectsReply: false });
    if (step.lateStep) {
      await settle();
      const toolCallId = "late-" + process.pid + "-" + ++tools;
      const args = { recipientAgentIds: [after(latest, 'recipientAgentIds ["')], text: step.reply, replyToMessageId: after(latest, 'replyToMessageId "'), expectsReply: false };
      const rawInput = step.lateStep === "execute"
        ? { code: (step.codeBefore ?? "") + "await tools.openbot.tool_call({ name: \\"openbot.send_message\\", arguments: " + JSON.stringify(args) + " });" + (step.codeAfter ?? "") }
        : { arguments: args };
      update(sessionId, { sessionUpdate: "tool_call", toolCallId, title: step.lateStep, kind: "other", status: "in_progress", rawInput });
      update(sessionId, { sessionUpdate: "tool_call_update", toolCallId, status: "completed" });
    }
    if (step.task) await callTool(sessionId, "openbot.start_task", { title: step.task, brief: step.task });
    if (step.tool) {
      const toolCallId = "tool-" + process.pid + "-" + ++tools;
      update(sessionId, { sessionUpdate: "tool_call", toolCallId, title: step.tool, kind: "read", status: "in_progress", rawInput: step.input ?? {} });
      if (${JSON.stringify([JOIN_TOOL, WRITE_TOOL])}.includes(step.tool)) while (!fs.existsSync(process.env.FAKE_AGY_LOG + "." + sessionId)) await settle();
      await settle();
      update(sessionId, { sessionUpdate: "tool_call_update", toolCallId, status: "completed" });
    }
    if (step.say) update(sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: step.say } });
  }
  await settle();
  write({ id: message.id, result: { stopReason: "end_turn" } });
}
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
  if (model === "asker" && latest.includes("ASK-TEAMMATE ")) {
    const recipient = latest.slice(latest.lastIndexOf("ASK-TEAMMATE ")).split(NL)[0].split(" ")[1];
    return sendMessage(sessionId, { recipientAgentIds: [recipient], text: "PING-NOW", expectsReply: true }).then(() => done("Asked."));
  }
  const teammateCase = CASES.find(({ name }) => name === model);
  if (teammateCase && latest.includes(${JSON.stringify(SECOND_TASK)}) && !latest.includes("Task report from OpenBot"))
    return void setTimeout(() => done(${JSON.stringify(SECOND_RESULT)}), 2500);
  if (teammateCase?.reportSteps && latest.includes("Task report from OpenBot") && latest.includes(teammateCase.reportStepsFor ?? ""))
    return runSteps(message, sessionId, teammateCase.reportSteps, latest);
  if (teammateCase?.taskSteps && latest.includes("TASK-WORK") && !latest.includes("Task report from OpenBot"))
    return runSteps(message, sessionId, teammateCase.taskSteps, latest);
  if (teammateCase && (latest.includes(${JSON.stringify(PRIVATE_REQUEST)}) || latest.includes(${JSON.stringify(PRIVATE_ANSWER)})))
    return done(${JSON.stringify(PRIVATE_ANSWER)});
  if (teammateCase && latest.includes(${JSON.stringify(SLOW_TASK)}) && !latest.includes("Task report from OpenBot")) return;
  if (teammateCase && (latest.includes("Task report from OpenBot") || latest.includes("TASK-WORK")))
    return done(${JSON.stringify(RESULT)});
  if (teammateCase && latest.includes("PING-NOW")) return runSteps(message, sessionId, teammateCase.steps, latest);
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
  expected: string[];
  passed: boolean;
}

const report: { cases: CaseReport[]; storedHolds?: string[][]; passed: boolean; error?: string } = {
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

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 40_000): Promise<T> {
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
interface LaterEvent {
  running?: boolean;
  unprompted?: boolean;
  continues?: string[];
  turnId?: string;
  turn?: { id: string; status?: string };
  item?: { id: string; type: string; name?: string; text?: string; status?: string };
}

const laterTurns = new Map<string, Promise<void>>();

const joins: Promise<void>[] = [];

async function joinTurn(turnId: string, steers: boolean): Promise<void> {
  const teammate = store.list().find(({ id }) => mailbox.findDeliveriesByTurn(id, turnId).length > 0);
  assert.ok(teammate, "The turn that the message joins has a teammate.");
  const taskId = agents
    .listTasks(teammate.id)
    .tasks.find((task) => agents.readTask(teammate.id, task.id).activeTurnId === turnId)?.id;
  if (!steers) {
    assert.ok(taskId, "The person writes in a task that works.");
    const sent = await runCauseEffect(agents.sendMessage({ agentId: teammate.id, taskId, text: PRIVATE_REQUEST }));
    if (!CASES.find(({ name }) => name === teammate.name)?.cancelsMessage) return;
    for (const { id } of sent.deliveries) await runCauseEffect(mailbox.cancel(teammate.id, id));
    return;
  }
  const receipt = await runCauseEffect(
    mailbox.enqueue({
      sender: { kind: "user" },
      recipientAgentIds: [teammate.id],
      text: PRIVATE_REQUEST,
      ...(taskId ? { taskId } : {}),
    }),
  );
  for (const { id } of receipt.deliveries) {
    await runCauseEffect(mailbox.markSteering(id, turnId));
    await runCauseEffect(mailbox.markRunning(id, turnId));
  }
}

function drawPicture(turnId: string, emit: (name: string, detail: LaterEvent) => void): void {
  const teammate = store.list().find(({ id }) => mailbox.findDeliveriesByTurn(id, turnId).length > 0);
  if (!CASES.find(({ name }) => name === teammate?.name)?.drawsPicture) return;
  const item = { id: `${turnId}-picture`, type: "imageGeneration" };
  emit("item/started", { turnId, item });
  emit("item/completed", { turnId, item: { ...item, status: "failed" } });
}

function playLaterTurn(client: AgentClient): void {
  const background = new Map<string, string>();
  client.on("notification", ({ method, params }: AppServerNotification) => {
    const threadId = getString(params, "threadId");
    if (!threadId) return;
    const emit = (name: string, detail: LaterEvent) =>
      client instanceof EventEmitter && client.emit("notification", { method: name, params: { threadId, ...detail } });
    if (method === "item/started" && getString(getRecord(params, "item"), "name") === BACKGROUND_TOOL) {
      background.set(threadId, getString(params, "turnId") ?? "");
      emit("openbot/background-work", { running: true });
    }
    const startedTool = getString(getRecord(params, "item"), "name") ?? "";
    if (method === "item/started" && startedTool === MEDIA_TOOL) drawPicture(getString(params, "turnId") ?? "", emit);
    if (method === "item/started" && [JOIN_TOOL, WRITE_TOOL].includes(startedTool))
      joins.push(
        joinTurn(getString(params, "turnId") ?? "", startedTool === JOIN_TOOL).then(() =>
          writeFileSync(`${logPath}.${threadId}`, "joined"),
        ),
      );
    const startedBy = background.get(threadId);
    if (method !== "turn/completed" || !startedBy) return;
    background.delete(threadId);
    const teammate = store.list().find(({ id }) => mailbox.findDeliveriesByTurn(id, startedBy).length > 0);
    const agentId = teammate?.id;
    const later = CASES.find(({ name }) => name === teammate?.name)?.later;
    if (!agentId || !later) return;
    laterTurns.set(
      agentId,
      new Promise((done) => {
        setTimeout(() => {
          const turnId = `later-${agentId}`;
          emit("turn/started", { turn: { id: turnId }, unprompted: true, continues: [startedBy] });
          if (later.tool) {
            const item = { id: `${turnId}-tool`, type: "toolCall", name: "Read the output" };
            emit("item/started", { turnId, item });
            emit("item/completed", { turnId, item: { ...item, status: "completed" } });
          }
          emit("item/completed", { turnId, item: { id: `${turnId}-text`, type: "agentMessage", text: later.say } });
          emit("turn/completed", { turn: { id: turnId, status: "completed" } });
          emit("openbot/background-work", { running: false });
          done();
        }, 500);
      }),
    );
  });
}

const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "antigravity",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "antigravity"),
  clientFactory: () => {
    const client = requireProviderDriver("antigravity").createClient(
      { executable: fakeAgy, version: "1.5.4", source: "managed" },
      10_000,
      NO_PROVIDER_CREDENTIALS,
    );
    playLaterTurn(client);
    return client;
  },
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
  const runCase = async ({ name, later, inTask, replies: expected }: Case) => {
    const asker = await createAgent(`Asker ${name}`, "asker");
    const teammate = await createAgent(name, name);
    const sentBy = (recipientId: string, senderId: string) =>
      agents
        .listQueue(recipientId)
        .deliveries.filter(({ sender }) => sender.kind === "agent" && sender.agentId === senderId);
    await runCauseEffect(agents.sendMessage({ agentId: asker.id, text: `ASK-TEAMMATE ${teammate.id}` }));
    await waitFor(`${name}: the teammate ends its turn`, () =>
      sentBy(teammate.id, asker.id).some(({ status }) => status === "completed"),
    );
    if (later) await waitFor(`${name}: the later turn`, () => laterTurns.get(teammate.id));
    await laterTurns.get(teammate.id);
    const settled = async () => {
      const state = () => JSON.stringify([agents.listQueue(asker.id), agents.listQueue(teammate.id), prompts().length]);
      let seen = "";
      let quietSince = Date.now();
      while (Date.now() - quietSince < QUIET_MS) {
        const now = state();
        if (now !== seen || !idle(asker.id) || !idle(teammate.id)) {
          seen = now;
          quietSince = Date.now();
        }
        await new Promise((done) => setTimeout(done, 50));
      }
    };
    if (inTask === "close") {
      const task = await waitFor(`${name}: the task works`, () =>
        agents.listTasks(teammate.id).tasks.find(({ state }) => state === "running"),
      );
      const turnId = await waitFor(`${name}: the task turn`, () => agents.readTask(teammate.id, task.id).activeTurnId);
      await runCauseEffect(agents.interrupt(teammate.id, turnId));
      await runCauseEffect(agents.closeTask({ agentId: teammate.id, taskId: task.id }));
    }
    await settled();
    if (inTask === "write") {
      const [task] = agents.listTasks(teammate.id).tasks;
      assert.ok(task, `${name}: the task is open.`);
      await runCauseEffect(agents.sendMessage({ agentId: teammate.id, taskId: task.id, text: PRIVATE_REQUEST }));
      await settled();
    }
    const replies = sentBy(asker.id, teammate.id).map(({ text }) => text);
    report.cases.push({ name, replies, expected, passed: isDeepStrictEqual(replies, expected) });
  };

  const half = Math.ceil(CASES.length / 2);
  await Promise.all(CASES.slice(0, half).map(runCase));
  await Promise.all(CASES.slice(half).map(runCase));
  await Promise.all(joins);
  assert.equal(joins.length, 8, "Eight messages join or follow a running turn.");
  report.cases.sort((left, right) => left.name.localeCompare(right.name));
  assert.deepEqual(
    report.cases.filter(({ passed }) => !passed),
    [],
    "Each teammate result reaches the asker exactly once.",
  );
  const send = (input: Parameters<typeof mailbox.enqueue>[0]) => runCauseEffect(mailbox.enqueue(input));
  const holdAfterReply = async (openAfterReply: boolean) => {
    const taskId = `stored-task-${openAfterReply}`;
    const request = await send({
      sender: { kind: "agent", agentId: "asker" },
      recipientAgentIds: ["mate"],
      text: "Go",
    });
    await runCauseEffect(mailbox.markStarting(request.deliveries[0]?.id ?? ""));
    await runCauseEffect(mailbox.markRunning(request.deliveries[0]?.id ?? "", taskId));
    await send({
      sender: { kind: "agent", agentId: "mate" },
      recipientAgentIds: ["mate"],
      taskId,
      text: "Brief",
      heldRequestIds: [request.messageId],
      ...(openAfterReply ? { openAfterReplyRequestIds: [request.messageId] } : {}),
    });
    await send({
      sender: { kind: "agent", agentId: "mate" },
      recipientAgentIds: ["asker"],
      text: ACK,
      replyToMessageId: request.messageId,
      expectsReply: false,
      idempotencyKey: `mate:${taskId}:reply`,
    });
    await runCauseEffect(mailbox.markTerminal(request.deliveries[0]?.id ?? "", "completed"));
    const held = async () => {
      const reloaded = new MailboxStore(userData, store.sharedRoot, store.database);
      await runCauseEffect(reloaded.initialize());
      return reloaded.openRequestsHeldByTask("mate", taskId).map((id) => (id === request.messageId ? "request" : id));
    };
    const afterRestart = await held();
    await runCauseEffect(mailbox.endTaskHold("mate", request.messageId));
    return [afterRestart, await held()];
  };
  report.storedHolds = [...(await holdAfterReply(false)), ...(await holdAfterReply(true))];
  assert.deepEqual(
    report.storedHolds,
    [[], [], ["request"], []],
    "A task of an older version stays answered, and a hold survives a restart until it ends.",
  );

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
