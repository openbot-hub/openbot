import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { agentSteersTurns } from "@openbot/contracts/agent-providers";
import type { ConversationMessage } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { progressUpdateIds, projectChatMessages } from "../apps/mobile/src/features/chat/model/chat-messages";
import { ModelCatalog } from "../src/backend/agent/model-catalog";
import type { AgentClient } from "../src/backend/agent-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { type AppServerNotification, getRecord, getString } from "../src/backend/protocol";
import { NO_PROVIDER_CREDENTIALS, requireProviderDriver } from "../src/backend/provider-drivers";
import {
  installFakeAgent,
  readJsonl,
  startThread,
  steerRefusal,
  stopClients,
  waitForEntry,
} from "./provider-fakes/host";
import { type RunningTurn, startWork } from "./provider-fakes/running-turn";

const DESKTOP_PROJECTION_MODULE = "../src/renderer/src/app-message-projection";
const DESKTOP_NARRATION_MODULE = "../src/renderer/src/features/conversation/narration-rows";

interface DesktopRow {
  kind: string;
  id: string;
  body: string;
}

const { toAgentMessages }: { toAgentMessages(messages: readonly ConversationMessage[]): DesktopRow[] } = await import(
  DESKTOP_PROJECTION_MODULE
);
const {
  naturalThreadRows,
}: {
  naturalThreadRows(
    messages: readonly DesktopRow[],
    provider: SteeringProvider,
    held: () => boolean,
    showAcpNotes: boolean,
  ): DesktopRow[];
} = await import(DESKTOP_NARRATION_MODULE);

const OUT = resolve(import.meta.dirname, "../.openbot-build/opencode-steer-e2e");
const TURN_TIMEOUT_MS = 20_000;
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

interface LogEntry {
  event: string;
  sessionId?: string;
  text?: string;
  content?: string[];
}

interface CatalogSteering {
  models: { id: string; steersTurns: boolean }[];
  listedModel: boolean;
  unlistedModel: boolean;
}

interface ShownReply {
  id: string;
  text: string;
  phase: string | null;
  steersBefore: number;
  startedAt: number;
}

interface ShownChat {
  phone: string[];
  phoneOutsideSteps: string[];
  desktop: string[];
}

interface Report {
  passed: boolean;
  answerAfterSteer?: { status: string | null; replies: ShownReply[] };
  workAfterSteer?: { status: string | null; replies: ShownReply[] };
  chatAfterSteer?: Record<string, ShownChat | undefined>;
  twoSteers?: { status: string | null; replies: ShownReply[] };
  heldReplyAtSteer?: { status: string | null; replies: ShownReply[] };
  catalog?: { withMethod: CatalogSteering; withoutMethod: CatalogSteering };
  steered?: { turnId: string; reply: string; status: string | null; steering: LogEntry };
  wrongTurn?: { refused: string; requests: number };
  afterTurn?: { refused: string; requests: number };
  promptRequired?: { refused: string; status: string | null; reply: string; cancelSent: boolean };
  withoutMethod?: { refused: string; requests: number; cancelSent: boolean };
  failure?: string;
}

const root = await mkdtemp(join(tmpdir(), "openbot-opencode-steer-e2e-"));
const report: Report = { passed: false };
const clients: AgentClient[] = [];

type SteeringProvider = "opencode" | "copilot";

async function open(
  name: string,
  env: Readonly<Record<string, string>>,
  version = "2.3.0",
  provider: SteeringProvider = "opencode",
): Promise<{ client: AgentClient; log: string }> {
  const executable = join(root, name, "bin", provider);
  const log = join(root, name, "agent.jsonl");
  await installFakeAgent(executable, "opencode-steer", { FAKE_LOG: log, ...env });
  const client = requireProviderDriver(provider).createClient(
    { executable, version, source: "managed" },
    10_000,
    NO_PROVIDER_CREDENTIALS,
  );
  clients.push(client);
  client.start();
  return { client, log };
}

function steer(
  client: AgentClient,
  thread: string,
  turnId: string,
  input: readonly Record<string, string | readonly never[]>[],
  fromUser = true,
): Promise<string | null> {
  return runCauseEffect(
    client.request(
      "turn/steer",
      {
        threadId: thread,
        expectedTurnId: turnId,
        clientUserMessageId: "delivery-1",
        input,
        ...(fromUser ? { fromUser } : {}),
      },
      (value) => getString(value, "turnId"),
    ),
  );
}

