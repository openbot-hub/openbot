import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ConversationSnapshot } from "@openbot/contracts/ipc";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { AttentionRegistry } from "../src/backend/agent/attention-registry";
import { promptQuestions } from "../src/backend/agent/prompts";
import type { AgentClient } from "../src/backend/agent-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import {
  type AppServerNotification,
  type AppServerRequest,
  getString,
  PROVIDER_STOPPED_WAITING,
} from "../src/backend/protocol";
import { requireProviderDriver } from "../src/backend/provider-drivers";
import { CustomAgentStore } from "../src/main/custom-agent-store";
import { installFakeAgent, readJsonl, startThread, stopClients, xorCipher } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/acp-permission-question-e2e");
const WAIT_MS = 15_000;

type Mode =
  | "pick first"
  | "pick cancel"
  | "dismiss"
  | "typed answer"
  | "typed choice"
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
}

interface Report {
  passed: boolean;
  cases: Partial<Record<Mode, Case>>;
  failure?: string;
}

const root = await mkdtemp(join(tmpdir(), "openbot-acp-permission-question-e2e-"));
const report: Report = { passed: false, cases: {} };
const clients: AgentClient[] = [];
const sentToAgent: string[] = [];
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
  lateAnswerTarget: () => ({}),
  sendLateAnswer: (_agentId, _target, text) => {
    sentToAgent.push(text);
  },
});
const ANSWERED_IN_APP: ReadonlySet<Mode> = new Set(["typed answer", "typed choice"]);

function typedAnswer(mode: Mode): string[] {
  return mode === "typed answer" ? ["Make it shorter first"] : [" cancel "];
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
  const sentBefore = sentToAgent.length;
  if (ANSWERED_IN_APP.has(mode)) {
    registry.surfacePrompt(client, request);
    await runCauseEffect(
      registry.respondToPrompt({ requestId: request.id, answers: { "question-0": typedAnswer(mode) } }),
    );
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
  };
}

try {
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
  assert.equal(typed.sentToAgent.length, 1, "A typed answer that is no option must reach the agent as a message.");
  assert.ok(typed.sentToAgent[0]?.includes("Make it shorter first"));
  assert.ok(typed.sentToAgent[0]?.includes("Exit plan mode and begin implementation?"));
  report.cases["typed answer"] = typed;

  const typedChoice = await runCase(client, thread, flags, log, "typed choice");
  assert.equal(typedChoice.agentOutcome, "option_1", "A typed answer that names a choice must select it.");
  assert.deepEqual(typedChoice.sentToAgent, [], "A typed choice must not also send a message.");
  report.cases["typed choice"] = typedChoice;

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
if (!report.passed) process.exitCode = 1;
