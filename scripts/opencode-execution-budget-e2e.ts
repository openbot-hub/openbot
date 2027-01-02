import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { AcpAgentClient } from "../src/backend/acp-client";
import { OPENCODE_ACP_FLAVOR } from "../src/backend/acp-flavor-opencode";
import { DEFAULT_EXECUTION_BUDGET } from "../src/backend/agent/execution-budget";
import { readOpenCodeSessionCost, readOpenCodeTurnUsage } from "../src/backend/opencode-usage";
import { readJsonLines } from "./complete-lines";
import { createPiCases, type PiCaseResult } from "./pi-case-runner";
import { AgentStandIn } from "./provider-fakes/agent-stand-in";
import { idleAgentBrowser, waitForProvider } from "./provider-fakes/host";
import { isIdle } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/opencode-execution-budget-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-opencode-execution-budget-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeOpenCode = join(root, "opencode");
const logPath = join(root, "opencode.jsonl");
const MODEL = "opencode/fake-budget";
const LIMITS = { steps: 3, inputTokens: 1_000, costUsd: 0.25, elapsedMs: 30_000 };
process.env.HOME = home;
process.env.XDG_DATA_HOME = join(home, ".local/share");
process.env.OPENBOT_OPENCODE_PATH = fakeOpenCode;
process.env.FAKE_OPENCODE_LOG = logPath;
mkdirSync(home, { recursive: true });