async function catalogSteering(client: AgentClient): Promise<CatalogSteering> {
  const catalog = new ModelCatalog({
    client: () => client,
    isSignedOut: () => false,
    requestTimeoutMs: 10_000,
    recordProviderError: () => undefined,
    startSettingsChanged: () => Effect.void,
  });
  const { models } = await runCauseEffect(catalog.read(client, requireProviderDriver("opencode").catalog, 10_000));
  assert.ok(models.length > 0, "The catalog must list an OpenCode model.");
  return {
    models: models.map((model) => ({ id: model.id, steersTurns: model.steersTurns === true })),
    listedModel: agentSteersTurns({ provider: "opencode", model: models[0]?.id ?? "" }, models),
    unlistedModel: agentSteersTurns({ provider: "opencode", model: "openai/not-listed" }, models),
  };
}

const requests = async (log: string) =>
  (await readJsonl<LogEntry>(log)).filter((entry) => entry.event === "steering").length;

async function steerDuringReply(
  client: AgentClient,
  thread: string,
  log: string,
  messages: readonly string[],
  steerAfterMethod?: string,
  fromUser = true,
) {
  const started = new Map<string, number>();
  const completed: { id: string; text: string; phase: string | null }[] = [];
  const methods = new Set<string>();
  let events = 0;
  let listener: ((notification: AppServerNotification) => void) | undefined;
  const waiting: (() => void)[] = [];
  const replyStarted = (count: number) =>
    new Promise<void>((resolve) => {
      if (started.size >= count) resolve();
      else waiting.push(() => started.size >= count && resolve());
    });
  const methodSeen = (method: string) =>
    new Promise<void>((resolve) => {
      if (methods.has(method)) resolve();
      else waiting.push(() => methods.has(method) && resolve());
    });
  const done = new Promise<string | null>((finish, fail) => {
    const timer = setTimeout(() => fail(new Error("The turn did not complete.")), TURN_TIMEOUT_MS);
    listener = (notification) => {
      if (getString(notification.params, "threadId") !== thread) return;
      events += 1;
      methods.add(notification.method);
      const item = getRecord(notification.params, "item");
      const id = getString(item, "id");
      if (id && getString(item, "type") === "agentMessage") {
        if (!started.has(id)) started.set(id, events);
        if (notification.method === "item/completed")
          completed.push({ id, text: getString(item, "text") ?? "", phase: getString(item, "phase") });
      }
      for (const check of waiting) check();
      if (notification.method === "turn/completed") {
        clearTimeout(timer);
        if (listener) client.off("notification", listener);
        finish(getString(getRecord(notification.params, "turn"), "status"));
      }
    };
    client.on("notification", listener);
  });
  done.catch(() => undefined);
  const response = await runCauseEffect(
    client.request(
      "turn/start",
      { threadId: thread, input: [{ type: "text", text: "ask", text_elements: [] }] },
      (value) => value,
    ),
  );
  const turnId = getString(getRecord(response, "turn"), "id");
  if (!turnId) throw new Error("turn/start answers no turn id.");
  await waitForEntry(log, (entry) => entry.event === "prompt" && entry.text === "ask");
  if (steerAfterMethod)
    await Promise.race([
      methodSeen(steerAfterMethod),
      done.then(() => {
        throw new Error(`The turn ended before ${steerAfterMethod}.`);
      }),
    ]);
  const steerTimes: number[] = [];
  for (const [index, message] of messages.entries()) {
    await replyStarted(index + 1);
    if (index > 0 && steerAfterMethod) await methodSeen("turn/plan/updated");
    steerTimes.push(events);
    await steer(client, thread, turnId, [{ type: "text", text: message, text_elements: [] }], fromUser);
  }
  const status = await done;
  const replies = completed.map((reply) => {
    const at = started.get(reply.id) ?? Number.POSITIVE_INFINITY;
    return { ...reply, steersBefore: steerTimes.filter((time) => time < at).length, startedAt: at };
  });
  return { status, replies, turnId, steerTimes };
}

type SteeredTurn = Awaited<ReturnType<typeof steerDuringReply>>;

