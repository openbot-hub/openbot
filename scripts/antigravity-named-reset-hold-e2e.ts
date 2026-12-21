import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type AgentEvent } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { THREAD_TITLE_MARKER } from "../src/backend/agent/thread-title";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/antigravity-named-reset-hold-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-antigravity-named-reset-hold-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const geminiHome = join(home, ".gemini");
const install = join(root, "antigravity", "1.5.20", "bin");
const fakeAgy = join(install, "antigravity");
const logPath = join(root, "agy.jsonl");
const remainingPath = join(root, "remaining-fraction");
const tokenFile = join(geminiHome, "antigravity-acp", "antigravity-oauth-token");
const MAIN = "gemini-main";
const BACKUP = "gemini-flash";
const RESET_MS = 60 * 60_000;
const RECHECK_MS = 15 * 60_000;
const LIMIT_TEXT =
  "Agent execution error: Individual quota reached. Please upgrade your subscription to increase your limits. Resets in 1h0m0s";

process.env.HOME = home;
process.env.GEMINI_HOME = geminiHome;
process.env.OPENBOT_ANTIGRAVITY_PATH = fakeAgy;
mkdirSync(home, { recursive: true });
mkdirSync(install, { recursive: true });
mkdirSync(join(geminiHome, "antigravity-acp"), { recursive: true });
writeFileSync(tokenFile, "{}");
writeFileSync(remainingPath, "0.003");

const PARKED_TIMER_MS = 60_000;
const realNow = Date.now.bind(Date);
const realSetTimeout = globalThis.setTimeout;
const realClearTimeout = globalThis.clearTimeout;
type Timer = ReturnType<typeof setTimeout>;
const parkedTimers = new Map<Timer, { due: number; run: () => void }>();
let clockOffset = 0;
let clockParks = false;

Object.assign(globalThis, {
  setTimeout: (handler: (...args: unknown[]) => void, delay = 0, ...args: unknown[]) => {
    const timer = realSetTimeout(handler, delay, ...args);
    if (clockParks && delay >= PARKED_TIMER_MS)
      parkedTimers.set(timer, { due: Date.now() + delay, run: () => handler(...args) });
    return timer;
  },
  clearTimeout: (timer: Timer | undefined) => {
    if (timer === undefined) return;
    parkedTimers.delete(timer);
    realClearTimeout(timer);
  },
});
Date.now = () => realNow() + clockOffset;

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_AGY = `#!/usr/bin/env node
const fs = require("node:fs");
const LOG = ${JSON.stringify(logPath)};
const TOKEN = ${JSON.stringify(tokenFile)};
const NL = String.fromCharCode(10);
const log = (entry) => fs.appendFileSync(LOG, JSON.stringify(entry) + NL);
if (process.argv[2] === "--version") {
  process.stdout.write("1.5.20" + NL);
  process.exit(0);
}
if (process.argv[2] === "-p") {
  const remaining = Number(fs.readFileSync(${JSON.stringify(remainingPath)}, "utf8"));
  log({ event: "usage", remaining });
  const bucket = { id: "gemini-weekly", window: "weekly", remaining_fraction: remaining, reset_time: "2099-01-01T00:00:00Z" };
  process.stdout.write(JSON.stringify({ status: "SUCCESS", num_turns: 0, conversation_id: "", command: { name: "usage", data: { groups: [{ name: "Gemini Models", buckets: [bucket] }] } } }) + NL);
  process.exit(0);
}
const write = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + NL);
const MODELS = [${JSON.stringify(MAIN)}, ${JSON.stringify(BACKUP)}];
const current = new Map();
const setup = (sessionId) => ({ sessionId, models: { availableModels: MODELS.map((modelId) => ({ modelId, name: modelId })), currentModelId: current.get(sessionId) ?? MODELS[0] } });
const update = (sessionId, value) => write({ method: "session/update", params: { sessionId, update: value } });
let sessions = 0;
function handle(message) {
  const params = message.params ?? {};
  if (message.id === undefined) return;
  switch (message.method) {
    case "initialize":
      return write({ id: message.id, result: { protocolVersion: 1, agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } }, authMethods: [{ id: "oauth-personal", name: "Google" }] } });
    case "session/new":
      if (!fs.existsSync(TOKEN)) return write({ id: message.id, error: { code: -32000, message: "Authentication required" } });
      return write({ id: message.id, result: setup("s-" + process.pid + "-" + ++sessions) });
    case "session/resume":
    case "session/load":
      return write({ id: message.id, result: setup(params.sessionId) });
    case "session/set_model":
      current.set(params.sessionId, params.modelId);
      return write({ id: message.id, result: {} });
    case "session/prompt": {
      const text = params.prompt.map((block) => block.text ?? "").join("");
      const model = current.get(params.sessionId) ?? MODELS[0];
      if (text.includes(${JSON.stringify(THREAD_TITLE_MARKER)})) {
        update(params.sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: '{"title":"Work"}' } });
        return write({ id: message.id, result: { stopReason: "end_turn" } });
      }
      const failed = model === ${JSON.stringify(MAIN)} && text.includes("QUOTA-NOW");
      log({ event: "prompt", model, failed });
      update(params.sessionId, { sessionUpdate: "agent_message_chunk", content: { type: "text", text: failed ? NL + "\\u26A0 " + ${JSON.stringify(LIMIT_TEXT)} : "Done." } });
      return write({ id: message.id, result: { stopReason: "end_turn" } });
    }
    default:
      return write({ id: message.id, result: {} });
  }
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
process.stdin.on("end", () => process.exit(0));
setInterval(() => {}, 1000);
`;
writeFileSync(fakeAgy, FAKE_AGY, { mode: 0o755 });

