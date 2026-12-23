import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/agent-providers";
import type { AgentApproval, ChannelCommand, ConversationSnapshot } from "@openbot/contracts/ipc";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { AttentionRegistry } from "../src/backend/agent/attention-registry";
import { promptQuestions } from "../src/backend/agent/prompts";
import type { ProviderIdleRelease } from "../src/backend/agent/provider-runtime";
import type { AgentClient } from "../src/backend/agent-client";
import { AgentService } from "../src/backend/agent-service";
import { AgentStore } from "../src/backend/agent-store";
import { runCauseEffect } from "../src/backend/effect-boundary";
import type { HostMemory, HostMemoryLevel } from "../src/backend/host-memory";
import { MailboxStore } from "../src/backend/mailbox-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { canConfineProcesses } from "../src/backend/process-confinement";
import {
  type AppServerNotification,
  type AppServerRequest,
  getString,
  PROVIDER_STOPPED_WAITING,
} from "../src/backend/protocol";
import { requireProviderDriver } from "../src/backend/provider-drivers";
import { CustomAgentStore } from "../src/main/custom-agent-store";
import {
  idleAgentBrowser,
  installFakeAgent,
  readJsonl,
  startThread,
  stopClients,
  waitForProvider,
  xorCipher,
} from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/acp-permission-question-e2e");
const WAIT_MS = 15_000;

type Mode =
  | "pick first"
  | "pick cancel"
  | "dismiss"
  | "typed answer"
  | "typed choice"
  | "typed in a channel"
  | "provider cancel"
  | "permission"
  | "many choices"
  | "no question";

interface LogEntry {
  event: string;
  text?: string;
  outcome?: string;
}

interface Case {
  method: string;
  header: string | null;
  question: string | null;
  labels: string[];
  detail: string | null;
  aborted: boolean;
  abortReason: string | null;
  agentOutcome: string | undefined;
  sentToAgent: string[];
  refusal: string | null;
}

interface ModelChangeCase {
  approvals: { reason: string | null; inOwnChat: boolean }[];
  status: string | undefined;
  error: string | null | undefined;
  confirmed: string[];
  promptedOn: string | undefined;
}

interface Report {
  passed: boolean;
  cases: Partial<Record<Mode, Case>>;
  modelChanges: Record<string, ModelChangeCase>;
  failure?: string;
}

const root = await mkdtemp(join(tmpdir(), "openbot-acp-permission-question-e2e-"));
const report: Report = { passed: false, cases: {}, modelChanges: {} };
const clients: AgentClient[] = [];
const sentToAgent: string[] = [];
let agentThreadTakesMessages = true;
const snapshot: ConversationSnapshot = {
  agentId: "agent-1",
  threadId: "agent-thread",
  activeTurnId: null,
  revision: 0,
  messages: [],
};
const registry = new AttentionRegistry({
  conversation: {
    agentForThread: () => "agent-1",
    publicThreadId: () => "agent-thread",
    ensureSnapshot: () => snapshot,
    emitConversation: () => {
      snapshot.revision += 1;
    },
  },
  browser: {
    listTabs: () => [],
    toolCanUseTab: () => false,
    beginTakeover: () => Effect.succeed(false),
    endTakeover: () => {},
  },
  hostedSites: { prepareApproval: () => Effect.succeed(null), resolveApproval: () => Effect.void },
  routines: { markNeedsAttention: () => {}, markRunningForTurn: () => {}, runsTurn: () => false },
  emit: () => {},
  emitError: () => {},
  emitRuntimeSnapshot: () => {},
  lateAnswerTarget: () => (agentThreadTakesMessages ? {} : null),
  sendLateAnswer: (_agentId, _target, text) => {
    sentToAgent.push(text);
  },
});
const ANSWERED_IN_APP: ReadonlySet<Mode> = new Set(["typed answer", "typed choice", "typed in a channel"]);

function typedAnswer(mode: Mode): string[] {
  return mode === "typed choice" ? [" cancel "] : ["Make it shorter first"];
}