function shownInChat(
  { turnId, replies, steerTimes }: SteeredTurn,
  acpNotes = false,
  provider: SteeringProvider = "opencode",
): ShownChat {
  const at = (event: number) => new Date(event * 1_000).toISOString();
  const stored: ConversationMessage[] = [
    { id: turnId, turnId, author: "user", text: "ask", createdAt: at(0), status: "completed" },
    ...steerTimes.map(
      (time, index): ConversationMessage => ({
        id: `steer-${index}`,
        turnId,
        author: "user",
        text: `steer ${index}`,
        createdAt: at(time + 0.5),
        status: "completed",
        steered: true,
      }),
    ),
    ...[...new Map(replies.map((reply) => [reply.id, reply])).values()].map(
      (reply): ConversationMessage => ({
        id: reply.id,
        turnId,
        author: "assistant",
        text: reply.text,
        createdAt: at(reply.startedAt),
        status: "completed",
        itemType: reply.phase ?? undefined,
      }),
    ),
  ];
  const messages = stored.sort((left, right) => left.createdAt.localeCompare(right.createdAt));
  const updates = { provider: () => provider, acpNotes };
  const bubbles = progressUpdateIds(messages, updates);
  return {
    phone: projectChatMessages(messages, null, null, updates).flatMap((row) =>
      row.kind === "message" ? [row.body] : [],
    ),
    phoneOutsideSteps: messages.flatMap(({ id, text }) => (bubbles.has(id) ? [text] : [])),
    desktop: naturalThreadRows(toAgentMessages(messages), provider, () => false, acpNotes).flatMap((row) =>
      row.kind === "text" ? [row.body] : [],
    ),
  };
}

async function stop(client: AgentClient, thread: string, turn: RunningTurn): Promise<void> {
  await runCauseEffect(client.request("turn/interrupt", { threadId: thread, turnId: turn.id }, (value) => value));
  await turn.done;
}

