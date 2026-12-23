import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import type { MessagingOrigin } from "../src/backend/mailbox-store";
import { getString, isRecord } from "../src/backend/protocol";
import { completeLines } from "./complete-lines";
import { idleAgentBrowser as browser } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/agent-delete-stops-work-e2e");
const PERSON = { id: "owner-e2e", name: "Owner" };
const CODEX_GIVES_UP_MS = 9_000;
const root = await mkdtemp(join(tmpdir(), "openbot-delete-stops-work-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const crashedData = join(root, "crashed-user-data");
const logPath = join(root, "protocol.jsonl");
const silentStartPath = `${logPath}.silent-start`;
const failedStopPath = `${logPath}.failed-stop`;
const fakeCodex = join(root, "codex");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
process.env.OPENBOT_FAKE_CODEX_LOG = logPath;
mkdirSync(home, { recursive: true });
mkdirSync(crashedData, { recursive: true });
writeFileSync(logPath, "");

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_CODEX = `#!/usr/bin/env node
const fs = require("node:fs");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.178.0\\n");
  process.exit(0);
}
const logPath = process.env.OPENBOT_FAKE_CODEX_LOG;
const log = (entry) => fs.appendFileSync(logPath, JSON.stringify(entry) + "\\n");
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
const held = new Set();
const waitingStarts = new Set();
let buffer = "";
let threads = 0;
let turns = 0;
process.stdout.on("error", (error) => { if (error.code === "EPIPE") process.exit(0); throw error; });
const write = (...messages) => process.stdout.write(messages.map((message) => JSON.stringify(message) + "\\n").join(""));
const endTurn = (threadId, turnId, status) => ({ method: "turn/completed", params: { threadId, turn: { id: turnId, status } } });
const answer = (message) => {
  const params = message.params || {};
  const reply = (result) => write({ id: message.id, result });
  switch (message.method) {
    case "account/read": return reply({ account: { type: "chatgpt", email: "codex@example.com" } });
    case "account/rateLimits/read": return reply({ rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null });
    case "model/list": return reply({ data: [{ model: "gpt-5.5", displayName: "GPT-5.5" }] });
    case "plugin/list": return reply({ marketplaces: [] });
    case "config/read": return reply(config);
    case "thread/start":
    case "thread/resume": return reply({ thread: { id: message.method === "thread/start" ? "thread-" + process.pid + "-" + (++threads) : params.threadId, turns: [] } });
    case "thread/backgroundTerminals/list":
    case "thread/turns/list":
    case "thread/items/list": return reply({ data: [], nextCursor: null });
    case "thread/read": return reply({ thread: { id: params.threadId, turns: [] } });
    case "thread/unsubscribe": return reply({ status: "Unsubscribed" });
    case "initialize":
    case "config/batchWrite":
    case "thread/name/set":
    case "thread/archive": return reply({});
    case "turn/start": {
      if (fs.existsSync(logPath + ".silent-start")) {
        if (!waitingStarts.has(message.id)) log({ waits: "start" });
        waitingStarts.add(message.id);
        return void setTimeout(() => answer(message), 25);
      }
      const turnId = "turn-" + process.pid + "-" + (++turns);
      const threadId = params.threadId;
      const text = (params.input || []).filter((part) => part.type === "text").map((part) => part.text).join("\\n");
      const work = (text.match(/HOLD-[A-Z0-9]+/g) || []).at(-1);
      const user = { type: "userMessage", id: "user-" + turnId, content: params.input };
      log({ started: work || "answered", threadId, turnId });
      write(
        { id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } },
        { method: "turn/started", params: { threadId, turn: { id: turnId } } },
        { method: "item/started", params: { threadId, turnId, item: user } },
        { method: "item/completed", params: { threadId, turnId, item: user } },
      );
      if (work) return void held.add(turnId);
      const item = { type: "agentMessage", id: "message-" + turnId, text: "Noted.", phase: "final_answer" };
      write({ method: "item/completed", params: { threadId, turnId, item } }, endTurn(threadId, turnId, "completed"));
      const own = text.match(/OWN-[A-Z0-9]+/);
      if (own) setTimeout(() => {
        const ownTurnId = "own-" + turnId;
        held.add(ownTurnId);
        log({ started: own[0], threadId, turnId: ownTurnId });
        write({ method: "turn/started", params: { threadId, turn: { id: ownTurnId } } });
      }, 200);
      return;
    }
    case "thread/compact/start": {
      const turnId = "compaction-" + process.pid + "-" + (++turns);
      held.add(turnId);
      log({ started: "COMPACTION", threadId: params.threadId, turnId });
      return write({ id: message.id, result: {} }, { method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
    }
    case "turn/interrupt": {
      if (fs.existsSync(logPath + ".failed-stop")) {
        fs.rmSync(logPath + ".failed-stop");
        return write({ id: message.id, error: { code: -32603, message: "The stop failed." } });
      }
      reply({});
      log({ stopped: params.turnId });
      if (held.delete(params.turnId)) write(endTurn(params.threadId, params.turnId, "interrupted"));
      return;
    }
    default:
      return write({ id: message.id, error: { code: -32601, message: "Method not found: " + message.method } });
  }
};
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  for (let newline = buffer.indexOf("\\n"); newline >= 0; newline = buffer.indexOf("\\n")) {
    const text = buffer.slice(0, newline);
    buffer = buffer.slice(newline + 1);
    if (!text) continue;
    const message = JSON.parse(text);
    if (message.method && message.id !== undefined) answer(message);
  }
});
`;

const report: { checks: { name: string; passed: boolean; detail?: string }[]; passed: boolean; error?: string } = {
  checks: [],
  passed: false,
};

function pass(name: string, condition: boolean, detail?: string) {
  report.checks.push({ name, passed: condition, ...(condition || detail === undefined ? {} : { detail }) });
  assert.ok(condition, `${name}${detail ? `: ${detail}` : ""}`);
}

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

function protocol(field: "started" | "stopped" | "waits"): { value: string; turnId: string | null }[] {
  return completeLines(readFileSync(logPath, "utf8"))
    .filter(Boolean)
    .map((line): unknown => JSON.parse(line))
    .filter(isRecord)
    .flatMap((entry) => {
      const value = getString(entry, field);
      return value ? [{ value, turnId: getString(entry, "turnId") }] : [];
    });
}

const turnOf = (work: string) => protocol("started").find((entry) => entry.value === work)?.turnId;
const wasStopped = (work: string) => protocol("stopped").some((entry) => entry.value === turnOf(work));

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
function openService(folder: string) {
  const database = new OpenBotDatabase(folder);
  const store = new AgentStore(folder, home, database);
  const mailbox = new MailboxStore(folder, store.sharedRoot, store.database);
  const agents = new AgentService({
    store,
    mailbox,
    browser,
    preferredProvider: "codex",
    offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
    busyMessageMode: () => "queue",
  });
  return { database, store, mailbox, agents };
}

const { database, store, mailbox, agents } = openService(userData);

const exists = (agentId: string) => agents.listAgents().some((agent) => agent.id === agentId);

async function createAgent(name: string): Promise<string> {
  const agent = await runCauseEffect(
    agents.createAgentProfile({ name, description: name, avatarSeed: name.toLowerCase(), avatarHue: null }),
  );
  return agent.id;
}

async function startHeld(agentId: string, work: string): Promise<void> {
  await runCauseEffect(agents.sendMessage({ agentId, text: work }));
  await waitFor(`${work} to run`, () => turnOf(work));
}

async function sendWithoutStart(agentId: string, text: string): Promise<void> {
  const waiting = protocol("waits").length;
  await writeFile(silentStartPath, "");
  await runCauseEffect(agents.sendMessage({ agentId, text }));
  await waitFor(`${text} to wait for its start`, () => protocol("waits").length > waiting);
}

async function refusal(work: Promise<unknown>): Promise<string> {
  return work.then(
    () => "no refusal",
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
}

async function createChannel(name: string, members: string[]): Promise<string> {
  const channelId = randomUUID();
  await runCauseEffect(
    agents.channels.command(
      {
        type: "save",
        operationId: randomUUID(),
        channelId,
        draft: {
          name,
          title: "",
          instructions: "",
          members: members.map((agentId) => ({ agentId })),
          leadAgentId: members[0] ?? null,
        },
      },
      PERSON,
    ),
  );
  return channelId;
}

async function sendToChannel(channelId: string, text: string, recipientAgentId: string): Promise<void> {
  await runCauseEffect(
    agents.channels.command(
      {
        type: "send",
        operationId: randomUUID(),
        channelId,
        text,
        recipientAgentId,
        replyToMessageId: null,
        attachmentDraftIds: [],
      },
      PERSON,
    ),
  );
}

async function ask(
  senderId: string,
  recipientId: string,
  text: string,
  options: { messagingReturn?: MessagingOrigin; expectsReply?: boolean } = {},
): Promise<string> {
  const receipt = await runCauseEffect(
    mailbox.enqueue({
      sender: { kind: "agent", agentId: senderId },
      recipientAgentIds: [recipientId],
      text,
      replyToMessageId: null,
      expectsReply: true,
      ...options,
    }),
  );
  const [delivery] = receipt.deliveries;
  const messageId = delivery && mailbox.getDelivery(delivery.id)?.delivery.messageId;
  assert.ok(messageId, "The request has no message id.");
  return messageId;
}

const answersTo = (recipientId: string, requestId: string) =>
  mailbox.listQueue(recipientId).deliveries.filter((delivery) => delivery.replyToMessageId === requestId);

const STOP_FIRST = sourceText("error.agent.stopBeforeDelete");

try {
  await runCauseEffect(agents.initialize());
  const chief = await createAgent("Chief");

  const builder = await createAgent("Builder");
  await startHeld(builder, "HOLD-MAIN");
  await runCauseEffect(agents.startTask({ agentId: builder, text: "HOLD-THREAD" }));
  await waitFor("HOLD-THREAD to run", () => turnOf("HOLD-THREAD"));
  const channelId = await createChannel("Launch", [builder, chief]);
  await sendToChannel(channelId, "HOLD-CHANNEL", builder);
  await waitFor("HOLD-CHANNEL to run", () => turnOf("HOLD-CHANNEL"));
  await sendToChannel(channelId, "HOLD-CHIEF", chief);
  await waitFor("HOLD-CHIEF to run", () => turnOf("HOLD-CHIEF"));
  const connection = agents.messaging.store.ensureConnection("slack", "workspace-e2e", "Workspace");
  const received = await runCauseEffect(
    agents.messaging.receive({
      connectionId: connection.connectionId,
      agentId: builder,
      platformChannelId: "channel-e2e",
      threadKey: "thread-e2e",
      isDirect: true,
      title: "Slack",
      text: "HOLD-SLACK",
      sourcePaths: [],
      idempotencyKey: "slack-e2e-1",
      origin: {
        platformMessageId: "slack-message-1",
        authorId: "slack-author",
        authorName: "Ada",
      },
    }),
  );
  assert.equal(received.status, "queued", JSON.stringify(received));
  await waitFor("HOLD-SLACK to run", () => turnOf("HOLD-SLACK"));
  await runCauseEffect(agents.sendMessage({ agentId: builder, text: "HOLD-LATER" }));
  const requestId = await ask(chief, builder, "Build the page.");
  const chatLink = agents.messaging.store.ensureLink({
    connectionId: connection.connectionId,
    agentId: chief,
    platformChannelId: "chief-channel-e2e",
    threadKey: "chief-thread-e2e",
    isDirect: true,
    title: "Slack",
  });
  const chatOrigin = {
    linkId: chatLink.linkId,
    platformMessageId: "slack-message-2",
    authorId: "slack-author",
    authorName: "Ada",
  };
  const chatRequest = await ask(chief, builder, "Build the shop.", { messagingReturn: chatOrigin });
  const handoff = await ask(chief, builder, "Clean the old pages.", { expectsReply: false });
  const works = ["HOLD-MAIN", "HOLD-THREAD", "HOLD-CHANNEL", "HOLD-SLACK"];

  database.connection.exec(`VACUUM INTO '${join(crashedData, "openbot.db")}'`);
  const olderClient = await refusal(runCauseEffect(agents.deleteAgent(builder)));
  pass(
    "A delete without the new choice refuses a busy agent and stops nothing",
    olderClient === STOP_FIRST && exists(builder) && works.every((work) => !wasStopped(work)),
    olderClient,
  );
  await runCauseEffect(agents.ensureAgentDeletable(builder, true));
  pass(
    "The check before the approval card stops nothing",
    works.every((work) => !wasStopped(work)),
  );

  const startedAt = Date.now();
  await runCauseEffect(agents.deleteAgent(builder, "delete", true));
  const tookMs = Date.now() - startedAt;
  pass("The delete removes an agent that works in every place", !exists(builder) && tookMs < 20_000, `${tookMs} ms`);
  for (const work of works) pass(`The delete stopped ${work}`, wasStopped(work));
  pass("The waiting message of the deleted agent never ran", turnOf("HOLD-LATER") === undefined);
  pass("The work of another agent in the same channel continues", !wasStopped("HOLD-CHIEF"));

  const [task] = agents.channels.store.tasks(channelId).filter((candidate) => candidate.ownerAgentId === builder);
  pass(
    "The channel task of the deleted agent waits as stopped",
    task?.state === "paused" && task.error === sourceText("error.backend.channelTaskStopped"),
    JSON.stringify(task),
  );
  assert.ok(task);
  await runCauseEffect(
    agents.channels.command(
      { type: "reassign", operationId: randomUUID(), channelId, taskId: task.id, recipientAgentId: chief },
      PERSON,
    ),
  );
  const reassigned = agents.channels.store.tasks(channelId).find((candidate) => candidate.id === task.id);
  pass(
    "A person can give the stopped channel task to another agent",
    reassigned?.ownerAgentId === chief && reassigned.state !== "paused",
    JSON.stringify(reassigned),
  );

  const [note] = await waitFor("the note to the asking agent", () => {
    const answers = answersTo(chief, requestId);
    return answers.length > 0 && answers;
  });
  pass(
    "The agent that waits for an answer gets one note that names the deleted agent",
    answersTo(chief, requestId).length === 1 && Boolean(note?.text.includes("a person deleted the agent Builder")),
    JSON.stringify(note),
  );
  const chatNote = mailbox.deliveryForKey(`failed-request:deleted:${builder}:${chatRequest}`)?.delivery;
  pass(
    "The agent that handed work over with no answer expected gets a note too",
    answersTo(chief, handoff).length === 1,
    JSON.stringify(answersTo(chief, handoff)),
  );
  pass(
    "The note for a request from a chat app goes back to that chat",
    chatNote !== undefined && mailbox.messagingOrigin(chatNote.id)?.platformMessageId === chatOrigin.platformMessageId,
    JSON.stringify(chatNote),
  );
  await waitFor("the asking agent to read the note", () => answersTo(chief, requestId)[0]?.status === "completed");

  const late = await createAgent("Late");
  await sendWithoutStart(late, "HOLD-LATE");
  const lateDelete = runCauseEffect(agents.deleteAgent(late, "delete", true));
  assert.ok(agents.isDeletingAgent(late));
  rmSync(silentStartPath);
  await lateDelete;
  pass("A turn that starts during the delete is stopped too", !exists(late) && wasStopped("HOLD-LATE"));

  const retried = await createAgent("Retried");
  await startHeld(retried, "HOLD-RETRIED");
  await writeFile(failedStopPath, "");
  const retriedAt = Date.now();
  await runCauseEffect(agents.deleteAgent(retried, "delete", true));
  const retriedMs = Date.now() - retriedAt;
  pass(
    "A stop that fails once is sent again",
    !exists(retried) && wasStopped("HOLD-RETRIED") && retriedMs < CODEX_GIVES_UP_MS,
    `${retriedMs} ms`,
  );

  const roomy = await createAgent("Roomy");
  const roomyChannel = await createChannel("Room", [roomy, chief]);
  await sendToChannel(roomyChannel, "HOLD-ROOMY", roomy);
  await waitFor("HOLD-ROOMY to run", () => turnOf("HOLD-ROOMY"));
  await writeFile(failedStopPath, "");
  const roomyAt = Date.now();
  await runCauseEffect(agents.deleteAgent(roomy, "delete", true));
  const roomyMs = Date.now() - roomyAt;
  pass(
    "A stop that fails once in a channel is sent again",
    !exists(roomy) && wasStopped("HOLD-ROOMY") && roomyMs < CODEX_GIVES_UP_MS,
    `${roomyMs} ms`,
  );

  const starter = await createAgent("Starter");
  const starterChannel = await createChannel("Own work", [starter, chief]);
  await sendToChannel(starterChannel, "Watch the build. OWN-CHANNEL", starter);
  await waitFor("the turn that the provider starts itself", () => turnOf("OWN-CHANNEL"));
  await waitFor("the channel task to complete", () =>
    agents.channels.store.tasks(starterChannel).every((candidate) => candidate.state === "completed"),
  );
  const starterAt = Date.now();
  await runCauseEffect(agents.deleteAgent(starter, "delete", true));
  const starterMs = Date.now() - starterAt;
  pass(
    "A turn that the provider started itself in a channel is stopped",
    !exists(starter) && wasStopped("OWN-CHANNEL") && starterMs < CODEX_GIVES_UP_MS,
    `${starterMs} ms`,
  );

  const compactor = await createAgent("Compactor");
  await runCauseEffect(agents.sendMessage({ agentId: compactor, text: "Hello." }));
  await waitFor("the first answer", () =>
    mailbox.listQueue(compactor).deliveries.some((delivery) => delivery.status === "completed"),
  );
  await runCauseEffect(agents.compactAgentContext(compactor));
  await waitFor("the compaction to run", () => turnOf("COMPACTION"));
  const compactorAt = Date.now();
  const compactorDelete = await refusal(runCauseEffect(agents.deleteAgent(compactor, "delete", true)));
  const compactorMs = Date.now() - compactorAt;
  pass(
    "A running compaction is stopped",
    compactorDelete === "no refusal" &&
      !exists(compactor) &&
      wasStopped("COMPACTION") &&
      compactorMs < CODEX_GIVES_UP_MS,
    JSON.stringify({ compactorDelete, compactorMs }),
  );

  const locked = await createAgent("Locked");
  await startHeld(locked, "HOLD-LOCKED");
  const lockedRequest = await ask(chief, locked, "Open the file.");
  store.database.connection.exec(
    "CREATE TRIGGER e2e_keep_agent BEFORE DELETE ON projection_agents BEGIN SELECT RAISE(ABORT, 'kept by the test'); END",
  );
  const failedDelete = await refusal(runCauseEffect(agents.deleteAgent(locked, "delete", true)));
  pass(
    "A delete that fails after the stop tells no agent that its teammate is deleted",
    failedDelete !== "no refusal" && exists(locked) && answersTo(chief, lockedRequest).length === 0,
    JSON.stringify({ failedDelete, answers: answersTo(chief, lockedRequest).length }),
  );
  store.database.connection.exec("DROP TRIGGER e2e_keep_agent");
  await runCauseEffect(agents.deleteAgent(locked, "delete", true));
  pass("The delete works when the cause is gone", !exists(locked));
  pass(
    "The agent that waits for an answer gets its note when the second delete succeeds",
    answersTo(chief, lockedRequest).length === 1,
    JSON.stringify(answersTo(chief, lockedRequest)),
  );

  const split = await createAgent("Split");
  const splitRequest = await ask(chief, split, "HOLD-SPLIT");
  await runCauseEffect(agents.sendMessage({ agentId: split, text: "Then continue." }));
  const splitCount = await ask(chief, split, "Count the photos.");
  const splitHandoff = await ask(chief, split, "Sort the photos.", { expectsReply: false });
  const splitNotes = mailbox.deletedTeammateNotes({ id: split, name: "Split" }, [splitCount, splitHandoff], () => true);
  assert.equal(splitNotes.length, 2);
  await waitFor("HOLD-SPLIT to run", () => turnOf("HOLD-SPLIT"));
  const stubborn = await createAgent("Stubborn");
  await sendWithoutStart(stubborn, "HOLD-STUBBORN");
  await runCauseEffect(agents.sendMessage({ agentId: stubborn, text: "HOLD-AFTER" }));
  const stubbornRequest = await ask(chief, stubborn, "Listen.");
  const waitingStarts = protocol("waits").length;
  await runCauseEffect(agents.startTask({ agentId: split, text: "HOLD-SPLITTHREAD" }));
  await waitFor("the thread to wait for its start", () => protocol("waits").length > waitingStarts);
  const [failedStop, failedSplit] = await Promise.all(
    [stubborn, split].map((agentId) => refusal(runCauseEffect(agents.deleteAgent(agentId, "delete", true)))),
  );
  const kept = mailbox.listQueue(stubborn).deliveries.filter((delivery) => delivery.status === "queued");
  pass(
    "Work that does not end in time keeps the agent, its waiting messages and today's error",
    failedStop === STOP_FIRST &&
      exists(stubborn) &&
      kept.length === 2 &&
      answersTo(chief, stubbornRequest).length === 0,
    JSON.stringify({ failedStop, kept: kept.map((delivery) => delivery.text) }),
  );
  rmSync(silentStartPath);
  await waitFor("the kept work to run", () => turnOf("HOLD-STUBBORN"));
  await runCauseEffect(agents.deleteAgent(stubborn, "delete", true));
  pass("A second delete removes the agent", !exists(stubborn) && wasStopped("HOLD-STUBBORN"));

  pass(
    "A stopped request gets no note while its agent stays",
    failedSplit === STOP_FIRST && wasStopped("HOLD-SPLIT") && answersTo(chief, splitRequest).length === 0,
    JSON.stringify({ failedSplit, answers: answersTo(chief, splitRequest) }),
  );
  await waitFor("the kept handoff to complete", () =>
    mailbox
      .listQueue(split)
      .deliveries.some((delivery) => delivery.messageId === splitHandoff && delivery.status === "completed"),
  );
  pass(
    "An answered request and a completed handoff need no note",
    mailbox.unfinishedTeammateNotes(split, splitNotes).length === 0,
  );
  await runCauseEffect(agents.deleteAgent(split, "delete", true));
  pass(
    "The second delete tells the agent whose request the first delete stopped",
    !exists(split) && answersTo(chief, splitRequest).length === 1,
    JSON.stringify(answersTo(chief, splitRequest)),
  );
  pass(
    "A handoff that completed after the failed delete gets no note",
    answersTo(chief, splitHandoff).length === 0,
    JSON.stringify(answersTo(chief, splitHandoff)),
  );

  const idle = await createAgent("Idle");
  await runCauseEffect(agents.deleteAgent(idle, "delete", true));
  pass("An idle agent is deleted", !exists(idle));

  const orphan = await createAgent("Orphan");
  const orphanChannel = await createChannel("Orphan room", [orphan, chief]);
  await startHeld(orphan, "HOLD-LOSTMAIN");
  await runCauseEffect(agents.startTask({ agentId: orphan, text: "HOLD-LOSTTHREAD" }));
  await sendToChannel(orphanChannel, "HOLD-LOSTCHANNEL", orphan);
  const lostTurns = await waitFor("the work of the agent whose provider exits", () => {
    const turns = ["HOLD-LOSTMAIN", "HOLD-LOSTTHREAD", "HOLD-LOSTCHANNEL"].flatMap((work) => turnOf(work) ?? []);
    return turns.length === 3 && turns;
  });
  await rm(fakeCodex);
  for (const pid of new Set(lostTurns.map((turnId) => Number(turnId.split("-")[1])))) process.kill(pid, "SIGKILL");
  await waitFor("the provider to be gone", () => agents.getStatus().phase !== "ready");
  const orphanAt = Date.now();
  const orphanDelete = await refusal(runCauseEffect(agents.deleteAgent(orphan, "delete", true)));
  const orphanMs = Date.now() - orphanAt;
  pass(
    "Work whose provider process ended and does not come back is ended",
    orphanDelete === "no refusal" && !exists(orphan) && orphanMs < 20_000,
    JSON.stringify({ orphanDelete, orphanMs }),
  );

  await runCauseEffect(agents.stop());
  process.env.OPENBOT_CODEX_PATH = join(root, "missing-codex");
  const crashed = openService(crashedData);
  try {
    await runCauseEffect(crashed.agents.initialize());
    await runCauseEffect(crashed.agents.readConversation(builder));
    const unfinished = crashed.mailbox.hasStartedDelivery(builder);
    const silent = await runCauseEffect(
      crashed.mailbox.enqueue({
        sender: { kind: "agent", agentId: chief },
        recipientAgentIds: [builder],
        text: "Ask the others.",
        replyToMessageId: null,
        expectsReply: true,
      }),
    );
    const silentId = silent.deliveries[0]?.id;
    assert.ok(silentId);
    const silentRequest = crashed.mailbox.getDelivery(silentId)?.delivery.messageId;
    assert.ok(silentRequest);
    const silentNotes = crashed.mailbox.deletedTeammateNotes(
      { id: builder, name: "Builder" },
      [silentRequest],
      () => true,
    );
    await runCauseEffect(crashed.mailbox.markStarting(silentId));
    await runCauseEffect(crashed.mailbox.markRunning(silentId, "turn-silent"));
    await runCauseEffect(crashed.mailbox.markTerminal(silentId, "completed"));
    pass(
      "A request that completed with no answer keeps its note",
      silentNotes.length === 1 && crashed.mailbox.unfinishedTeammateNotes(builder, silentNotes).length === 1,
    );
    const crashedAt = Date.now();
    const crashedDelete = await refusal(runCauseEffect(crashed.agents.deleteAgent(builder, "delete", true)));
    const crashedMs = Date.now() - crashedAt;
    const leftTasks = crashed.agents.channels.store.tasks(channelId).filter((entry) => entry.ownerAgentId === builder);
    pass(
      "Work that a crash left open is ended when its provider is gone",
      unfinished &&
        crashedDelete === "no refusal" &&
        !crashed.agents.listAgents().some((agent) => agent.id === builder) &&
        leftTasks.every((entry) => entry.state === "paused") &&
        crashedMs < 20_000,
      JSON.stringify({ unfinished, crashedDelete, crashedMs, leftTasks }),
    );
  } finally {
    await runCauseEffect(crashed.agents.stop()).catch(() => {});
    crashed.database.close();
  }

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
  for (const check of report.checks) process.stdout.write(`${check.passed ? "ok  " : "FAIL"} ${check.name}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
process.exit();