async function answerInApp(requestId: AppServerRequest["id"], answer: string[]): Promise<string | null> {
  try {
    await runCauseEffect(registry.respondToPrompt({ requestId, answers: { "question-0": answer } }));
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

function within<T>(promise: Promise<T>, what: string): Promise<T> {
  return new Promise<T>((done, fail) => {
    const timer = setTimeout(() => fail(new Error(`Timed out: ${what}.`)), WAIT_MS);
    promise.then(
      (value) => {
        clearTimeout(timer);
        done(value);
      },
      (error: unknown) => {
        clearTimeout(timer);
        fail(error);
      },
    );
  });
}

function nextCard(client: AgentClient): Promise<AppServerRequest> {
  return new Promise((asked) => {
    const listener = (request: AppServerRequest) => {
      if (!request.method.endsWith("/requestApproval") && request.method !== "item/tool/requestUserInput") return;
      client.off("request", listener);
      asked(request);
    };
    client.on("request", listener);
  });
}

function abortOf(signal: AbortSignal | undefined): Promise<string> {
  if (!signal) return Promise.reject(new Error("The card request has no signal."));
  if (signal.aborted) return Promise.resolve(String(signal.reason));
  return new Promise((aborted) =>
    signal.addEventListener("abort", () => aborted(String(signal.reason)), { once: true }),
  );
}

function turnEnd(client: AgentClient, thread: string): Promise<void> {
  return new Promise((finish) => {
    const listener = (notification: AppServerNotification) => {
      if (getString(notification.params, "threadId") !== thread || notification.method !== "turn/completed") return;
      client.off("notification", listener);
      finish();
    };
    client.on("notification", listener);
  });
}

function answerOf(mode: Mode): DynamicRecord {
  if (mode === "pick first") return { answers: { "question-0": { answers: ["Yes, auto-accept edits"] } } };
  if (mode === "pick cancel") return { answers: { "question-0": { answers: ["Cancel"] } } };
  if (mode === "many choices") return { answers: { "question-0": { answers: ["White"] } } };
  if (mode === "permission" || mode === "no question") return { decision: "decline" };
  return { answers: {} };
}

async function runCase(client: AgentClient, thread: string, flags: string, log: string, mode: Mode): Promise<Case> {
  const card = nextCard(client);
  const ended = turnEnd(client, thread);
  await runCauseEffect(
    client.request(
      "turn/start",
      { threadId: thread, input: [{ type: "text", text: mode, text_elements: [] }] },
      (value) => value,
    ),
  );
  const request = await within(card, `the ${mode} card`);
  const [question] = promptQuestions(request.params);
  let abortReason: string | null = null;
  let refusal: string | null = null;
  const sentBefore = sentToAgent.length;
  if (ANSWERED_IN_APP.has(mode)) {
    registry.surfacePrompt(client, request);
    agentThreadTakesMessages = mode !== "typed in a channel";
    refusal = await answerInApp(request.id, typedAnswer(mode));
    if (refusal) assert.equal(await answerInApp(request.id, ["Cancel"]), null, "A refused card must stay open.");
  } else if (mode === "provider cancel") {
    await writeFile(join(flags, mode), "");
    abortReason = await within(abortOf(request.signal), `the ${mode} card to close`);
  } else {
    client.respond(request.id, answerOf(mode));
  }
  await within(ended, `the ${mode} turn`);
  const entries = await readJsonl<LogEntry>(log);
  return {
    method: request.method,
    header: request.method === "item/tool/requestUserInput" ? (question?.header ?? null) : null,
    question: request.method === "item/tool/requestUserInput" ? (question?.question ?? null) : null,
    labels: question?.options?.map((option) => option.label) ?? [],
    detail: request.method === "item/tool/requestUserInput" ? (question?.detail ?? null) : null,
    aborted: request.signal?.aborted === true,
    abortReason,
    agentOutcome: entries.find((entry) => entry.event === "outcome" && entry.text === mode)?.outcome,
    sentToAgent: sentToAgent.slice(sentBefore),
    refusal,
  };
}

const SETTINGS_DEADLINE_MS = 4_000;

function fullModel(model: string): string {
  return model.includes(":") ? model : `openai-codex:${model}`;
}

function oneTurnHost() {
  const listeners = new Set<() => void>();
  let level: HostMemoryLevel = "ok";
  const memory: HostMemory = {
    level: () => level,
    recentShortage: () => false,
    turnLimit: () => 1,
    reserveTurn: () => () => {},
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    hostedPlan: false,
  };
  const changeTo = (next: HostMemoryLevel) => {
    level = next;
    for (const listener of listeners) listener();
  };
  return { memory, changeTo };
}

const IDLE_AFTER_MS = 2_000;

async function hermesModelChanges(
  approves: "ask" | "automatic",
  hostMemory: HostMemory | null = null,
  idleRelease: ProviderIdleRelease | null = null,
) {
  const folder = join(root, `hermes-${approves}-${hostMemory ? "small" : "large"}-${idleRelease ? "idle" : "kept"}`);
  const log = join(folder, "agent.jsonl");
  const executable = join(folder, "bin", "hermes");
  const provider = hostMemory ? "hermes" : "acp";
  const modelId = (model: string) => (provider === "acp" ? `hermes/${fullModel(model)}` : fullModel(model));
  if (provider === "hermes") process.env.OPENBOT_HERMES_PATH = executable;
  await installFakeAgent(executable, "hermes-model-confirm", { FAKE_LOG: log });
  const customAgents = new CustomAgentStore({ path: join(folder, "custom-agents.json"), cipher: xorCipher });
  await runCauseEffect(customAgents.load());
  await runCauseEffect(
    customAgents.save({ id: "hermes", name: "Hermes", command: executable, args: ["acp"], env: [], usagePrompt: null }),
  );
  const userData = join(folder, "data");
  await mkdir(userData);
  const store = new AgentStore(userData, join(folder, "home"), new OpenBotDatabase(userData));
  const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
  const agents = new AgentService({
    store,
    mailbox,
    browser: idleAgentBrowser,
    preferredProvider: provider,
    offProviders: AGENT_PROVIDERS.filter((other) => other !== provider),
    requestTimeoutMs: SETTINGS_DEADLINE_MS,
    hostMemory,
    ...(idleRelease ? { providerIdleRelease: idleRelease } : {}),
    credentials: {
      apiKey: () => null,
      customProviders: () => [],
      mcpServers: () => [],
      customAgents: () => customAgents.configs(),
    },
    cacheExpiryCompaction: () => false,
    approvalAutomation: {
      autoApproves: () => approves === "automatic",
      set: () => Effect.succeed({ defaultAutoApprove: approves === "automatic", autoApproveOverrides: {} }),
    },
  });
  const approvals: AgentApproval[] = [];
  const closed = new Set<AppServerRequest["id"]>();
  agents.on("event", (event) => {
    if (event.type === "approval") approvals.push(event.approval);
    if (event.type === "agent-input-resolved" && event.kind === "approval") closed.add(event.requestId);
  });
  await runCauseEffect(agents.initialize());

  const create = (name: string, model: string) =>
    runCauseEffect(
      agents.createAgent({
        name,
        description: "Runs on Hermes.",
        avatarSeed: "relay",
        avatarHue: null,
        initialMessage: "Hello",
        provider,
        model: modelId(model),
      }),
    );
  const settled = async (agentId: string, messages: number) => {
    await waitForProvider("the Hermes message to end", () => {
      const { deliveries } = agents.listQueue(agentId);
      return (
        deliveries.length >= messages &&
        !deliveries.some(({ status }) => ["queued", "starting", "running"].includes(status))
      );
    });
  };
  const cardOf = (agentId: string) =>
    waitForProvider("the model card", () => approvals.find((approval) => approval.agentId === agentId));
  const changeModel = async (agentId: string, model: string) => {
    await runCauseEffect(agents.updateAgent({ agentId, model: modelId(model) }));
    await runCauseEffect(agents.sendMessage({ agentId, text: "Continue" }));
  };
  const result = async (agentId: string, model: string): Promise<ModelChangeCase> => {
    const chat = store.get(agentId)?.threadId;
    const entries = await readJsonl<LogEntry & { sessionId?: string }>(log);
    const last = agents.listQueue(agentId).deliveries.at(-1);
    return {
      approvals: approvals
        .filter((approval) => approval.agentId === agentId)
        .map(({ reason, threadId }) => ({ reason, inOwnChat: threadId === chat })),
      status: last?.status,
      error: last?.error,
      confirmed: entries.flatMap((entry) =>
        entry.event === "confirm" && entry.text === fullModel(model) ? [entry.outcome ?? ""] : [],
      ),
      promptedOn: entries.findLast((entry) => entry.event === "prompt" && entry.text === fullModel(model))?.text,
    };
  };
  const answer = (approval: AgentApproval, decision: "accept" | "decline") =>
    runCauseEffect(agents.respondToApproval({ requestId: approval.requestId, decision }));
  return { agents, mailbox, store, create, settled, cardOf, changeModel, result, answer, approvals, closed, log };
}

const NOT_CONFIRMED = (model: string) =>
  sourceText("error.provider.acpModelNotConfirmed", { provider: "Hermes", model });

async function runHermesModelChanges(): Promise<void> {
  const smallHost = oneTurnHost();
  const [ask, automatic, small, idle] = await Promise.all([
    hermesModelChanges("ask"),
    hermesModelChanges("automatic"),
    hermesModelChanges("ask", smallHost.memory),
    hermesModelChanges("ask", null, { afterMs: IDLE_AFTER_MS, checkMs: 400 }),
  ]);
  try {
    const allowedInNewChat = async () => {
      const agent = await ask.create("Allows", "training");
      const card = await ask.cardOf(agent.id);
      await new Promise((settle) => setTimeout(settle, SETTINGS_DEADLINE_MS + 1_500));
      assert.equal(ask.closed.has(card.requestId), false, "The settings deadline must not close an open model card.");
      await ask.answer(card, "accept");
      await ask.settled(agent.id, 1);
      const run = await ask.result(agent.id, "training");
      report.modelChanges["asks first, new chat, allowed after the deadline"] = run;
      assert.deepEqual(run.approvals, [
        { reason: sourceText("status.agent.hermesModelTraining", { model: "training" }), inOwnChat: true },
      ]);
      assert.equal(run.status, "completed");
      assert.equal(run.promptedOn, "openai-codex:training");
    };
    const deniedInNewChat = async () => {
      const agent = await ask.create("Denies", "expensive");
      await ask.answer(await ask.cardOf(agent.id), "decline");
      await ask.settled(agent.id, 1);
      const run = await ask.result(agent.id, "expensive");
      report.modelChanges["asks first, new chat, denied"] = run;
      assert.deepEqual(run.approvals, [
        { reason: sourceText("status.agent.hermesModelCost", { model: "expensive" }), inOwnChat: true },
      ]);
      assert.equal(run.status, "failed");
      assert.equal(run.error, NOT_CONFIRMED("expensive"));
      assert.equal(run.promptedOn, undefined, "A denied model must get no message.");
    };
    const longChat = async () => {
      const agent = await ask.create("Long", "plain");
      await ask.settled(agent.id, 1);
      await ask.changeModel(agent.id, "long.chat");
      await ask.settled(agent.id, 2);
      const run = await ask.result(agent.id, "long.chat");
      report.modelChanges["asks first, long chat"] = run;
      assert.deepEqual(run.approvals, [], "The large-context check must show no card.");
      assert.equal(run.status, "completed");
      assert.equal(run.promptedOn, "openai-codex:long.chat");
    };
    const otherTarget = async () => {
      const agent = await ask.create("Other", "plain");
      await ask.settled(agent.id, 1);
      await ask.changeModel(agent.id, "other-target");
      await ask.answer(await ask.cardOf(agent.id), "decline");
      await ask.settled(agent.id, 2);
      const run = await ask.result(agent.id, "other-target");
      report.modelChanges["asks first, a model that OpenBot did not ask for"] = run;
      assert.deepEqual(run.approvals, [
        { reason: sourceText("status.agent.hermesModelConfirm", { model: "something-else" }), inOwnChat: true },
      ]);
      assert.equal(run.error, NOT_CONFIRMED("other-target"));
    };
    const otherProviderName = async () => {
      const agent = await ask.create("Zen", "plain");
      await ask.settled(agent.id, 1);
      await ask.changeModel(agent.id, "opencode-zen:zen-long");
      await ask.settled(agent.id, 2);
      const run = await ask.result(agent.id, "opencode-zen:zen-long");
      report.modelChanges["asks first, long chat, Hermes names the provider in another way"] = run;
      assert.deepEqual(run.approvals, []);
      assert.equal(run.status, "completed");
    };
    const stoppedRoutine = async () => {
      const agent = await ask.create("Routine", "plain");
      await ask.settled(agent.id, 1);
      await runCauseEffect(ask.agents.updateAgent({ agentId: agent.id, model: `hermes/${fullModel("training")}` }));
      const routine = ask.agents.createRoutine({
        agentId: agent.id,
        name: "Daily check",
        instruction: "Check the build.",
        active: false,
        timezone: "UTC",
        schedule: { kind: "daily", time: "09:00" },
      });
      const started = await runCauseEffect(ask.agents.testRoutine({ agentId: agent.id, routineId: routine.id }));
      const card = await ask.cardOf(agent.id);
      await within(
        runCauseEffect(ask.agents.readAgentSessionSettings(agent.id)),
        "the settings while the card is open",
      );
      assert.equal(ask.closed.has(card.requestId), false, "A read of the settings must not close the model card.");
      await within(
        runCauseEffect(ask.agents.stopRoutineRun({ agentId: agent.id, routineId: routine.id, runId: started.id })),
        "Stop to end while the model card is open",
      );
      assert.ok(ask.closed.has(card.requestId), "Stop must close the model card.");
      const run = await ask.result(agent.id, "training");
      report.modelChanges["asks first, routine run stopped while the card is open"] = run;
      assert.deepEqual(
        run.approvals,
        [{ reason: sourceText("status.agent.hermesModelTraining", { model: "training" }), inOwnChat: true }],
        "A routine run must ask one time, in the main chat of its agent.",
      );
    };
    const settingsAfterDeny = async () => {
      const agent = await ask.create("Settings", "training");
      const other = await ask.create("Neighbor", "plain");
      await ask.answer(await ask.cardOf(agent.id), "decline");
      await Promise.all([ask.settled(agent.id, 1), ask.settled(other.id, 1)]);
      const reading = runCauseEffect(ask.agents.readAgentSessionSettings(agent.id)).catch((error: unknown) => error);
      const changes = Promise.all([
        runCauseEffect(ask.agents.updateAgent({ agentId: other.id, model: "hermes/openai-codex:long.chat" })),
        ask.create("Newcomer", "plain"),
      ]);
      await within(changes, "model changes of other agents while the settings are read");
      await within(reading, "the settings read after a denied model");
      const run = await ask.result(agent.id, "training");
      report.modelChanges["asks first, settings read after a denied model"] = run;
      assert.equal(run.approvals.length, 1, "A settings read must not ask the user.");
      await within(ask.changeModel(agent.id, "plain"), "the change to a different model");
      await ask.settled(agent.id, 2);
      assert.equal((await ask.result(agent.id, "plain")).status, "completed");
    };
    const stoppedThread = async (action: "stop" | "close") => {
      const agent = await ask.create(`Thread ${action}`, "plain");
      await ask.settled(agent.id, 1);
      await runCauseEffect(ask.agents.updateAgent({ agentId: agent.id, model: `hermes/${fullModel("training")}` }));
      const task = await runCauseEffect(ask.agents.startTask({ agentId: agent.id, text: "Check the build." }));
      const card = await ask.cardOf(agent.id);
      const input = { agentId: agent.id, taskId: task.id };
      await within(
        runCauseEffect(action === "stop" ? ask.agents.stopTask(input) : ask.agents.closeTask(input)),
        `${action} of a thread with an open model card`,
      );
      assert.ok(ask.closed.has(card.requestId), `A thread ${action} must close its model card.`);
      const state = ask.agents.listTasks(agent.id).tasks.find(({ id }) => id === task.id)?.state;
      assert.equal(state, action === "stop" ? "idle" : "closed");
      const run = await ask.result(agent.id, "training");
      report.modelChanges[`asks first, thread ${action} while the card is open`] = run;
      assert.equal(run.approvals.length, 1, "A stopped thread must not ask again.");
    };
    const stoppedTeammateAnswer = async () => {
      const agent = await ask.create("Asker", "plain");
      const teammate = await ask.create("Teammate", "plain");
      const task = await runCauseEffect(ask.agents.startTask({ agentId: agent.id, text: "Ask your teammate." }));
      await Promise.all([ask.settled(agent.id, 1), ask.settled(teammate.id, 1)]);
      const stateOf = () => ask.agents.listTasks(agent.id).tasks.find(({ id }) => id === task.id)?.state;
      await waitForProvider("the first thread turn to end", () => stateOf() === "idle");
      await runCauseEffect(ask.agents.updateAgent({ agentId: agent.id, model: `hermes/${fullModel("training")}` }));
      const answer = await runCauseEffect(
        ask.mailbox.enqueue({
          sender: { kind: "agent", agentId: teammate.id },
          recipientAgentIds: [agent.id],
          taskId: task.id,
          text: "The build is green.",
        }),
      );
      const input = { agentId: agent.id, taskId: task.id };
      ask.agents.reopenTask(input);
      const card = await ask.cardOf(agent.id);
      await within(runCauseEffect(ask.agents.stopTask(input)), "a thread stop during a teammate answer");
      assert.ok(ask.closed.has(card.requestId));
      const [delivery] = answer.deliveries;
      assert.ok(delivery);
      assert.equal(ask.mailbox.getDelivery(delivery.id)?.delivery.status, "cancelled");
      assert.equal(stateOf(), "idle");
      report.modelChanges["asks first, thread stopped while a teammate answer waits on the card"] = await ask.result(
        agent.id,
        "training",
      );
    };
    const stoppedChannelTask = async () => {
      const agent = await ask.create("Channel", "plain");
      await ask.settled(agent.id, 1);
      await runCauseEffect(ask.agents.updateAgent({ agentId: agent.id, model: `hermes/${fullModel("training")}` }));
      const channelId = randomUUID();
      const command = (input: ChannelCommand) =>
        runCauseEffect(ask.agents.channels.command(input, { id: "owner", name: "Owner" }));
      await command({
        type: "save",
        operationId: randomUUID(),
        channelId,
        draft: {
          name: "builds",
          title: "",
          instructions: "",
          members: [{ agentId: agent.id }],
          leadAgentId: agent.id,
        },
      });
      await command({
        type: "send",
        operationId: randomUUID(),
        channelId,
        text: "Check the build.",
        recipientAgentId: agent.id,
        replyToMessageId: null,
        attachmentDraftIds: [],
      });
      const card = await ask.cardOf(agent.id);
      const [channelTask] = ask.agents.channels.store.tasks(channelId);
      assert.ok(channelTask, "The channel must have a task.");
      await within(
        command({
          type: "stop",
          operationId: randomUUID(),
          channelId,
          taskId: channelTask.id,
          recipientAgentId: null,
        }),
        "a channel stop with an open model card",
      );
      await waitForProvider("the model card of the channel to close", () => ask.closed.has(card.requestId));
      const run = await ask.result(agent.id, "training");
      report.modelChanges["asks first, channel task stopped while the card is open"] = run;
      assert.equal(ask.agents.channels.store.assignments(channelId).at(-1)?.state, "interrupted");
      assert.equal(run.approvals.length, 1);
    };
    const oneSlot = async () => {
      const waits = await small.create("Waits", "training");
      const card = await small.cardOf(waits.id);
      const works = await small.create("Works", "plain");
      await small.settled(works.id, 1);
      assert.equal(small.closed.has(card.requestId), false);
      report.modelChanges["one turn at a time, another agent works while the card is open"] = await small.result(
        works.id,
        "plain",
      );
      await small.answer(card, "accept");
      await small.settled(waits.id, 1);
      assert.equal((await small.result(waits.id, "training")).status, "completed");

      const used = (await readJsonl<LogEntry & { sessionId?: string }>(small.log))
        .filter(({ event }) => event === "prompt")
        .map(({ sessionId }) => sessionId);
      smallHost.changeTo("critical");
      await waitForProvider("the idle sessions to close", async () => {
        const closed = (await readJsonl<LogEntry & { sessionId?: string }>(small.log)).filter(
          ({ event }) => event === "closed",
        );
        return used.every((id) => closed.some(({ sessionId }) => sessionId === id));
      });
      smallHost.changeTo("ok");
      await small.changeModel(works.id, "training");
      const reopened = await small.cardOf(works.id);
      const other = await small.create("Other", "plain");
      await small.settled(other.id, 1);
      assert.equal(small.closed.has(reopened.requestId), false);
      await small.answer(reopened, "accept");
      await small.settled(works.id, 2);
      const run = await small.result(works.id, "training");
      report.modelChanges["one turn at a time, a session that OpenBot opens again"] = run;
      assert.equal(run.status, "completed");
    };
    const idleProcess = async () => {
      const agent = await idle.create("Idle", "plain");
      await idle.settled(agent.id, 1);
      if (canConfineProcesses())
        await runCauseEffect(idle.agents.updateAgent({ agentId: agent.id, access: "workspace" }));
      await idle.changeModel(agent.id, "training");
      const card = await idle.cardOf(agent.id);
      await new Promise((settle) => setTimeout(settle, IDLE_AFTER_MS * 3));
      assert.equal(
        idle.closed.has(card.requestId),
        false,
        "The idle stop of Hermes must not close an open model card.",
      );
      await within(runCauseEffect(idle.agents.readAgentSessionSettings(agent.id)), "the settings of the idle process");
      assert.equal(idle.closed.has(card.requestId), false);
      await idle.answer(card, "accept");
      await idle.settled(agent.id, 2);
      const run = await idle.result(agent.id, "training");
      report.modelChanges[`asks first, idle limit, ${canConfineProcesses() ? "own" : "shared"} process`] = run;
      assert.equal(run.status, "completed");
      assert.equal(run.approvals.length, 1);
    };
    const automaticInNewChat = async (model: string) => {
      const agent = await automatic.create(`Automatic ${model}`, model);
      await automatic.settled(agent.id, 1);
      const run = await automatic.result(agent.id, model);
      report.modelChanges[`approves automatically, new chat, ${model}`] = run;
      assert.deepEqual(run.approvals, []);
      assert.equal(run.status, "completed");
      assert.equal(run.promptedOn, `openai-codex:${model}`);
    };
    await Promise.all([
      allowedInNewChat(),
      deniedInNewChat(),
      longChat(),
      otherTarget(),
      otherProviderName(),
      stoppedRoutine(),
      oneSlot(),
      idleProcess(),
      settingsAfterDeny(),
      stoppedThread("stop"),
      stoppedThread("close"),
      stoppedTeammateAnswer(),
      stoppedChannelTask(),
      automaticInNewChat("training"),
      automaticInNewChat("expensive"),
    ]);
    const stopped = await ask.create("Stopped", "training");
    const card = await ask.cardOf(stopped.id);
    const asked = (await readJsonl<{ event: string; pid?: number }>(ask.log)).findLast(
      ({ event }) => event === "asked",
    );
    assert.ok(asked?.pid, "The fake Hermes must log the process that asked.");
    process.kill(asked.pid, "SIGKILL");
    const again = await waitForProvider("a new card after Hermes stopped", () =>
      ask.approvals.find(({ agentId, requestId }) => agentId === stopped.id && requestId !== card.requestId),
    );
    assert.ok(ask.closed.has(card.requestId), "The card must close when Hermes stops.");
    await ask.answer(again, "accept");
    await ask.settled(stopped.id, 1);
    const restarted = await ask.result(stopped.id, "training");
    report.modelChanges["asks first, Hermes stops while the card is open"] = restarted;
    assert.equal(restarted.status, "completed", "The message must stay in the queue when Hermes stops.");
  } finally {
    await Promise.all(
      [ask, automatic, small, idle].map(({ agents }) => runCauseEffect(agents.stop()).catch(() => undefined)),
    );
    for (const { store } of [ask, automatic, small, idle]) store.database.close();
  }
}

try {
  await runHermesModelChanges();
  const executable = join(root, "bin", "cmd");
  const workspace = join(root, "workspace");
  const flags = join(root, "flags");
  const log = join(root, "agent.jsonl");
  await mkdir(workspace);
  await mkdir(flags);
  await installFakeAgent(executable, "permission-question");

  const store = new CustomAgentStore({ path: join(root, "custom-agents.json"), cipher: xorCipher });
  await runCauseEffect(store.load());
  await runCauseEffect(
    store.save({
      id: "fakecmd",
      name: "Fake Command Code",
      command: executable,
      args: ["acp"],
      env: [
        { name: "FAKE_LOG", value: log },
        { name: "FAKE_FLAGS", value: flags },
      ],
      usagePrompt: null,
    }),
  );
  const driver = requireProviderDriver("acp");
  const cli = await runCauseEffect(driver.resolveCli());
  const client = driver.createClient(
    cli,
    20_000,
    { apiKey: () => null, customProviders: () => [], mcpServers: () => [], customAgents: () => store.configs() },
    undefined,
  );
  clients.push(client);
  client.start();
  const thread = await startThread(client, { model: "fakecmd/fake", cwd: workspace });

  const first = await runCase(client, thread, flags, log, "pick first");
  assert.equal(first.method, "item/tool/requestUserInput", "A question must not use the approval card.");
  assert.equal(first.header, "Exit Plan");
  assert.equal(first.question, "Exit plan mode and begin implementation?");
  assert.deepEqual(first.labels, ["Yes, auto-accept edits", "Cancel"]);
  assert.equal(first.agentOutcome, "option_0");
  report.cases["pick first"] = first;

  const cancelPicked = await runCase(client, thread, flags, log, "pick cancel");
  assert.equal(cancelPicked.method, "item/tool/requestUserInput");
  assert.equal(cancelPicked.agentOutcome, "option_1", "The agent must get the choice that the user selected.");
  report.cases["pick cancel"] = cancelPicked;

  const dismissed = await runCase(client, thread, flags, log, "dismiss");
  assert.equal(dismissed.agentOutcome, "cancelled", "A dismissed question must not select an option.");
  report.cases.dismiss = dismissed;

  const typed = await runCase(client, thread, flags, log, "typed answer");
  assert.equal(typed.agentOutcome, "cancelled", "A typed answer that is no option must not select an option.");
  assert.equal(typed.refusal, null);
  assert.equal(typed.sentToAgent.length, 1, "A typed answer that is no option must reach the agent as a message.");
  assert.ok(typed.sentToAgent[0]?.includes("Make it shorter first"));
  assert.ok(typed.sentToAgent[0]?.includes("Exit plan mode and begin implementation?"));
  report.cases["typed answer"] = typed;

  const typedChoice = await runCase(client, thread, flags, log, "typed choice");
  assert.equal(typedChoice.agentOutcome, "option_1", "A typed answer that names a choice must select it.");
  assert.deepEqual(typedChoice.sentToAgent, [], "A typed choice must not also send a message.");
  report.cases["typed choice"] = typedChoice;

  const channel = await runCase(client, thread, flags, log, "typed in a channel");
  assert.equal(
    channel.refusal,
    sourceText("error.backend.promptChoiceOnly"),
    "Text with no way to the agent is refused.",
  );
  assert.deepEqual(channel.sentToAgent, []);
  assert.equal(channel.agentOutcome, "option_1", "The choice after the refusal must reach the agent.");
  report.cases["typed in a channel"] = channel;

  const many = await runCase(client, thread, flags, log, "many choices");
  assert.equal(many.method, "item/tool/requestUserInput");
  assert.deepEqual(many.labels, ["Red", "Green", "Blue", "Green (2)", "Green (2) (2)"]);
  assert.ok(many.detail?.includes("White"), "A choice past the card limit must be named in the detail.");
  assert.equal(many.agentOutcome, "option_5", "A typed choice past the card limit must select it.");
  report.cases["many choices"] = many;

  const noQuestion = await runCase(client, thread, flags, log, "no question");
  assert.equal(
    noQuestion.method,
    "item/permissions/requestApproval",
    "A request with no question keeps the approval card.",
  );
  assert.equal(noQuestion.agentOutcome, "cancelled");
  report.cases["no question"] = noQuestion;

  const providerCancel = await runCase(client, thread, flags, log, "provider cancel");
  assert.equal(providerCancel.abortReason, PROVIDER_STOPPED_WAITING, "A cancelled request must close its card.");
  assert.equal(providerCancel.agentOutcome, "cancelled");
  report.cases["provider cancel"] = providerCancel;

  const permission = await runCase(client, thread, flags, log, "permission");
  assert.equal(permission.method, "item/permissions/requestApproval", "A tool permission keeps the approval card.");
  assert.equal(permission.agentOutcome, "reject_once");
  report.cases.permission = permission;

  report.passed = true;
} catch (error) {
  report.failure = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  await stopClients(clients);
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
process.exit(report.passed ? 0 : 1);
