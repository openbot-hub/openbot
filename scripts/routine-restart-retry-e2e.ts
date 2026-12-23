import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { AGENT_PROVIDERS, type RoutineRun } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/routine-restart-retry-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-routine-restart-retry-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const fakeLog = join(root, "codex.jsonl");
const fakeHold = join(root, "hold");
const fakeStream = join(root, "stream");
const fakeNoStart = join(root, "no-start");
const fakeStartGate = join(root, "start-gate");
const fakeHistoryGate = join(root, "history-gate");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_CODEX = `#!/usr/bin/env node
const { appendFileSync, existsSync } = require("node:fs");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.170.0\\n");
  process.exit(0);
}
if (existsSync(${JSON.stringify(fakeNoStart)})) process.exit(1);
const LOG = ${JSON.stringify(fakeLog)};
const START_GATE = ${JSON.stringify(fakeStartGate)};
const HISTORY_GATE = ${JSON.stringify(fakeHistoryGate)};
const HOLD = ${JSON.stringify(fakeHold)};
const STREAM = ${JSON.stringify(fakeStream)};
const config = { config: { mcp_servers: {} }, layers: [] };
let buffer = "";
let threads = 0;
let turns = 0;
const held = new Set();
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const log = (entry) => appendFileSync(LOG, JSON.stringify(entry) + "\\n");
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const inputText = (input) => (Array.isArray(input) ? input.map((item) => item.text || "").join("\\n") : "");
const afterGate = (gate, message) => {
  if (!existsSync(gate)) return write(message);
  log({ method: "gate", gate });
  const poll = setInterval(() => {
    if (existsSync(gate)) return;
    clearInterval(poll);
    write(message);
  }, 20);
};
const answer = (message) => {
  const params = message.params || {};
  switch (message.method) {
    case "initialize": return afterGate(START_GATE, { id: message.id, result: {} });
    case "account/read": return write({ id: message.id, result: { account: { type: "chatgpt", email: "codex@example.com" } } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: "gpt-6-luna", displayName: "GPT-6 Luna" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": return write({ id: message.id, result: config });
    case "config/batchWrite": return write({ id: message.id, result: {} });
    case "thread/start": return write({ id: message.id, result: { thread: { id: process.pid + "-thread-" + (++threads), turns: [] } } });
    case "thread/resume": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/archive": return write({ id: message.id, result: {} });
    case "thread/turns/list":
    case "thread/items/list": return afterGate(HISTORY_GATE, { id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return afterGate(HISTORY_GATE, { id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/start": {
      const turnId = process.pid + "-turn-" + (++turns);
      const hold = existsSync(HOLD);
      log({ method: "turn/start", turnId, held: hold, text: inputText(params.input) });
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      if (hold && existsSync(STREAM)) {
        const note = { type: "agentMessage", id: "note-" + turnId, text: "", phase: "commentary" };
        write({ method: "item/started", params: { threadId: params.threadId, turnId, item: note } });
        write({ method: "item/agentMessage/delta", params: { threadId: params.threadId, turnId, itemId: note.id, delta: "Checking the orders." } });
      }
      if (hold) return held.add(turnId);
      const item = { type: "agentMessage", id: "message-" + turnId, text: "Report: all good.", phase: "final_answer" };
      write({ method: "item/completed", params: { threadId: params.threadId, turnId, item } });
      return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: turnId, status: "completed" } } });
    }
    case "turn/interrupt": {
      log({ method: "turn/interrupt", turnId: params.turnId });
      if (held.has(params.turnId)) return;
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
    }
    newline = buffer.indexOf("\\n");
  }
});
`;

const ONCE_INSTRUCTION = "Check the open orders and report.";
const SKIP_INSTRUCTION = "Check the new mail and report.";
const REMINDER_INSTRUCTION = "Send the renewal reminder.";
const INVOICE_INSTRUCTION = "Check the open invoices and report.";
const ARCHIVE_INSTRUCTION = "Check the archive and report.";
const RESTART_NOTE = "Do the routine again now.";

interface TurnEntry {
  text: string;
}

interface FirstRestart {
  onceRunStatus: string;
  onceRuns: number;
  onceTurns: number;
  retryHasNote: boolean;
  onceNextRunAt: string | undefined;
  skipRunStatus: string;
  skipDelivery: string;
  skipTurns: number;
  reminderRunStatus: string;
  reminderTurns: number;
}

interface SecondRestart {
  retriedStatus: string;
  endedStatus: string;
  delivery: string;
  onceTurns: number;
}

interface ProviderExit {
  stopRunStatus: string;
  stopRunTurns: number;
  stopRetryHasNote: boolean;
  liveRunStatus: string;
  liveRunTurns: number;
  liveRetryHasNote: boolean;
  skipRunStatus: string;
  skipTurns: number;
}

