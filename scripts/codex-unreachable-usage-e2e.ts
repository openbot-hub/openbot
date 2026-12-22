import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type AgentStatus } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import {
  keepConnectionErrors,
  type ProviderConnectionErrors,
  planLimitRows,
  withConnectionErrors,
  withUsageEvent,
} from "@openbot/team-client/plan-limits";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";

const OUT = resolve(import.meta.dirname, "../.openbot-build/codex-unreachable-usage-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-codex-unreachable-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const pidPath = join(root, "pid");
const failurePath = join(root, "failure");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
process.env.FAKE_CODEX_PID = pidPath;
process.env.FAKE_CODEX_FAILURE = failurePath;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_CODEX = `#!/usr/bin/env node
const fs = require("node:fs");
const NL = String.fromCharCode(10);
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.160.1" + NL);
  process.exit(0);
}
fs.writeFileSync(process.env.FAKE_CODEX_PID, String(process.pid));
const write = (message) => process.stdout.write(JSON.stringify(message) + NL);
const window = (usedPercent, windowDurationMins) => ({ usedPercent, windowDurationMins, resetsAt: Math.floor(Date.now() / 1000) + 3600 });
const results = {
  initialize: {},
  "account/rateLimits/read": { rateLimits: { limitId: "codex", primary: window(40, 300), secondary: window(10, 10080) }, rateLimitsByLimitId: null },
  "model/list": { data: [{ model: "gpt-5.5", displayName: "GPT-5.5" }] },
  "plugin/list": { marketplaces: [] },
  "config/read": { config: { mcp_servers: {} }, layers: [] },
  "config/batchWrite": {},
};
function answer({ id, method }) {
  if (method === "account/read") {
    const message = fs.existsSync(process.env.FAKE_CODEX_FAILURE) && fs.readFileSync(process.env.FAKE_CODEX_FAILURE, "utf8");
    if (message === "hang") return;
    if (message) return setTimeout(() => write({ id, error: { code: -32603, message } }), 300);
    return write({ id, result: { account: { type: "chatgpt", email: "codex@example.com" } } });
  }
  if (method in results) return write({ id, result: results[method] });
  write({ id, error: { code: -32601, message: "Method not found: " + method } });
}
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf(NL)) >= 0) {
    const line = buffer.slice(0, index);
    buffer = buffer.slice(index + 1);
    const message = line.trim() ? JSON.parse(line) : {};
    if (message.method && message.id !== undefined) answer(message);
  }
});
setInterval(() => {}, 1000);
`;

const report: { cases: { name: string; details: unknown }[]; passed: boolean; error?: string } = {
  cases: [],
  passed: false,
};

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

async function waitFor(label: string, read: () => boolean, timeoutMs = 20_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!read()) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}: ${JSON.stringify(codex())}`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const agents = new AgentService({
  store,
  mailbox: new MailboxStore(userData, store.sharedRoot, store.database),
  browser,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
});

function codex(status: AgentStatus = agents.getStatus()) {
  return status.providers?.find((row) => row.id === "codex");
}

let connectionErrors: ProviderConnectionErrors | undefined;
const states: string[] = [];
agents.on("event", (event) => {
  if (event.type !== "status") return;
  connectionErrors = keepConnectionErrors(connectionErrors, event.status.providers ?? []);
  const state = `${codex(event.status)?.state}:${connectionErrors.has("codex")}`;
  if (states.at(-1) !== state) states.push(state);
});

async function shown() {
  const usage = await runCauseEffect(agents.getUsage());
  const row = planLimitRows(usage).find((candidate) => candidate.provider === "codex");
  return {
    state: codex()?.state,
    unavailable: row ? row.unavailable : "no row",
    windows: row?.windows.map((window) => window.remainingPercent) ?? [],
    connectionError: connectionErrors?.get("codex") ?? null,
  };
}

async function loseConnection(message: string): Promise<void> {
  const before = readFileSync(pidPath, "utf8");
  writeFileSync(failurePath, message);
  process.kill(Number(before), "SIGKILL");
  await waitFor("the failed restart", () => codex()?.state === "error" && readFileSync(pidPath, "utf8") !== before);
}

const connected = { state: "available", unavailable: null, windows: [60, 90], connectionError: null };

try {
  await runCauseEffect(agents.initialize());
  await waitFor("ChatGPT to be available", () => codex()?.state === "available" && existsSync(pidPath));
  const first = await shown();
  assert.deepEqual(first, connected);
  report.cases.push({ name: "a connected ChatGPT shows its limits", details: first });

  await loseConnection("workspace routing discovery failed");
  const lost = await shown();
  assert.deepEqual(lost, {
    state: "error",
    unavailable: "readFailed",
    windows: [],
    connectionError: sourceText("error.provider.serviceUnreachable", { provider: "ChatGPT" }),
  });
  report.cases.push({ name: "a lost service keeps the row, with the error and no percentages", details: lost });

  states.length = 0;
  await runCauseEffect(agents.refreshProvider("codex"));
  const retried = await shown();
  assert.equal(retried.state, "error");
  assert.ok(
    retried.unavailable === "readFailed" && retried.connectionError,
    "A Retry that fails keeps the row and the error.",
  );
  assert.ok(states.includes("checking:true"), `The error stays during the Retry: ${states.join(", ")}`);
  report.cases.push({
    name: "a Retry that fails keeps the row and the error",
    details: { retried, states: [...states] },
  });

  writeFileSync(failurePath, "hang");
  await runCauseEffect(agents.refreshProvider("codex"));
  const timedOut = await shown();
  assert.equal(timedOut.unavailable, "readFailed");
  assert.equal(timedOut.connectionError, lost.connectionError);
  report.cases.push({ name: "a Retry that times out keeps the row and the error", details: timedOut });

  const tryAgain = sourceText("error.provider.serviceUnreachableTryAgain", { provider: "ChatGPT" });
  const freshClientError = () => keepConnectionErrors(undefined, agents.getStatus().providers ?? []).get("codex");
  assert.equal(freshClientError(), lost.connectionError, "A client that opens after the timeout gets the error.");
  await waitFor("OpenBot to stop the automatic retries", () => freshClientError() === tryAgain, 80_000);
  const stopped = await shown();
  assert.equal(stopped.unavailable, "readFailed");
  assert.equal(stopped.connectionError, tryAgain);
  report.cases.push({
    name: "three timeouts in a row keep the row and the error, also for a new client",
    details: stopped,
  });

  const usage = await runCauseEffect(agents.getUsage());
  const afterEvent = planLimitRows(withUsageEvent(usage, usage)).find((row) => row.provider === "codex");
  assert.equal(afterEvent?.unavailable, "readFailed", "A usage event keeps the unavailable row on the phone.");
  const old = { usedPercent: 40, windowDurationMins: 300, resetsAt: null };
  const oldRows = planLimitRows({ limits: [{ id: "codex", primary: old, secondary: null }] });
  const hidden = withConnectionErrors(oldRows, connectionErrors ?? new Map());
  assert.deepEqual(
    hidden.map((row) => [row.unavailable, row.windows.length]),
    [["readFailed", 0]],
  );
  report.cases.push({ name: "the phone keeps the row and hides an old reading", details: { afterEvent, hidden } });

  await rm(failurePath);
  await runCauseEffect(agents.refreshProvider("codex"));
  await waitFor("ChatGPT to come back", () => codex()?.state === "available");
  const recovered = await shown();
  assert.deepEqual(recovered, connected);
  report.cases.push({ name: "a Retry that connects shows the limits again", details: recovered });

  await loseConnection("another failure");
  const other = await shown();
  assert.deepEqual(other, { state: "error", unavailable: "no row", windows: [], connectionError: null });
  report.cases.push({ name: "another start failure shows no connection error", details: other });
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
