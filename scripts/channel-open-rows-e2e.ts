import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";

const OUT = resolve(import.meta.dirname, "../.openbot-build/channel-open-rows-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-channel-open-rows-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const release = join(root, "release");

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
const fs = require("node:fs");
if (process.argv.includes("--version")) { process.stdout.write("codex-cli 0.160.1\\n"); process.exit(0); }
const RELEASE = ${JSON.stringify(release)};
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
let buffer = "";
let threads = 0;
let turns = 0;
const running = new Map();
process.stdout.on("error", (error) => { if (error.code === "EPIPE") process.exit(0); throw error; });
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const finish = (turnId, status) => {
  const turn = running.get(turnId);
  if (!turn) return;
  running.delete(turnId);
  if (status === "completed") {
    const item = { type: "agentMessage", id: "message-" + turnId, text: "Done.", phase: "final_answer" };
    write({ method: "item/completed", params: { threadId: turn.threadId, turnId, item } });
  }
  write({ method: "turn/completed", params: { threadId: turn.threadId, turn: { id: turnId, status } } });
};
const plan = (turnId, states) => write({ method: "turn/plan/updated", params: { threadId: running.get(turnId).threadId, turnId, explanation: null, plan: states.map((status, index) => ({ step: "Step " + (index + 1), status })) } });
const holdUntilRelease = (turnId, file) => {
  if (!running.has(turnId)) return;
  if (fs.existsSync(file)) {
    plan(turnId, fs.readFileSync(file, "utf8") === "clear" ? [] : ["completed", "completed", "completed"]);
    return setTimeout(() => finish(turnId, "completed"), 50);
  }
  setTimeout(() => holdUntilRelease(turnId, file), 25);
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
    case "thread/start": return write({ id: message.id, result: { thread: { id: "thread-" + process.pid + "-" + (++threads), turns: [] } } });
    case "thread/resume": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/turns/list":
    case "thread/items/list": return write({ id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/start": {
      const turnId = "turn-" + process.pid + "-" + (++turns);
      const text = (params.input || []).map((item) => item.text || "").join("\\n");
      const hold = text.includes("Select the channel members") ? null : /HOLD-([a-z-]+)/.exec(text);
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      running.set(turnId, { threadId: params.threadId });
      fs.appendFileSync(RELEASE + "-prompts", JSON.stringify(text) + "\\n");
      if (text.includes("RETRY-") && !text.includes("Select the channel members")) {
        const itemId = "cut-" + turnId;
        const thread = { threadId: params.threadId, turnId };
        write({ method: "item/started", params: { ...thread, item: { type: "agentMessage", id: itemId, text: "", phase: "final_answer" } } });
        write({ method: "item/agentMessage/delta", params: { ...thread, itemId, delta: "The page is" } });
        return setTimeout(() => {
          write({ method: "error", params: { ...thread, willRetry: true, error: { message: "Reconnecting... 1/5" } } });
          setTimeout(() => finish(turnId, "completed"), 100);
        }, 400);
      }
      if (!hold) return setTimeout(() => finish(turnId, "completed"), 50);
      plan(turnId, ["completed", "inProgress", "pending"]);
      const note = { type: "agentMessage", id: "note-" + turnId, text: "Working on " + turnId + ".", phase: "commentary" };
      write({ method: "item/completed", params: { threadId: params.threadId, turnId, item: note } });
      return holdUntilRelease(turnId, RELEASE + "-" + hold[1]);
    }
    case "turn/steer": {
      const turnId = params.expectedTurnId;
      const steered = running.get(turnId);
      steered.steers = (steered.steers || 0) + 1;
      const next = steered.steers === 1 ? ["completed", "completed", "inProgress"] : ["completed", "inProgress", "completed"];
      if (steered.steers > 1) plan(turnId, next);
      return setTimeout(() => {
        write({ id: message.id, result: { turnId } });
        setTimeout(() => running.has(turnId) && plan(turnId, next), 100);
      }, 150);
    }
    case "turn/interrupt":
      write({ id: message.id, result: {} });
      return finish(params.turnId, "interrupted");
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

const ended = (status: string | undefined) =>
  status === "completed" || status === "failed" || status === "interrupted" || status === "cancelled";

interface Check {
  name: string;
  passed: boolean;
  detail: unknown;
}
const report: { checks: Check[]; passed: boolean; error?: string; checkedAt?: string } = { checks: [], passed: false };

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const person = { id: "local", name: "Alex" };

function openHost() {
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
  return { database, store, agents };
}
let host = openHost();

async function createAgent(name: string) {
  const agent = await runCauseEffect(
    host.agents.createAgent({
      name,
      description: "Checks channel task cards.",
      avatarSeed: name.toLowerCase().replaceAll(" ", "-"),
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await waitFor(`${name}'s first turn`, () => {
    const { deliveries } = host.agents.listQueue(agent.id);
    return deliveries.length > 0 && deliveries.every((delivery) => ended(delivery.status));
  });
  return agent;
}

async function createChannel(name: string) {
  const lead = await createAgent(`Lead ${name}`);
  const helper = await createAgent(`Helper ${name}`);
  const channelId = randomUUID();
  await runCauseEffect(
    host.agents.channels.command(
      {
        type: "save",
        operationId: randomUUID(),
        channelId,
        draft: {
          name,
          title: "",
          instructions: "",
          members: [{ agentId: lead.id }, { agentId: helper.id }],
          leadAgentId: lead.id,
        },
      },
      person,
    ),
  );
  return channelId;
}

async function send(channelId: string, text: string, recipientAgentId: string | null = null) {
  await runCauseEffect(
    host.agents.channels.command(
      {
        type: "send",
        operationId: randomUUID(),
        channelId,
        text,
        recipientAgentId,
        replyToMessageId: null,
        attachmentDraftIds: [],
      },
      person,
    ),
  );
}

const rows = (channelId: string) => host.agents.channels.store.messages(channelId);
const cards = (channelId: string) =>
  rows(channelId)
    .filter(({ message }) => message.itemType === "plan")
    .map(({ id, message }) => ({
      copy: /-revision-\d+$/.exec(id)?.[0] ?? "first",
      status: message.status,
      steps: message.plan?.steps.map((step) => step.status),
    }));
const openCards = (channelId: string) => cards(channelId).filter((card) => card.status === "streaming");
const openRows = (channelId: string) => rows(channelId).filter(({ message }) => message.status === "streaming");
const activeAssignments = (channelId: string) =>
  host.agents.channels.store
    .assignments(channelId)
    .filter((assignment) => ["starting", "running", "queued"].includes(assignment.state));

function check(name: string, passed: boolean, detail: unknown) {
  report.checks.push({ name, passed, detail });
}

async function startTask(name: string) {
  const channelId = await createChannel(name);
  await send(channelId, `HOLD-${name} build the page`);
  await waitFor(`${name}: the running card`, () => openCards(channelId).length === 1);
  return channelId;
}

async function followUp(channelId: string, name: string, text: string, count: number) {
  await send(channelId, text);
  const expected = count === 1 ? ["completed", "completed", "inProgress"] : ["completed", "inProgress", "completed"];
  await waitFor(
    `${name}: follow-up ${count}`,
    () =>
      activeAssignments(channelId).some((item) => item.taskRevision === count && item.pendingRevision === null) &&
      openCards(channelId).some((card) => sameJson(card.steps, expected)),
  );
  check(`${name}: one card is in progress after "${text}"`, openCards(channelId).length === 1, cards(channelId));
}

async function endTask(channelId: string, name: string, how: "done" | "clear") {
  writeFileSync(`${release}-${name}`, how);
  await waitFor(`${name}: the end of the task`, () => activeAssignments(channelId).length === 0);
}

async function runScenario(name: string, followUps: readonly string[], how: "done" | "clear" | "stop") {
  const channelId = await startTask(name);
  for (const [index, text] of followUps.entries()) await followUp(channelId, name, text, index + 1);
  if (how === "stop") {
    const task = host.agents.channels.store.tasks(channelId)[0];
    assert.ok(task);
    await runCauseEffect(
      host.agents.channels.command(
        { type: "stop", operationId: randomUUID(), channelId, taskId: task.id, recipientAgentId: null },
        person,
      ),
    );
    await waitFor(`${name}: the stop`, () => activeAssignments(channelId).length === 0);
  } else await endTask(channelId, name, how);
  const shown = cards(channelId);
  check(`${name}: no row stays open`, openRows(channelId).length === 0, shown);
  check(
    `${name}: every card keeps its three steps`,
    shown.length === followUps.length + 1 && shown.every((card) => card.steps?.length === 3),
    shown,
  );
  if (how !== "stop")
    check(
      `${name}: no card says that finished work stopped`,
      shown.every((card) => card.status === "completed"),
      shown,
    );
  else check(`${name}: the newest card says that the work stopped`, shown.at(-1)?.status === "interrupted", shown);
  return channelId;
}

async function stoppedNotesStayInContext(channelId: string) {
  const { store } = host.agents.channels;
  const helper = store.get(channelId).members[1];
  const note = rows(channelId).find(({ message }) => message.text.startsWith("Working on "))?.message.text;
  assert.ok(helper && note);
  const request = "Say what is left to do.";
  await send(channelId, request, helper.agentId);
  const prompt = await waitFor("stopped: the prompt of the other agent", () =>
    readFileSync(`${release}-prompts`, "utf8")
      .split("\n")
      .find((line) => line.includes(request)),
  );
  check("stopped: another agent still gets the notes of the stopped turn", prompt.includes(note), { note });
}

async function cutAnswerIsNoAnswer(name: string) {
  const channelId = await createChannel(name);
  await send(channelId, `RETRY-${name} build the page`);
  const cut = () => rows(channelId).filter(({ id }) => id.startsWith("cut-"));
  await waitFor(`${name}: the cut answer`, () => cut().length === 1);
  await waitFor(`${name}: the end of the task`, () => activeAssignments(channelId).length === 0);
  const shown = cut().map(({ message }) => message.status);
  check(
    `${name}: an answer that the provider replaced does not count as completed`,
    sameJson(shown, ["interrupted"]),
    shown,
  );
}

async function leftOpenByAnOlderVersion(channelId: string) {
  await runCauseEffect(host.agents.stop());
  host.database.connection
    .prepare(
      `UPDATE projection_channel_messages
       SET message_json = json_set(message_json, '$.message.status', 'streaming')
       WHERE channel_id = ? AND json_extract(message_json, '$.message.itemType') = 'plan'`,
    )
    .run(channelId);
  const before = cards(channelId);
  host.database.close();
  host = openHost();
  await runCauseEffect(host.agents.initialize());
  await waitFor("the repair at start", () => openRows(channelId).length === 0, 10_000).catch(() => undefined);
  const after = cards(channelId);
  check("restart: cards that an older version left open are closed", openRows(channelId).length === 0, {
    before,
    after,
  });
  check(
    "restart: the repaired cards keep their steps and do not say that the work stopped",
    after.every((card, index) => card.status === "completed" && sameJson(card.steps, before[index]?.steps)),
    after,
  );
}

const sameJson = (left: unknown, right: unknown) => JSON.stringify(left) === JSON.stringify(right);

try {
  await runCauseEffect(host.agents.initialize());
  const [, followed, , , stopped] = await Promise.all([
    runScenario("control", [], "done"),
    runScenario("follow-up", ["use a blue title"], "done"),
    runScenario("two-follow-ups", ["use a blue title", "add a footer"], "done"),
    runScenario("cleared-list", [], "clear"),
    runScenario("stopped", ["use a blue title"], "stop"),
    cutAnswerIsNoAnswer("cut-answer"),
  ]);
  await stoppedNotesStayInContext(stopped);
  await leftOpenByAnOlderVersion(followed);
  report.passed = report.checks.every((entry) => entry.passed);
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  if (!report.passed) process.exitCode = 1;
  await runCauseEffect(host.agents.stop()).catch(() => {});
  report.checkedAt = new Date().toISOString();
  host.database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  for (const entry of report.checks) process.stdout.write(`${entry.passed ? "PASS" : "FAIL"} ${entry.name}\n`);
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