interface ThreadRoutineExit {
  crashRunStatus: string;
  crashTurns: number;
  crashRetryHasNote: boolean;
  stoppedRunStatus: string;
  stoppedTurns: number;
  deletedRunStatus?: string;
  deletedTurns?: number;
  agentStoppedRunStatus?: string;
  agentStoppedTurns?: number;
}

interface NewerSlotRestart {
  cutRunStatus: string;
  newerRunStatus: string;
  onceTurns: number;
  newerTurnHasNote: boolean;
}

interface UnrecoveredRestart {
  name: string;
  waitingRunStatus: string;
  cutRunStatus: string;
  newerRunStatus: string;
  turns: number;
}

const report: {
  firstRestart?: FirstRestart;
  secondRestart?: SecondRestart;
  newerSlotRestart?: NewerSlotRestart;
  providerExit?: ProviderExit;
  threadRoutineExit?: ThreadRoutineExit;
  unrecoveredRestarts: UnrecoveredRestart[];
  checks: { name: string; passed: boolean; detail?: string }[];
  passed: boolean;
  error?: string;
} = { unrecoveredRestarts: [], checks: [], passed: false };

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  prepareSecret: unused,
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

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs: number): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 50));
  }
}

function turns(instruction: string): TurnEntry[] {
  if (!existsSync(fakeLog)) return [];
  return completeLines(readFileSync(fakeLog, "utf8"))
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line))
    .filter((entry): entry is TurnEntry => isTurnStart(entry) && entry.text.includes(instruction));
}

function codexPidOf(instruction: string): number {
  const pid = Number(latestTurnId(instruction).split("-")[0]);
  assert.ok(Number.isInteger(pid) && pid > 0, `No Codex process for ${instruction}`);
  return pid;
}

function interruptSent(turnId: string): boolean {
  return completeLines(readFileSync(fakeLog, "utf8"))
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line))
    .some(
      (entry) =>
        typeof entry === "object" &&
        entry !== null &&
        "method" in entry &&
        entry.method === "turn/interrupt" &&
        "turnId" in entry &&
        entry.turnId === turnId,
    );
}

function latestTurnId(instruction: string): string {
  const started = completeLines(readFileSync(fakeLog, "utf8"))
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line))
    .filter(
      (entry): entry is TurnEntry & { turnId: string } =>
        isTurnStart(entry) && entry.text.includes(instruction) && "turnId" in entry && typeof entry.turnId === "string",
    )
    .at(-1);
  assert.ok(started, `No turn for ${instruction}`);
  return started.turnId;
}

function codexAvailable(service: Service): boolean {
  return (
    service.agents
      .getStatus()
      .providers?.some((provider) => provider.id === "codex" && provider.state === "available") ?? false
  );
}

async function stopCodexDuringTurn(service: Service, instruction: string) {
  await rm(fakeHold, { force: true });
  process.kill(codexPidOf(instruction), "SIGTERM");
  await waitFor("Codex to be reported as stopped", () => !codexAvailable(service), 10_000);
}

function isTurnStart(value: unknown): value is TurnEntry {
  return (
    typeof value === "object" &&
    value !== null &&
    "method" in value &&
    value.method === "turn/start" &&
    "text" in value &&
    typeof value.text === "string"
  );
}

function pass(name: string, condition: boolean, detail?: string) {
  report.checks.push({ name, passed: condition, ...(detail === undefined ? {} : { detail }) });
  assert.ok(condition, detail ? `${name}: ${detail}` : name);
}

function open() {
  const database = new OpenBotDatabase(userData);
  const store = new AgentStore(userData, home, database);
  const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
  const agents = new AgentService({
    store,
    mailbox,
    browser,
    preferredProvider: "codex",
    offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  });
  return { database, mailbox, agents };
}

type Service = ReturnType<typeof open>;

async function close(service: Service) {
  await runCauseEffect(service.agents.stop()).catch(() => {});
  service.database.close();
}

function makeDue(service: Service, routineIds: readonly string[]) {
  const due = new Date(Date.now() - 1_000).toISOString();
  const update = service.database.connection.prepare(
    "UPDATE projection_routine_triggers SET next_run_at = ? WHERE routine_id = ?",
  );
  for (const routineId of routineIds) update.run(due, routineId);
  service.agents.armRoutines();
}

function runs(service: Service, agentId: string, routineId: string): RoutineRun[] {
  return service.agents.listRoutineRuns({ agentId, routineId });
}

function idle(service: Service, agentId: string): boolean {
  return service.agents
    .listQueue(agentId)
    .deliveries.every((delivery) => !["queued", "starting", "running"].includes(delivery.status));
}

function runEnded(run: RoutineRun): boolean {
  return !["queued", "running", "needs-attention"].includes(run.status);
}

function gateReached(gate: string): boolean {
  return (
    existsSync(fakeLog) &&
    completeLines(readFileSync(fakeLog, "utf8")).some((line) => line === JSON.stringify({ method: "gate", gate }))
  );
}