interface LogEntry {
  event: "prompt" | "usage";
  model?: string;
  failed?: boolean;
  remaining?: number;
}

interface Check {
  name: string;
  minutes: number;
  model: string;
  returnNotes: number;
  usageReads: number;
  passed: boolean;
}

const report: {
  checks: Check[];
  prompts: string[];
  signInsThatEndHold: string[];
  passed: boolean;
  error?: string;
} = {
  checks: [],
  prompts: [],
  signInsThatEndHold: [],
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

async function settle() {
  for (let pass = 0; pass < 8; pass += 1) await new Promise((done) => realSetTimeout(done, 25));
}

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 30_000): Promise<T> {
  const deadline = realNow() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (realNow() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => realSetTimeout(done, 25));
  }
}

async function passTime(ms: number) {
  const end = Date.now() + ms;
  for (;;) {
    await settle();
    const due = [...parkedTimers].filter(([, timer]) => timer.due <= end).sort(([, a], [, b]) => a.due - b.due);
    const next = due[0];
    if (!next) break;
    const [handle, timer] = next;
    clockOffset += Math.max(0, timer.due - Date.now());
    parkedTimers.delete(handle);
    realClearTimeout(handle);
    timer.run();
  }
  clockOffset += Math.max(0, end - Date.now());
  await settle();
}

function logEntries(): LogEntry[] {
  if (!existsSync(logPath)) return [];
  return completeLines(readFileSync(logPath, "utf8"))
    .filter(Boolean)
    .map((line): LogEntry => JSON.parse(line));
}

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const service = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "antigravity",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "antigravity"),
});
const events: AgentEvent[] = [];
service.on("event", (event) => events.push(event));

const modelOf = (agentId: string) => store.list().find((candidate) => candidate.id === agentId)?.model ?? "missing";
const idle = (agentId: string) =>
  service
    .listQueue(agentId)
    .deliveries.every((delivery) => !["queued", "starting", "running"].includes(delivery.status));

async function returnNotes(agentId: string): Promise<number> {
  const conversation = await runCauseEffect(service.readConversation(agentId));
  return conversation.messages.filter((message) => message.text.startsWith("Usage limit ended.")).length;
}

async function check(name: string, agentId: string, startedAt: number, expected: string, notes: number) {
  const result: Check = {
    name,
    minutes: Math.round((Date.now() - startedAt) / 60_000),
    model: modelOf(agentId),
    returnNotes: await returnNotes(agentId),
    usageReads: logEntries().filter((entry) => entry.event === "usage").length,
    passed: false,
  };
  report.checks.push(result);
  assert.equal(result.model, expected, `${name}: the agent runs on ${expected}, not ${result.model}`);
  assert.equal(result.returnNotes, notes, `${name}: the chat shows ${notes} "Usage limit ended" notes`);
  result.passed = true;
}