try {
  const image = join(root, "screen.png");
  await writeFile(image, PNG);

  const { client, log } = await open("native", {});
  const withMethod = await catalogSteering(client);
  assert.equal(withMethod.listedModel, true, "An OpenCode with the request must steer.");
  assert.equal(withMethod.unlistedModel, true, "Each model of an OpenCode with the request must steer.");
  const thread = await startThread(client, { cwd: root });

  const turn = await startWork(client, thread, log);
  const answer = await steer(client, thread, turn.id, [
    { type: "text", text: "use the other branch", text_elements: [] },
    { type: "localImage", path: image },
  ]);
  assert.equal(answer, turn.id);
  const finished = await turn.done;
  const entries = await readJsonl<LogEntry>(log);
  const steering = entries.find((entry) => entry.event === "steering");
  assert.ok(steering, "The steer must send _session/steering.");
  assert.equal(steering.sessionId, thread);
  assert.equal(steering.text, "use the other branch");
  assert.deepEqual(steering.content, ["text", "image"]);
  assert.equal(finished.status, "completed");
  assert.match(finished.reply, /steered: use the other branch/u);
  assert.equal(entries.filter((entry) => entry.event === "prompt").length, 1, "The steer must not send a prompt.");
  assert.ok(!entries.some((entry) => entry.event === "cancel"), "The steer must not cancel the turn.");
  report.steered = { turnId: turn.id, reply: finished.reply, status: finished.status, steering };

  const second = await startWork(client, thread, log);
  const before = await requests(log);
  const wrongTurn = await steerRefusal(steer(client, thread, "another-turn", [{ type: "text", text: "late" }]));
  assert.equal(await requests(log), before);
  report.wrongTurn = { refused: wrongTurn, requests: (await requests(log)) - before };
  await steer(client, thread, second.id, [{ type: "text", text: "end" }]);
  await second.done;

  const ended = await requests(log);
  const afterTurn = await steerRefusal(steer(client, thread, second.id, [{ type: "text", text: "too late" }]));
  assert.equal(await requests(log), ended);
  report.afterTurn = { refused: afterTurn, requests: (await requests(log)) - ended };

  const ids = await open("reply-ids", { FAKE_REPLY_IDS: "1" });
  const idsThread = await startThread(ids.client, { cwd: root });
  const answerAfterSteer = await steerDuringReply(ids.client, idsThread, ids.log, ["what is the answer"]);
  assert.equal(answerAfterSteer.status, "completed");
  assert.deepEqual(
    answerAfterSteer.replies.map(({ text, phase, steersBefore }) => ({ text, phase, steersBefore })),
    [
      { text: "Ready.", phase: "final_answer", steersBefore: 0 },
      { text: "answer: what is the answer", phase: "final_answer", steersBefore: 1 },
    ],
    "The reply open at the steer stays whole, and the answer to the steer is a new reply that starts after it.",
  );
  assert.notEqual(answerAfterSteer.replies[0]?.id, answerAfterSteer.replies[1]?.id);
  report.answerAfterSteer = answerAfterSteer;

  const work = await open("work-after-steer", { FAKE_REPLY_IDS: "1", FAKE_WORK_AFTER_STEER: "1" });
  const workThread = await startThread(work.client, { cwd: root });
  const workAfterSteer = await steerDuringReply(work.client, workThread, work.log, ["switch the branch"]);
  assert.equal(workAfterSteer.status, "completed");
  assert.deepEqual(
    workAfterSteer.replies.map(({ text, phase, steersBefore }) => ({ text, phase, steersBefore })),
    [
      { text: "Ready.", phase: "commentary", steersBefore: 0 },
      { text: "answer: switch the branch", phase: "commentary", steersBefore: 1 },
      { text: "done", phase: "final_answer", steersBefore: 1 },
    ],
    "When work follows the steer, the reply before it stays a step note and is not the answer of the turn.",
  );
  report.workAfterSteer = workAfterSteer;

  const reply = "answer: switch the branch";
  const chatOf = async (
    name: string,
    env: Readonly<Record<string, string>>,
    {
      provider = "opencode",
      fromUser = true,
      messages = ["switch the branch"],
    }: { provider?: SteeringProvider; fromUser?: boolean; messages?: readonly string[] } = {},
  ) => {
    const opened = await open(
      `chat-${name}`,
      { FAKE_REPLY_IDS: "1", FAKE_WORK_AFTER_STEER: "1", ...env },
      "2.3.0",
      provider,
    );
    const chatThread = await startThread(opened.client, { cwd: root });
    const turn = await steerDuringReply(
      opened.client,
      chatThread,
      opened.log,
      messages,
      env.FAKE_STEER_AT ? "thread/tokenUsage/updated" : undefined,
      fromUser,
    );
    return shownInChat(turn, false, provider);
  };
  const steeredSteps = await Promise.all(
    (["opencode", "copilot"] as const).flatMap((provider) =>
      ["tool", "thinking", "text"].flatMap((steerAt) =>
        (provider === "opencode" ? ["0", "1", "inside"] : ["0", "1"]).map(async (thinks) => {
          const name = `${provider}-${steerAt}-thinks-${thinks}`;
          const env = { FAKE_STEER_AT: steerAt, FAKE_THINK_ANSWER: thinks };
          return [name, await chatOf(name, env, { provider })] as const;
        }),
      ),
    ),
  );
  const retried = await chatOf("retried", { FAKE_STEER_AT: "tool", FAKE_RETRY_ANSWER: "1" });
  const twoMessages = await Promise.all(
    (["opencode", "copilot"] as const).map((provider) =>
      chatOf(
        `${provider}-two-messages`,
        { FAKE_STEER_AT: "text", FAKE_STEERS_PER_TURN: "2" },
        { provider, messages: ["the first question", "the second question"] },
      ),
    ),
  );
  const teammate = await chatOf("teammate", {}, { fromUser: false });
  const chatAfterSteer = {
    writing: shownInChat(workAfterSteer),
    writingWithNotes: shownInChat(workAfterSteer, true),
    ...Object.fromEntries(steeredSteps),
    retried,
    opencodeTwoMessages: twoMessages[0],
    copilotTwoMessages: twoMessages[1],
    teammate,
  };
  report.chatAfterSteer = chatAfterSteer;
  const withReply = ["ask", "steer 0", reply, "done"];
  const onlyReply = { phone: withReply, phoneOutsideSteps: [reply], desktop: withReply };
  assert.deepEqual(chatAfterSteer.writing, onlyReply, "The chat shows the reply to the steer once.");
  for (const [name, shown] of steeredSteps)
    assert.deepEqual(shown, onlyReply, `Only the note that the agent writes after it read the steer shows (${name}).`);
  assert.deepEqual(retried, onlyReply, "A reply that the model writes again shows once, without its cut attempt.");
  const twoReplies = ["answer: the first question", "answer: the second question"];
  const withTwoReplies = ["ask", "steer 0", "steer 1", ...twoReplies, "done"];
  for (const shown of twoMessages)
    assert.deepEqual(
      shown,
      { phone: withTwoReplies, phoneOutsideSteps: twoReplies, desktop: withTwoReplies },
      "A second message that comes while the agent thinks about the first gets its own reply.",
    );
  const withNotes = ["ask", "Ready.", "steer 0", reply, "done"];
  assert.deepEqual(chatAfterSteer.writingWithNotes, {
    phone: withNotes,
    phoneOutsideSteps: ["Ready.", reply],
    desktop: withNotes,
  });
  const withoutNotes = ["ask", "steer 0", "done"];
  assert.deepEqual(
    teammate,
    { phone: withoutNotes, phoneOutsideSteps: [], desktop: withoutNotes },
    "The reply to a message that no user sent stays in the steps.",
  );

  const twice = await open("two-steers", { FAKE_REPLY_IDS: "1", FAKE_STEERS_PER_TURN: "2" });
  const twiceThread = await startThread(twice.client, { cwd: root });
  const twoSteers = await steerDuringReply(twice.client, twiceThread, twice.log, ["first question", "second question"]);
  assert.equal(twoSteers.status, "completed");
  assert.deepEqual(
    twoSteers.replies.map(({ text, phase, steersBefore }) => ({ text, phase, steersBefore })),
    [
      { text: "Ready.", phase: "final_answer", steersBefore: 0 },
      { text: "answer: first question", phase: "final_answer", steersBefore: 1 },
      { text: "answer: second question", phase: "final_answer", steersBefore: 2 },
    ],
    "Each steer in one turn gets its own reply below it, and each earlier reply completes.",
  );
  report.twoSteers = twoSteers;

  const held = await open("held-reply-at-steer", { FAKE_REPLY_IDS: "1", FAKE_HELD_REPLY: "1" });
  const heldThread = await startThread(held.client, { cwd: root });
  const heldReplyAtSteer = await steerDuringReply(
    held.client,
    heldThread,
    held.log,
    ["what is the answer"],
    "thread/tokenUsage/updated",
  );
  assert.equal(heldReplyAtSteer.status, "completed");
  assert.deepEqual(
    heldReplyAtSteer.replies
      .filter(({ id }) => !id.includes(":thought"))
      .map(({ text, phase, steersBefore }) => ({ text, phase, steersBefore })),
    [
      { text: "Before.\n\nReady.", phase: "final_answer", steersBefore: 0 },
      { text: "answer: what is the answer", phase: "final_answer", steersBefore: 1 },
    ],
    "A reply whose thinking block is still open at the steer stays above the steer.",
  );
  report.heldReplyAtSteer = heldReplyAtSteer;

  const idle = await open("prompt-required", { FAKE_NEVER_RUNNING: "1" });
  const idleThread = await startThread(idle.client, { cwd: root });
  const idleTurn = await startWork(idle.client, idleThread, idle.log);
  const promptRequired = await steerRefusal(
    steer(idle.client, idleThread, idleTurn.id, [{ type: "text", text: "steer" }]),
  );
  const idleFinished = await idleTurn.done;
  const idleCancel = (await readJsonl<LogEntry>(idle.log)).some((entry) => entry.event === "cancel");
  assert.equal(idleFinished.status, "completed");
  assert.match(idleFinished.reply, /done without steering/u);
  assert.equal(idleCancel, false);
  report.promptRequired = {
    refused: promptRequired,
    status: idleFinished.status,
    reply: idleFinished.reply,
    cancelSent: idleCancel,
  };

  const old = await open("without-method", { FAKE_NO_STEERING: "1" }, "2.2.6");
  const withoutMethod = await catalogSteering(old.client);
  assert.equal(withoutMethod.listedModel, false, "An OpenCode without the request must not steer.");
  assert.equal(withoutMethod.unlistedModel, false, "An OpenCode without the request must not steer.");
  report.catalog = { withMethod, withoutMethod };
  const oldThread = await startThread(old.client, { cwd: root });
  const oldTurn = await startWork(old.client, oldThread, old.log);
  const oldRefusal = await steerRefusal(steer(old.client, oldThread, oldTurn.id, [{ type: "text", text: "steer" }]));
  const oldEntries = await readJsonl<LogEntry>(old.log);
  const cancelSent = oldEntries.some((entry) => entry.event === "cancel");
  assert.equal(await requests(old.log), 0, "An OpenCode without the request must not get it.");
  assert.equal(cancelSent, false);
  report.withoutMethod = { refused: oldRefusal, requests: await requests(old.log), cancelSent };
  await stop(old.client, oldThread, oldTurn);

  report.passed = true;
} catch (error) {
  report.failure = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await stopClients(clients);
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