const FAKE = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
if (process.argv.includes("--version")) { process.stdout.write("2.6.7\\n"); process.exit(0); }
const write = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\\n");
const log = (entry) => fs.appendFileSync(process.env.FAKE_OPENCODE_LOG, JSON.stringify(entry) + "\\n");
let sessionId = "budget-session";
let timer = null;
let activePrompt = null;
let scenario = "AFTER";
let index = 0;
let cost = 0;
function database() {
  const file = path.join(process.env.XDG_DATA_HOME, "opencode", "opencode.db");
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec("CREATE TABLE IF NOT EXISTS session_v2 (id TEXT PRIMARY KEY, parent_id TEXT, cost REAL NOT NULL)");
  db.exec("CREATE TABLE IF NOT EXISTS session_message (seq INTEGER PRIMARY KEY, session_id TEXT NOT NULL, type TEXT NOT NULL, time_created INTEGER NOT NULL, data TEXT NOT NULL)");
  return db;
}
function update(value) {
  write({ method: "session/update", params: { sessionId, update: value } });
}
function finish() {
  timer = null;
  if (activePrompt !== null) write({ id: activePrompt, result: { stopReason: "end_turn" } });
  activePrompt = null;
}
function respond() {
  if (index >= 25) {
    update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Done." } });
    finish();
    return;
  }
  index += 1;
  cost += scenario === "COST" ? 0.13 : 0.01;
  const db = database();
  db.prepare("INSERT OR REPLACE INTO session_v2 (id, parent_id, cost) VALUES (?, NULL, ?)").run(sessionId, cost);
  db.prepare("INSERT INTO session_message (session_id, type, time_created, data) VALUES (?, 'assistant', ?, ?)").run(
    sessionId,
    Date.now(),
    JSON.stringify({ tokens: { input: scenario === "TOKENS" ? 600 : 1, output: 1, reasoning: 0, cache: { read: 0, write: 0 } } }),
  );
  db.close();
  log({ event: "model_response", index });
  update({ sessionUpdate: "tool_call", toolCallId: "step-" + index, title: "read", kind: "read", status: "in_progress", rawInput: { index }, name: "read" });
  update({ sessionUpdate: "tool_call_update", toolCallId: "step-" + index, status: "completed", rawOutput: { content: [{ type: "text", text: "result-" + index }] } });
  timer = setTimeout(respond, 10);
}
function handle(message) {
  const params = message.params ?? {};
  if (message.method === "session/cancel") {
    if (timer) clearTimeout(timer);
    timer = null;
    log({ event: "cancel" });
    if (activePrompt !== null) write({ id: activePrompt, result: { stopReason: "cancelled" } });
    activePrompt = null;
    return;
  }
  if (message.id === undefined) return;
  if (message.method === "initialize")
    return write({ id: message.id, result: { protocolVersion: 1, agentInfo: { name: "OpenCode", version: "2.6.7" }, authMethods: [], agentCapabilities: { loadSession: true } } });
  if (message.method === "session/new")
    return write({ id: message.id, result: { sessionId, models: { availableModels: [{ modelId: "opencode/fake-budget", name: "Fake budget" }], currentModelId: "opencode/fake-budget" } } });
  if (message.method === "session/prompt") {
    const text = params.prompt.map((block) => block.text ?? "").join("").trim();
    scenario = text.endsWith("STEPS") ? "STEPS" : text.endsWith("TOKENS") ? "TOKENS" : text.endsWith("COST") ? "COST" : text.endsWith("TIME") ? "TIME" : "AFTER";
    index = 0;
    log({ event: "prompt", text });
    activePrompt = message.id;
    if (scenario === "AFTER") {
      update({ sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Done." } });
      finish();
    } else respond();
    return;
  }
  write({ id: message.id, result: {} });
}
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let end;
  while ((end = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, end);
    buffer = buffer.slice(end + 1);
    if (line.trim()) handle(JSON.parse(line));
  }
});
setInterval(() => {}, 1000);
`;
writeFileSync(fakeOpenCode, FAKE, { mode: 0o755 });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const entries = () => readJsonLines<{ event: string; text?: string }>(logPath);
const prompts = () => entries().flatMap((entry) => (entry.event === "prompt" ? [entry.text ?? ""] : []));
const report: { cases: Record<string, PiCaseResult>; failures: string[]; passed: boolean; error?: string } = {
  cases: {},
  failures: [],
  passed: false,
};
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const env = { ...process.env };
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  preferredProvider: "opencode",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "opencode"),
  clientFactory: (_provider, cli) =>
    new AgentStandIn(
      new AcpAgentClient(cli, 10_000, {
        provider: "opencode",
        flavor: OPENCODE_ACP_FLAVOR,
        argv: ["acp"],
        signInMessage: "",
        env: {},
        executionBudget: LIMITS,
        storedTurnUsage: (sessionId, sinceMs) => Effect.runSync(readOpenCodeTurnUsage(sessionId, sinceMs, env)),
        storedSessionCost: (sessionId) => Effect.runSync(readOpenCodeSessionCost(sessionId, env)),
      }),
      [{ model: MODEL, displayName: "Fake budget" }],
    ),
  cacheExpiryCompaction: () => false,
});

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "OpenCode budget",
      description: "Checks live execution limits.",
      avatarSeed: "budget",
      avatarHue: null,
      initialMessage: "First message.",
      provider: "opencode",
      model: MODEL,
    }),
  );
  await waitForProvider("the first turn to end", () => prompts().length > 0 && isIdle(agents, agent.id));
  const threadId = store.list().find((item) => item.id === agent.id)?.threadId;
  if (!threadId) throw new Error("The agent has no chat thread.");
  const { runCase, expectTurn } = createPiCases({ agents, database, agentId: agent.id, threadId, prompts, report });
  for (const [scenario, stop, limit, responses] of [
    ["STEPS", "Steps", 3, 3],
    ["TOKENS", "Input", 1_000, 2],
    ["COST", "Cost", 0.25, 2],
  ] as const) {
    const before = entries().filter((entry) => entry.event === "model_response").length;
    const expected =
      stop === "Steps"
        ? sourceText("error.agent.executionBudgetSteps", { provider: "OpenCode", limit })
        : stop === "Input"
          ? sourceText("error.agent.executionBudgetInput", { provider: "OpenCode", limit })
          : sourceText("error.agent.executionBudgetCost", { provider: "OpenCode", limit });
    expectTurn(scenario, await runCase(scenario), "failed", [expected]);
    const actual = entries().filter((entry) => entry.event === "model_response").length - before;
    if (actual !== responses) report.failures.push(`${scenario}: ${actual} model responses, not ${responses}.`);
  }
  Object.assign(LIMITS, DEFAULT_EXECUTION_BUDGET);
  const beforeDefault = entries().filter((entry) => entry.event === "model_response").length;
  expectTurn("DEFAULT_STEPS", await runCase("DEFAULT_STEPS"), "failed", [
    sourceText("error.agent.executionBudgetSteps", { provider: "OpenCode", limit: 20 }),
  ]);
  const defaultResponses = entries().filter((entry) => entry.event === "model_response").length - beforeDefault;
  if (defaultResponses !== 20) report.failures.push(`DEFAULT_STEPS: ${defaultResponses} responses, not 20.`);
  LIMITS.steps = 100;
  LIMITS.elapsedMs = 50;
  const beforeTime = entries().filter((entry) => entry.event === "model_response").length;
  expectTurn("TIME", await runCase("TIME"), "failed", [
    sourceText("error.agent.executionBudgetTime", { provider: "OpenCode", minutes: 1 }),
  ]);
  const timeResponses = entries().filter((entry) => entry.event === "model_response").length - beforeTime;
  if (timeResponses <= 3 || timeResponses >= 25)
    report.failures.push(`TIME: ${timeResponses} responses did not prove an elapsed-time stop.`);
  LIMITS.steps = 3;
  LIMITS.elapsedMs = 30_000;
  expectTurn("AFTER", await runCase("AFTER"), "completed", []);
  if (!prompts().at(-1)?.includes("execution limit"))
    report.failures.push("The next prompt has the wrong stop reason.");
  report.passed = report.failures.length === 0;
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