const geminiState = () => service.getStatus().providers?.find((row) => row.id === "antigravity")?.state;
const holdEnded = () => !service.getRuntimeSnapshot().usageLimitedModels?.some((entry) => entry.model === MAIN);

async function limitAgain(agentId: string, text: string, notes: number) {
  writeFileSync(remainingPath, "0.003");
  const limitedAt = Date.now();
  const receipt = await runCauseEffect(service.sendMessage({ agentId, text }));
  const deliveryId = receipt.deliveries[0]?.id;
  assert.ok(deliveryId, `"${text}" has a delivery.`);
  await waitFor(
    `"${text}" to run on the backup`,
    () => mailbox.getDelivery(deliveryId)?.delivery.status === "completed",
  );
  await waitFor(`the queue to settle after "${text}"`, () => idle(agentId));
  assert.ok(!holdEnded(), `"${text}" holds the limited model.`);
  await check(`"${text}" moves the agent to its backup`, agentId, limitedAt, BACKUP, notes);
}

try {
  await runCauseEffect(service.initialize());
  const agent = await runCauseEffect(
    service.createAgent({
      name: "Gemini worker",
      description: "Checks a Gemini limit that names its reset.",
      avatarSeed: MAIN,
      avatarHue: null,
      provider: "antigravity",
      model: MAIN,
      initialMessage: "Hello.",
    }),
  );
  await waitFor("the first turn", () => idle(agent.id));
  await runCauseEffect(
    service.updateAgent({
      agentId: agent.id,
      backupModels: { automatic: true, order: [{ provider: "antigravity", model: BACKUP }] },
    }),
  );

  clockParks = true;
  const startedAt = Date.now();
  const receipt = await runCauseEffect(service.sendMessage({ agentId: agent.id, text: "QUOTA-NOW" }));
  const deliveryId = receipt.deliveries[0]?.id;
  assert.ok(deliveryId, "The message has a delivery.");
  await waitFor(
    "the message to run on the backup",
    () => mailbox.getDelivery(deliveryId)?.delivery.status === "completed",
  );
  await waitFor("the queue to settle", () => idle(agent.id));
  assert.ok(
    service.getRuntimeSnapshot().usageLimitedModels?.some((entry) => entry.model === MAIN),
    "Gemini holds the limited model.",
  );
  await check("the limit moves the agent to its backup", agent.id, startedAt, BACKUP, 0);

  await passTime(RECHECK_MS + 60_000);
  await check("a reading with 0.3% left after the 15-minute recheck", agent.id, startedAt, BACKUP, 0);

  await passTime(RESET_MS - RECHECK_MS - 3 * 60_000);
  await check("a reading with 0.3% left just before the named reset", agent.id, startedAt, BACKUP, 0);

  writeFileSync(remainingPath, "0.6");
  await passTime(5 * 60_000);
  await waitFor("the agent to go back after the named reset", () => modelOf(agent.id) === MAIN);
  await check("the reading after the named reset shows room", agent.id, startedAt, MAIN, 1);

  await limitAgain(agent.id, "QUOTA-NOW again", 1);
  rmSync(tokenFile, { force: true });
  await runCauseEffect(service.restartProvider("antigravity"));
  await waitFor("Gemini to need a sign-in", () => geminiState() === "sign-in-required");
  writeFileSync(tokenFile, "{}");
  await runCauseEffect(service.refreshProvider("antigravity"));
  await waitFor("Gemini to be signed in again", () => geminiState() === "available");
  await waitFor("the new sign-in to end the hold", holdEnded);
  report.signInsThatEndHold.push("sign-in after sign-in-required");

  await waitFor("the agent to go back after the new sign-in", () => modelOf(agent.id) === MAIN);
  await limitAgain(agent.id, "QUOTA-NOW once more", 2);
  assert.equal(geminiState(), "available", "Gemini stays available before Reconnect");
  await runCauseEffect(service.signInProviderOnHost("antigravity", async () => {}));
  await waitFor("Reconnect to end the hold", holdEnded);
  report.signInsThatEndHold.push("Reconnect while available");

  report.prompts = logEntries()
    .filter((entry) => entry.event === "prompt")
    .map((entry) => `${entry.model} ${entry.failed ? "failed" : "ok"}`);
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  clockParks = false;
  await runCauseEffect(service.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  rmSync(root, { recursive: true, force: true });
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
  process.exit(report.passed ? 0 : 1);
}