function makeDueWhileClosed(databasePath: string, routineId: string) {
  const offline = new DatabaseSync(databasePath);
  offline
    .prepare("UPDATE projection_routine_triggers SET next_run_at = ? WHERE routine_id = ?")
    .run(new Date(Date.now() - 1_000).toISOString(), routineId);
  offline.close();
}

async function closeDuringRun(agentId: string, routineId: string): Promise<RoutineRun> {
  const known = new Set(runs(service, agentId, routineId).map((run) => run.id));
  const heldTurns = turns(ONCE_INSTRUCTION).length;
  await writeFile(fakeHold, "");
  makeDue(service, [routineId]);
  const cut = await waitFor(
    "the run to cut off",
    () => runs(service, agentId, routineId).find((run) => !known.has(run.id) && run.status === "running"),
    30_000,
  );
  await waitFor("the turn to cut off", () => turns(ONCE_INSTRUCTION).length === heldTurns + 1, 30_000);
  await close(service);
  await rm(fakeHold);
  return cut;
}

function newerRun(agentId: string, routineId: string, cut: RoutineRun): RoutineRun | undefined {
  return runs(service, agentId, routineId).find((run) => run.scheduledFor > cut.scheduledFor);
}

async function checkNewerSlotRuns(
  name: string,
  agentId: string,
  routineId: string,
  cut: RoutineRun,
  waiting: RoutineRun,
  turnsBefore: number,
) {
  const newer = await waitFor(
    `the newer slot to finish (${name})`,
    () => runs(service, agentId, routineId).find((run) => run.id === waiting.id && run.status === "succeeded"),
    30_000,
  );
  const ended = await waitFor(
    `the cut-off run to end (${name})`,
    () => runs(service, agentId, routineId).find((run) => run.id === cut.id && run.status !== "running"),
    30_000,
  );
  await waitFor(`the queue to be idle (${name})`, () => idle(service, agentId), 30_000);
  const added = turns(ONCE_INSTRUCTION).length - turnsBefore;
  report.unrecoveredRestarts.push({
    name,
    waitingRunStatus: waiting.status,
    cutRunStatus: ended.status,
    newerRunStatus: newer.status,
    turns: added,
  });
  pass(`${name}: the newer slot waits for the provider`, waiting.status === "queued", waiting.status);
  pass(`${name}: the cut-off run ends as interrupted`, ended.status === "interrupted", ended.status);
  pass(`${name}: only the newer slot runs, one time`, added === 1, String(added));
}

function deliveryStatus(service: Service, deliveryId: string | null): string {
  return (deliveryId && service.mailbox.getDelivery(deliveryId)?.delivery.status) || "missing";
}

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
let service = open();

