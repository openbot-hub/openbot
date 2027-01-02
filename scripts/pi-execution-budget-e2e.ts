import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { DEFAULT_EXECUTION_BUDGET, ExecutionBudget, piUsageDelta } from "../src/backend/agent/execution-budget";
import { PiAgentClient } from "../src/backend/pi-client";
import { readJsonLines } from "./complete-lines";
import { createPiCases, type PiCaseResult } from "./pi-case-runner";
import { AgentStandIn } from "./provider-fakes/agent-stand-in";
import { idleAgentBrowser, installFakeAgent, waitForProvider } from "./provider-fakes/host";
import { isIdle } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/pi-execution-budget-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-pi-execution-budget-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const piDirectory = join(root, "pi-agent");
const executable = join(root, "bin", "pi");
const logPath = join(root, "pi.jsonl");
const PROVIDER = "openrouter";
const MODEL = "fake/budget";
const DISPLAY_NAME = "OpenRouter";
const LIMITS = { steps: 3, inputTokens: 1_000, costUsd: 0.25, elapsedMs: 30_000 };

process.env.HOME = home;
process.env.OPENBOT_PI_PATH = executable;
process.env.PI_CODING_AGENT_DIR = piDirectory;
mkdirSync(home, { recursive: true });
mkdirSync(piDirectory, { recursive: true });
await installFakeAgent(executable, "pi-execution-budget", { FAKE_LOG: logPath, FAKE_DIR: root });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

interface LogEntry {
  event: string;
  text?: string;
  index?: number;
}

const logEntries = () => readJsonLines<LogEntry>(logPath);
const prompts = () => logEntries().flatMap((entry) => (entry.event === "prompt" ? [entry.text ?? ""] : []));
const report: {
  cases: Record<string, PiCaseResult>;
  failures: string[];
  passed: boolean;
  error?: string;
} = { cases: {}, failures: [], passed: false };

assert.equal(DEFAULT_EXECUTION_BUDGET.steps, 20);
assert.equal(DEFAULT_EXECUTION_BUDGET.inputTokens, 1_000_000);
assert.equal(DEFAULT_EXECUTION_BUDGET.costUsd, 0.25);
assert.equal(DEFAULT_EXECUTION_BUDGET.elapsedMs, 600_000);
assert.deepEqual(piUsageDelta({ input: 100, cacheRead: 20, cacheWrite: 5, cost: { total: 0.1 } }), {
  inputTokens: 125,
  costUsd: 0.1,
});
let clock = 1_000;
const time = new ExecutionBudget(LIMITS, () => clock);
assert.equal(time.snapshot().stop, null);
clock += LIMITS.elapsedMs;
assert.equal(time.snapshot().stop, "time");
assert.equal(time.remainingMs(), 0);
const below = new ExecutionBudget(LIMITS);
below.step();
below.step();
assert.equal(below.snapshot().stop, null);
assert.equal(below.step().stop, "steps");
assert.equal(below.step().stop, "steps");
const tokens = new ExecutionBudget(LIMITS);
assert.equal(tokens.usage(999).stop, null);
assert.equal(tokens.usage(1).stop, "input");
const cost = new ExecutionBudget(LIMITS);
assert.equal(cost.usage(0, 0.24).stop, null);
assert.equal(cost.usage(0, 0.01).stop, "cost");
const sessionCost = new ExecutionBudget(LIMITS, Date.now, 4);
const spent = sessionCost.sessionCost(4.24);
assert.ok(spent !== null && Math.abs(spent - 0.24) < 1e-9);
assert.equal(sessionCost.totals(0, sessionCost.sessionCost(4.24)).stop, null);
assert.equal(sessionCost.totals(0, sessionCost.sessionCost(4.25)).stop, "cost");
const unknownSessionCost = new ExecutionBudget(LIMITS, Date.now, null);
assert.equal(unknownSessionCost.sessionCost(100), null);

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  preferredProvider: PROVIDER,
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== PROVIDER),
  clientFactory: (_provider, cli) =>
    new AgentStandIn(
      new PiAgentClient(cli, { executionBudget: LIMITS, keyProvider: { id: PROVIDER, apiKey: () => "fake" } }),
      [{ model: MODEL, displayName: "Fake budget" }],
    ),
  cacheExpiryCompaction: () => false,
});

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Budget",
      description: "Checks live execution limits.",
      avatarSeed: "budget",
      avatarHue: null,
      initialMessage: "First message.",
      provider: PROVIDER,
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
    const before = logEntries().filter((entry) => entry.event === "model_response").length;
    const expected =
      stop === "Steps"
        ? sourceText("error.agent.executionBudgetSteps", { provider: DISPLAY_NAME, limit })
        : stop === "Input"
          ? sourceText("error.agent.executionBudgetInput", { provider: DISPLAY_NAME, limit })
          : sourceText("error.agent.executionBudgetCost", { provider: DISPLAY_NAME, limit });
    expectTurn(scenario, await runCase(scenario), "failed", [expected]);
    const actual = logEntries().filter((entry) => entry.event === "model_response").length - before;
    if (actual !== responses) report.failures.push(`${scenario}: ${actual} model responses, not ${responses}.`);
  }
  Object.assign(LIMITS, DEFAULT_EXECUTION_BUDGET);
  const beforeDefault = logEntries().filter((entry) => entry.event === "model_response").length;
  expectTurn("DEFAULT_STEPS", await runCase("DEFAULT_STEPS"), "failed", [
    sourceText("error.agent.executionBudgetSteps", { provider: DISPLAY_NAME, limit: 20 }),
  ]);
  const defaultResponses = logEntries().filter((entry) => entry.event === "model_response").length - beforeDefault;
  if (defaultResponses !== 20) report.failures.push(`DEFAULT_STEPS: ${defaultResponses} responses, not 20.`);
  LIMITS.steps = 100;
  LIMITS.elapsedMs = 50;
  const beforeTime = logEntries().filter((entry) => entry.event === "model_response").length;
  expectTurn("TIME", await runCase("TIME"), "failed", [
    sourceText("error.agent.executionBudgetTime", { provider: DISPLAY_NAME, minutes: 1 }),
  ]);
  const timeResponses = logEntries().filter((entry) => entry.event === "model_response").length - beforeTime;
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