try {
  await runCauseEffect(service.agents.initialize());
  const createAgent = (name: string) =>
    runCauseEffect(
      service.agents.createAgent({
        name,
        description: "Runs a daily check.",
        avatarSeed: name.toLowerCase(),
        avatarHue: null,
        initialMessage: "Hello.",
      }),
    );
  const orders = await createAgent("Orders");
  const mail = await createAgent("Mail");
  const reminders = await createAgent("Reminders");
  await waitFor(
    "the first chat turns to end",
    () => [orders.id, mail.id, reminders.id].every((agentId) => idle(service, agentId)),
    60_000,
  );
  const once = service.agents.createRoutine({
    agentId: orders.id,
    name: "Orders check",
    instruction: ONCE_INSTRUCTION,
    active: true,
    timezone: "UTC",
    schedule: { kind: "daily", time: "09:00" },
    missedPolicy: "run-once",
  });
  const skip = service.agents.createRoutine({
    agentId: mail.id,
    name: "Mail check",
    instruction: SKIP_INSTRUCTION,
    active: true,
    timezone: "UTC",
    schedule: { kind: "daily", time: "09:00" },
    missedPolicy: "skip",
  });
  const reminder = service.agents.createRoutine({
    agentId: reminders.id,
    name: "Renewal reminder",
    instruction: REMINDER_INSTRUCTION,
    active: true,
    timezone: "UTC",
    schedule: { kind: "once", date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), time: "09:00" },
    missedPolicy: "run-once",
  });

  await writeFile(fakeHold, "");
  makeDue(service, [once.id, skip.id, reminder.id]);
  await waitFor(
    "the routine turns to start and hold",
    () =>
      turns(ONCE_INSTRUCTION).length === 1 &&
      turns(SKIP_INSTRUCTION).length === 1 &&
      turns(REMINDER_INSTRUCTION).length === 1,
    90_000,
  );
  const reminderRun = await waitFor(
    "the one-time routine run to run",
    () => runs(service, reminders.id, reminder.id).find((run) => run.status === "running"),
    10_000,
  );
  const onceRun = await waitFor(
    "the run-once routine run to run",
    () => runs(service, orders.id, once.id).find((run) => run.status === "running"),
    10_000,
  );
  const skipRun = await waitFor(
    "the skip routine run to run",
    () => runs(service, mail.id, skip.id).find((run) => run.status === "running"),
    10_000,
  );
  await close(service);

  await rm(fakeHold);
  service = open();
  await runCauseEffect(service.agents.initialize());
  const retried = await waitFor(
    "the run-once routine run to finish after the restart",
    () => runs(service, orders.id, once.id).find((run) => run.id === onceRun.id && run.status === "succeeded"),
    60_000,
  );
  const skipped = await waitFor(
    "the skip routine run to end after the restart",
    () => runs(service, mail.id, skip.id).find((run) => run.id === skipRun.id && runEnded(run)),
    60_000,
  );
  const reminderDone = await waitFor(
    "the one-time routine run to finish after the restart",
    () => runs(service, reminders.id, reminder.id).find((run) => run.id === reminderRun.id && runEnded(run)),
    60_000,
  );
  const onceTurns = turns(ONCE_INSTRUCTION);
  const onceRoutine = service.agents.listRoutines(orders.id).find((routine) => routine.id === once.id);
  report.firstRestart = {
    onceRunStatus: retried.status,
    onceRuns: runs(service, orders.id, once.id).length,
    onceTurns: onceTurns.length,
    retryHasNote: onceTurns[1]?.text.includes(RESTART_NOTE) ?? false,
    onceNextRunAt: onceRoutine?.trigger.nextRunAt,
    skipRunStatus: skipped.status,
    skipDelivery: deliveryStatus(service, skipped.deliveryId),
    skipTurns: turns(SKIP_INSTRUCTION).length,
    reminderRunStatus: reminderDone.status,
    reminderTurns: turns(REMINDER_INSTRUCTION).length,
  };
  pass("The cut-off run-once routine run finishes after the restart", retried.status === "succeeded");
  pass("The retry uses the same run, so the slot gets no second run", runs(service, orders.id, once.id).length === 1);
  pass("The run-once routine runs one more time", onceTurns.length === 2, String(onceTurns.length));
  pass("The first run had no restart note", !onceTurns[0]?.text.includes(RESTART_NOTE));
  pass("The retry tells the agent to check what it already did", onceTurns[1]?.text.includes(RESTART_NOTE) === true);
  pass(
    "The next slot of the run-once routine is in the future",
    Date.parse(onceRoutine?.trigger.nextRunAt ?? "") > Date.now(),
    onceRoutine?.trigger.nextRunAt,
  );
  pass("The cut-off skip routine run stays interrupted", skipped.status === "interrupted", skipped.status);
  pass("The skip routine does not run again", turns(SKIP_INSTRUCTION).length === 1);
  pass("The cut-off one-time routine run finishes after the restart", reminderDone.status === "succeeded");
  pass(
    "The one-time routine runs one more time, with the note",
    turns(REMINDER_INSTRUCTION).length === 2 && turns(REMINDER_INSTRUCTION)[1]?.text.includes(RESTART_NOTE) === true,
    String(turns(REMINDER_INSTRUCTION).length),
  );

  await writeFile(fakeHold, "");
  makeDue(service, [once.id]);
  const secondRun = await waitFor(
    "the next run-once routine run to run",
    () => runs(service, orders.id, once.id).find((run) => run.id !== onceRun.id && run.status === "running"),
    90_000,
  );
  await waitFor("the next routine turn to hold", () => turns(ONCE_INSTRUCTION).length === 3, 30_000);
  await close(service);

  service = open();
  await runCauseEffect(service.agents.initialize());
  await waitFor("the retry of the next run to start and hold", () => turns(ONCE_INSTRUCTION).length === 4, 60_000);
  const retriedAgain = await waitFor(
    "the retried run to run",
    () => runs(service, orders.id, once.id).find((run) => run.id === secondRun.id && run.status === "running"),
    10_000,
  );
  await close(service);

  await rm(fakeHold);
  service = open();
  await runCauseEffect(service.agents.initialize());
  const ended = await waitFor(
    "the retried run to end after a second restart",
    () => runs(service, orders.id, once.id).find((run) => run.id === secondRun.id && runEnded(run)),
    60_000,
  );
  await waitFor("the agent queue to be idle", () => idle(service, orders.id), 30_000);
  report.secondRestart = {
    retriedStatus: retriedAgain.status,
    endedStatus: ended.status,
    delivery: deliveryStatus(service, ended.deliveryId),
    onceTurns: turns(ONCE_INSTRUCTION).length,
  };
  pass("A run that a second restart cuts off ends as interrupted", ended.status === "interrupted", ended.status);
  pass("A run is retried only one time", turns(ONCE_INSTRUCTION).length === 4, String(turns(ONCE_INSTRUCTION).length));

  await writeFile(fakeHold, "");
  makeDue(service, [once.id]);
  const cutRun = await waitFor(
    "a third run-once routine run to run",
    () =>
      runs(service, orders.id, once.id).find(
        (run) => run.id !== onceRun.id && run.id !== secondRun.id && run.status === "running",
      ),
    90_000,
  );
  await waitFor("the third routine turn to hold", () => turns(ONCE_INSTRUCTION).length === 5, 30_000);
  await close(service);

  await rm(fakeHold);
  const offline = new DatabaseSync(service.database.path);
  offline
    .prepare("UPDATE projection_routine_triggers SET next_run_at = ? WHERE routine_id = ?")
    .run(new Date(Date.now() - 1_000).toISOString(), once.id);
  offline.close();
  service = open();
  await runCauseEffect(service.agents.initialize());
  const newer = await waitFor(
    "the run of the newer slot to finish",
    () =>
      runs(service, orders.id, once.id).find(
        (run) => run.scheduledFor > cutRun.scheduledFor && run.status === "succeeded",
      ),
    90_000,
  );
  const cutEnded = await waitFor(
    "the cut-off run to end",
    () => runs(service, orders.id, once.id).find((run) => run.id === cutRun.id && runEnded(run)),
    30_000,
  );
  await waitFor("the agent queue to be idle again", () => idle(service, orders.id), 30_000);
  const newerTurn = turns(ONCE_INSTRUCTION)[5];
  report.newerSlotRestart = {
    cutRunStatus: cutEnded.status,
    newerRunStatus: newer.status,
    onceTurns: turns(ONCE_INSTRUCTION).length,
    newerTurnHasNote: newerTurn?.text.includes(RESTART_NOTE) ?? false,
  };
  pass("A cut-off run is not retried when a newer slot is due", cutEnded.status === "interrupted", cutEnded.status);
  pass(
    "Only the newer slot runs, one time and as a normal run",
    turns(ONCE_INSTRUCTION).length === 6 && newerTurn?.text.includes(RESTART_NOTE) === false,
    String(turns(ONCE_INSTRUCTION).length),
  );

  service.agents.updateRoutine({ agentId: orders.id, routineId: once.id, runIn: "chat" }, { legacyChat: true });
  await writeFile(fakeHold, "");
  makeDue(service, [once.id]);
  const knownRuns = new Set(runs(service, orders.id, once.id).map((run) => run.id));
  const stopRun = await waitFor(
    "a run-once routine run to run before the provider exits",
    () => runs(service, orders.id, once.id).find((run) => !knownRuns.has(run.id) && run.status === "running"),
    90_000,
  );
  await waitFor(
    "the routine turn to hold before the provider exits",
    () => turns(ONCE_INSTRUCTION).length === 7,
    30_000,
  );
  await stopCodexDuringTurn(service, ONCE_INSTRUCTION);
  await close(service);
  service = open();
  await runCauseEffect(service.agents.initialize());
  const stopRetried = await waitFor(
    "the run that its provider lost before the stop to finish after the restart",
    () => runs(service, orders.id, once.id).find((run) => run.id === stopRun.id && runEnded(run)),
    60_000,
  );
  await waitFor("the agent queue to be idle after the provider exit", () => idle(service, orders.id), 30_000);
  const stopTurns = turns(ONCE_INSTRUCTION);
  pass(
    "A run-once run whose provider exits just before a stop finishes after the restart",
    stopRetried.status === "succeeded",
    stopRetried.status,
  );
  pass(
    "That run runs one more time, with the note",
    stopTurns.length === 8 && stopTurns[7]?.text.includes(RESTART_NOTE) === true,
    String(stopTurns.length),
  );

  await writeFile(fakeHold, "");
  await writeFile(fakeStream, "");
  makeDue(service, [once.id]);
  knownRuns.add(stopRun.id);
  const liveRun = await waitFor(
    "a run-once routine run to run before a provider crash",
    () => runs(service, orders.id, once.id).find((run) => !knownRuns.has(run.id) && run.status === "running"),
    90_000,
  );
  await waitFor("the routine turn to hold before the crash", () => turns(ONCE_INSTRUCTION).length === 9, 30_000);
  await rm(fakeStream);
  await stopCodexDuringTurn(service, ONCE_INSTRUCTION);
  const liveRetried = await waitFor(
    "the run that its provider lost to finish after the provider starts again",
    () => runs(service, orders.id, once.id).find((run) => run.id === liveRun.id && runEnded(run)),
    60_000,
  );
  await waitFor("the agent queue to be idle after the crash", () => idle(service, orders.id), 30_000);
  const liveTurns = turns(ONCE_INSTRUCTION);
  const archive = service.agents.createRoutine(
    {
      agentId: reminders.id,
      name: "Archive check",
      instruction: ARCHIVE_INSTRUCTION,
      active: true,
      timezone: "UTC",
      schedule: { kind: "daily", time: "09:00" },
      missedPolicy: "run-once",
      runIn: "chat",
    },
    { legacyChat: true },
  );
  knownRuns.add(liveRun.id);
  await writeFile(fakeHold, "");
  makeDue(service, [once.id, archive.id]);
  const downRun = await waitFor(
    "a run-once routine run to run before its provider stays down",
    () => runs(service, orders.id, once.id).find((run) => !knownRuns.has(run.id) && run.status === "running"),
    90_000,
  );
  const archiveRun = await waitFor(
    "a second run-once routine run to run before its provider stays down",
    () => runs(service, reminders.id, archive.id).find((run) => run.status === "running"),
    90_000,
  );
  await waitFor(
    "both routine turns to hold before the provider stays down",
    () => turns(ONCE_INSTRUCTION).length === 11 && turns(ARCHIVE_INSTRUCTION).length === 1,
    30_000,
  );
  const downTurnId = latestTurnId(ONCE_INSTRUCTION);
  await writeFile(fakeNoStart, "");
  await stopCodexDuringTurn(service, ONCE_INSTRUCTION);
  const stopResult = await runCauseEffect(service.agents.interrupt(orders.id, downTurnId)).then(
    () => "ok",
    (error: unknown) => String(error),
  );
  const downEnded = await waitFor(
    "the stopped run to end while its provider stays down",
    () => runs(service, orders.id, once.id).find((run) => run.id === downRun.id && runEnded(run)),
    30_000,
  );
  const deleteResult = await runCauseEffect(
    service.agents.deleteRoutine({ agentId: reminders.id, routineId: archive.id }),
  ).then(
    () => "ok",
    (error: unknown) => String(error),
  );
  const archiveDeleted = !service.agents.listRoutines(reminders.id).some((routine) => routine.id === archive.id);
  await close(service);
  await rm(fakeNoStart);
  service = open();
  await runCauseEffect(service.agents.initialize());
  await waitFor("Codex to start after the provider was down", () => codexAvailable(service), 30_000);
  await waitFor(
    "the queues to be idle after the provider was down",
    () => idle(service, orders.id) && idle(service, reminders.id),
    30_000,
  );
  const downRunAfter = runs(service, orders.id, once.id).find((run) => run.id === downRun.id);
  pass("Stop works while the provider of a kept routine run cannot start", stopResult === "ok", stopResult);
  pass("The stopped run ends as interrupted", downEnded.status === "interrupted", downEnded.status);
  pass("Delete works while the provider of a kept routine run cannot start", deleteResult === "ok", deleteResult);
  pass("The routine is deleted", archiveDeleted, archiveRun.status);
  pass(
    "The stopped run does not run again after a restart",
    turns(ONCE_INSTRUCTION).length === 11 && downRunAfter?.status === "interrupted",
    `${turns(ONCE_INSTRUCTION).length} ${downRunAfter?.status}`,
  );
  pass(
    "The run of the deleted routine does not run again after a restart",
    turns(ARCHIVE_INSTRUCTION).length === 1,
    String(turns(ARCHIVE_INSTRUCTION).length),
  );
  service.agents.updateRoutine({ agentId: orders.id, routineId: once.id, runIn: "thread" });

  await writeFile(fakeHold, "");
  makeDue(service, [skip.id]);
  const skipTurnsBefore = turns(SKIP_INSTRUCTION).length;
  const lostSkipRun = await waitFor(
    "a skip routine run to run before a provider crash",
    () => runs(service, mail.id, skip.id).find((run) => run.id !== skipRun.id && run.status === "running"),
    90_000,
  );
  await waitFor("the skip routine turn to hold", () => turns(SKIP_INSTRUCTION).length === skipTurnsBefore + 1, 30_000);
  await stopCodexDuringTurn(service, SKIP_INSTRUCTION);
  const lostSkipEnded = await waitFor(
    "the skip routine run to end when its provider exits",
    () => runs(service, mail.id, skip.id).find((run) => run.id === lostSkipRun.id && runEnded(run)),
    30_000,
  );
  await waitFor("Codex to start again", () => codexAvailable(service), 30_000);
  await waitFor("the skip agent queue to be idle", () => idle(service, mail.id), 30_000);
  report.providerExit = {
    stopRunStatus: stopRetried.status,
    stopRunTurns: stopTurns.length,
    stopRetryHasNote: stopTurns[7]?.text.includes(RESTART_NOTE) ?? false,
    liveRunStatus: liveRetried.status,
    liveRunTurns: liveTurns.length,
    liveRetryHasNote: liveTurns[9]?.text.includes(RESTART_NOTE) ?? false,
    skipRunStatus: lostSkipEnded.status,
    skipTurns: turns(SKIP_INSTRUCTION).length - skipTurnsBefore,
  };
  pass(
    "A run-once run whose provider crashes finishes when the provider starts again",
    liveRetried.status === "succeeded",
    liveRetried.status,
  );
  pass(
    "That run runs one more time, with the note",
    liveTurns.length === 10 && report.providerExit.liveRetryHasNote,
    String(liveTurns.length),
  );
  pass(
    "A skip routine run whose provider exits ends as interrupted",
    lostSkipEnded.status === "interrupted",
    lostSkipEnded.status,
  );
  pass(
    "The skip routine run is not retried",
    report.providerExit.skipTurns === 1,
    String(report.providerExit.skipTurns),
  );

  const cutBeforeNoStart = await closeDuringRun(orders.id, once.id);
  makeDueWhileClosed(service.database.path, once.id);
  await writeFile(fakeNoStart, "");
  service = open();
  await runCauseEffect(service.agents.initialize());
  const waitingForStart = await waitFor(
    "the newer slot to wait while no provider starts",
    () => newerRun(orders.id, once.id, cutBeforeNoStart),
    10_000,
  );
  await close(service);
  const turnsWithoutProvider = turns(ONCE_INSTRUCTION).length;
  await rm(fakeNoStart);
  service = open();
  await runCauseEffect(service.agents.initialize());
  await checkNewerSlotRuns(
    "No provider starts",
    orders.id,
    once.id,
    cutBeforeNoStart,
    waitingForStart,
    turnsWithoutProvider,
  );

  for (const { name, gate } of [
    { name: "Slow provider start", gate: fakeStartGate },
    { name: "Slow recovery", gate: fakeHistoryGate },
  ]) {
    const cut = await closeDuringRun(orders.id, once.id);
    makeDueWhileClosed(service.database.path, once.id);
    await writeFile(gate, "");
    service = open();
    const initialized = runCauseEffect(service.agents.initialize());
    await waitFor(`the gate (${name})`, () => gateReached(gate), 20_000);
    service.agents.armRoutines();
    const waiting = await waitFor(`the newer slot to wait (${name})`, () => newerRun(orders.id, once.id, cut), 10_000);
    const turnsAtGate = turns(ONCE_INSTRUCTION).length;
    await rm(gate);
    await initialized;
    await checkNewerSlotRuns(name, orders.id, once.id, cut, waiting, turnsAtGate);
  }

  const invoices = await createAgent("Invoices");
  await waitFor("the Invoices chat turn to end", () => idle(service, invoices.id), 60_000);
  const threadRoutine = service.agents.createRoutine({
    agentId: invoices.id,
    name: "Invoices check",
    instruction: INVOICE_INSTRUCTION,
    active: true,
    timezone: "UTC",
    schedule: { kind: "daily", time: "09:00" },
    missedPolicy: "run-once",
    runIn: "thread",
  });
  const threadRuns = new Set<string>();
  const startHeldThreadRun = async (label: string, turnCount: number) => {
    await writeFile(fakeHold, "");
    await writeFile(fakeStream, "");
    makeDue(service, [threadRoutine.id]);
    const run = await waitFor(
      label,
      () =>
        runs(service, invoices.id, threadRoutine.id).find(
          (item) => !threadRuns.has(item.id) && item.status === "running",
        ),
      90_000,
    );
    threadRuns.add(run.id);
    await waitFor(`${label} to hold`, () => turns(INVOICE_INSTRUCTION).length === turnCount, 30_000);
    return run;
  };

  const crashRun = await startHeldThreadRun("a thread routine run to run before a provider crash", 1);
  await stopCodexDuringTurn(service, INVOICE_INSTRUCTION);
  const crashEnded = await waitFor(
    "the thread routine run to finish after the provider starts again",
    () => runs(service, invoices.id, threadRoutine.id).find((run) => run.id === crashRun.id && runEnded(run)),
    60_000,
  );
  await waitFor("the Invoices queue to be idle after the crash", () => idle(service, invoices.id), 30_000);
  const crashTurns = turns(INVOICE_INSTRUCTION);
  pass(
    "A run-once thread routine that streamed text finishes when its provider starts again",
    crashEnded.status === "succeeded",
    crashEnded.status,
  );
  pass(
    "That thread routine runs one more time, with the note",
    crashTurns.length === 2 && crashTurns[1]?.text.includes(RESTART_NOTE) === true,
    String(crashTurns.length),
  );

  const stoppedRun = await startHeldThreadRun("a thread routine run to run before a stop", 3);
  const stoppedTurnId = latestTurnId(INVOICE_INSTRUCTION);
  const taskId = service.mailbox.taskIdForDelivery(stoppedRun.deliveryId ?? "");
  assert.ok(taskId, "The thread routine run has no thread");
  const stopping = runCauseEffect(service.agents.stopTask({ agentId: invoices.id, taskId })).catch(() => {});
  await waitFor("the stop to reach Codex", () => interruptSent(stoppedTurnId), 10_000);
  await stopCodexDuringTurn(service, INVOICE_INSTRUCTION);
  await stopping;
  const stoppedEnded = await waitFor(
    "the stopped thread routine run to end after the provider exits",
    () => runs(service, invoices.id, threadRoutine.id).find((run) => run.id === stoppedRun.id && runEnded(run)),
    60_000,
  );
  await waitFor("Codex to start again after the stop", () => codexAvailable(service), 30_000);
  await waitFor("the Invoices queue to be idle after the stop", () => idle(service, invoices.id), 30_000);
  report.threadRoutineExit = {
    crashRunStatus: crashEnded.status,
    crashTurns: crashTurns.length,
    crashRetryHasNote: crashTurns[1]?.text.includes(RESTART_NOTE) ?? false,
    stoppedRunStatus: stoppedEnded.status,
    stoppedTurns: turns(INVOICE_INSTRUCTION).length - 2,
  };
  pass(
    "A run-once thread routine that the user stopped does not finish as succeeded when its provider exits",
    stoppedEnded.status !== "succeeded",
    stoppedEnded.status,
  );
  pass(
    "The stopped thread routine run is not retried",
    report.threadRoutineExit.stoppedTurns === 1,
    String(report.threadRoutineExit.stoppedTurns),
  );

  const agentStoppedRun = await startHeldThreadRun("a thread routine run to run before a chat-level stop", 4);
  const agentStoppedTurnId = latestTurnId(INVOICE_INSTRUCTION);
  const agentStopping = runCauseEffect(
    service.agents.interrupt(invoices.id, agentStoppedTurnId, undefined, { dropsQueued: true }),
  ).catch(() => {});
  await waitFor("the chat-level stop to reach Codex", () => interruptSent(agentStoppedTurnId), 10_000);
  await stopCodexDuringTurn(service, INVOICE_INSTRUCTION);
  await agentStopping;
  const agentStoppedEnded = await waitFor(
    "the thread routine run stopped without its thread to end after the provider exits",
    () => runs(service, invoices.id, threadRoutine.id).find((run) => run.id === agentStoppedRun.id && runEnded(run)),
    60_000,
  );
  await waitFor("Codex to start again after the chat-level stop", () => codexAvailable(service), 30_000);
  await waitFor("the Invoices queue to be idle after the chat-level stop", () => idle(service, invoices.id), 30_000);
  const agentStoppedTurns = turns(INVOICE_INSTRUCTION).length - 3;
  report.threadRoutineExit.agentStoppedRunStatus = agentStoppedEnded.status;
  report.threadRoutineExit.agentStoppedTurns = agentStoppedTurns;
  pass(
    "A run-once thread routine stopped without its thread ID does not finish as succeeded when its provider exits",
    agentStoppedEnded.status !== "succeeded",
    agentStoppedEnded.status,
  );
  pass(
    "The thread routine run stopped without its thread ID is not retried",
    agentStoppedTurns === 1,
    String(agentStoppedTurns),
  );

  const deletedRun = await startHeldThreadRun("a thread routine run to run before a delete", 5);
  const deletedTurnId = latestTurnId(INVOICE_INSTRUCTION);
  const deleting = runCauseEffect(
    service.agents.deleteRoutine({ agentId: invoices.id, routineId: threadRoutine.id }),
  ).catch(() => {});
  await waitFor("the delete to reach Codex", () => interruptSent(deletedTurnId), 10_000);
  await stopCodexDuringTurn(service, INVOICE_INSTRUCTION);
  await deleting;
  await waitFor("Codex to start again after the delete", () => codexAvailable(service), 30_000);
  await waitFor(
    "the deleted thread routine run to end",
    () =>
      !service.agents.listRoutines(invoices.id).some((routine) => routine.id === threadRoutine.id) ||
      runs(service, invoices.id, threadRoutine.id).some((run) => run.id === deletedRun.id && runEnded(run)),
    60_000,
  );
  await waitFor("the Invoices queue to be idle after the delete", () => idle(service, invoices.id), 30_000);
  const deletedTurns = turns(INVOICE_INSTRUCTION).length - 4;
  const deletedRunStatus = service.agents.listRoutines(invoices.id).some((routine) => routine.id === threadRoutine.id)
    ? (runs(service, invoices.id, threadRoutine.id).find((run) => run.id === deletedRun.id)?.status ?? "missing")
    : "deleted";
  report.threadRoutineExit.deletedTurns = deletedTurns;
  report.threadRoutineExit.deletedRunStatus = deletedRunStatus;
  pass(
    "A run-once thread routine that the user deletes does not finish as succeeded when its provider exits",
    deletedRunStatus !== "succeeded",
    deletedRunStatus,
  );
  pass("The deleted thread routine run is not retried", deletedTurns === 1, String(deletedTurns));
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await close(service);
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
