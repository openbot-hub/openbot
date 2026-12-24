import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, defaultProviderModel } from "@openbot/contracts/ipc";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import type { ClaudeCliInfo } from "../src/backend/cli";
import type { MessagingActivity } from "../src/backend/messaging/messaging-threads";
import type { AppServerNotification, AppServerRequest, RequestId, ResponseDecoder } from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import type { ReadProviderHistory } from "../src/backend/provider-history";
import { idleAgentBrowser as browser } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/messaging-stop-background-source-e2e");
const REPORT = join(OUT, "report.json");
const root = await mkdtemp(join(tmpdir(), "openbot-messaging-stop-source-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const claudeConfig = join(home, ".claude");
const projectsDir = join(claudeConfig, "projects", "stand-in");
const signals = join(root, "signals");
const claudeExecutable = join(root, "claude");
const CLAUDE_MODEL = defaultProviderModel("claude");
const BUILD = "start-build";
const HELD = "start-held";
const LATE_ANSWER = "Late answer to the stopped request.";
const BUILD_RESULT = "The build passed.";
const HELD_RESULT = "The stopped work ended.";
const CHECKS = "start-checks";
const CHECKS_RESULT = "The checks passed.";
const HOLD_ONLY = "hold-only";
const CHAINED_RESULT = "Work of the late answer ended.";

process.env.HOME = home;
process.env.OPENBOT_CLAUDE_PATH = claudeExecutable;
process.env.CLAUDE_CONFIG_DIR = claudeConfig;
mkdirSync(projectsDir, { recursive: true });
mkdirSync(signals, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { ClaudeAgentClient } = await import("../src/backend/claude-client");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const STAND_IN_CLAUDE = `#!${process.execPath}
const fs = require("node:fs");
const { join } = require("node:path");
const { randomUUID } = require("node:crypto");
const args = process.argv.slice(2);
if (args.includes("--version")) {
  process.stdout.write("2.1.353 (Claude Code)\\n");
  process.exit(0);
}
const option = (name) => {
  const index = args.findIndex((arg) => arg === name || arg.startsWith(name + "="));
  if (index < 0) return null;
  return args[index] === name ? (args[index + 1] ?? null) : args[index].slice(name.length + 1);
};
const sessionId = option("--resume") ?? option("--session-id") ?? randomUUID();
const transcript = join(${JSON.stringify(projectsDir)}, sessionId + ".jsonl");
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const save = (entry) => fs.appendFileSync(transcript, JSON.stringify({ ...entry, parentUuid: null, sessionId,
  timestamp: new Date().toISOString(), isSidechain: false }) + "\\n");
const frame = (message) => ({ ...message, parent_tool_use_id: null, session_id: sessionId, uuid: message.uuid ?? randomUUID() });
const result = (text, extra) => write(frame({ type: "result", subtype: "success", is_error: false, result: text,
  duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 },
  permission_denials: [], terminal_reason: "completed", ...extra }));
const say = (text, owner) => {
  const uuid = randomUUID();
  const message = { id: "msg_" + uuid, type: "message", role: "assistant", model: ${JSON.stringify(CLAUDE_MODEL)},
    content: [{ type: "text", text }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } };
  save({ type: "assistant", uuid, message });
  write(frame({ type: "assistant", uuid, message, ...owner }));
};
const ownerOf = (message) => ({ user_message_uuid: message.uuid, user_message_uuids: [message.uuid] });
const running = new Map();
const showTasks = () => write(frame({ type: "system", subtype: "background_tasks_changed", tasks: [...running.values()] }));
const startTask = (name) => {
  const task = { task_id: name, run_id: "run-" + name, task_type: "local_bash", description: name };
  running.set(name, task);
  write(frame({ type: "system", subtype: "task_started", ...task }));
  showTasks();
};
let held = null;
let afterStop = null;
const signalled = new Set();
const onSignal = {
  late: () => { say(${JSON.stringify(LATE_ANSWER)}); startTask("chained"); result(${JSON.stringify(LATE_ANSWER)}); },
  chained: () => endTask("chained", ${JSON.stringify(CHAINED_RESULT)}),
  build: () => endTask("build", ${JSON.stringify(BUILD_RESULT)}),
  held: () => endTask("held", ${JSON.stringify(HELD_RESULT)}),
  checks: () => endTask("checks", ${JSON.stringify(CHECKS_RESULT)}),
};
const endTask = (name, text) => {
  running.delete(name);
  write(frame({ type: "system", subtype: "task_notification", task_id: name, status: "completed", summary: name, output_file: "" }));
  showTasks();
  if (held) {
    afterStop = text;
    fs.writeFileSync(join(${JSON.stringify(signals)}, name + ".ended-in-turn"), "");
    return;
  }
  say(text);
  result(text);
};
setInterval(() => {
  for (const name of Object.keys(onSignal))
    if (!signalled.has(name) && fs.existsSync(join(${JSON.stringify(signals)}, name)) && (name === "late" || running.has(name))) {
      signalled.add(name);
      onSignal[name]();
    }
}, 25).unref();
const turn = (message) => {
  const content = message.message.content;
  const text = typeof content === "string" ? content : content.map((part) => part.text ?? "").join("\\n");
  save({ type: "user", uuid: message.uuid, message: message.message });
  write(frame({ type: "stream_event", ...ownerOf(message),
    event: { type: "message_start", message: { id: "msg_" + message.uuid, type: "message", role: "assistant", content: [] } } }));
  const request = text.slice(text.lastIndexOf("REQUEST:"));
  if (request.includes(${JSON.stringify(HELD)}) || request.includes(${JSON.stringify(HOLD_ONLY)})) {
    if (request.includes(${JSON.stringify(HELD)})) startTask("held");
    held = message;
    return;
  }
  if (request.includes(${JSON.stringify(BUILD)})) startTask("build");
  if (request.includes(${JSON.stringify(CHECKS)})) startTask("checks");
  say("Done.", ownerOf(message));
  result("Done.", ownerOf(message));
};
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  const lines = buffer.split("\\n");
  buffer = lines.pop();
  for (const line of lines.filter((entry) => entry.trim())) {
    const message = JSON.parse(line);
    if (message.type === "user") turn(message);
    if (message.type !== "control_request") continue;
    write({ type: "control_response", response: { subtype: "success", request_id: message.request_id, response: {} } });
    if (message.request.subtype !== "interrupt" || !held) continue;
    result("", { ...ownerOf(held), subtype: "error_during_execution", is_error: true, terminal_reason: "aborted_streaming",
      errors: ["Request interrupted by user"] });
    held = null;
    if (afterStop) {
      say(afterStop);
      result(afterStop);
      afterStop = null;
    }
  }
});
process.stdin.on("end", () => process.exit(0));
`;

interface ClientEvents {
  notification: [notification: AppServerNotification];
  request: [request: AppServerRequest];
  exit: [error: Error];
  diagnostic: [message: string, origin?: DiagnosticOrigin];
}

class ClaudeStandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider = "claude";
  readonly contextCompaction = "native";
  readonly #real: InstanceType<typeof ClaudeAgentClient>;
  readonly readHistory: ReadProviderHistory;

  constructor(cli: ClaudeCliInfo) {
    super();
    this.#real = new ClaudeAgentClient(cli);
    this.readHistory = this.#real.readHistory;
    this.#real.on("notification", (notification) => this.emit("notification", notification));
    this.#real.on("request", (request) => this.emit("request", request));
    this.#real.on("diagnostic", (message) => this.emit("diagnostic", message));
    this.#real.on("exit", (error) => this.emit("exit", error));
  }

  get running(): boolean {
    return this.#real.running;
  }

  start(): void {
    this.#real.start();
  }

  stop() {
    return this.#real.stop();
  }

  canReleaseProcess = () => this.#real.canReleaseProcess();

  holdsBackgroundWork(externalThreadId: string) {
    return this.#real.holdsBackgroundWork(externalThreadId);
  }

  wakesAfterBackgroundWork(externalThreadId: string) {
    return this.#real.wakesAfterBackgroundWork(externalThreadId);
  }

  waitsOnBackgroundSubagent(externalThreadId: string) {
    return this.#real.waitsOnBackgroundSubagent(externalThreadId);
  }

  releaseThread(externalThreadId: string) {
    return this.#real.releaseThread(externalThreadId);
  }

  releaseIdleThreads() {
    return this.#real.releaseIdleThreads();
  }

  request<T>(method: string, params: unknown, decoder: ResponseDecoder<T>, timeoutMs?: number) {
    if (!this.#real.running) return this.#real.request(method, params, decoder, timeoutMs);
    switch (method) {
      case "account/read":
        return providerSync(() => decoder({ account: { type: "claude", email: "claude@example.com" } }));
      case "account/rateLimits/read":
        return providerSync(() => decoder({ rateLimits: null, rateLimitsByLimitId: null }));
      case "model/list":
        return providerSync(() => decoder({ data: [{ model: CLAUDE_MODEL, displayName: "Claude" }] }));
      default:
        return this.#real.request(method, params, decoder, timeoutMs);
    }
  }

  notify(): void {
    this.#real.notify();
  }

  respond(id: RequestId, result: unknown): void {
    this.#real.respond(id, result);
  }

  respondError(id: RequestId, error: Parameters<AgentClient["respondError"]>[1]): void {
    this.#real.respondError(id, error);
  }
}

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 30_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

interface Step {
  name: string;
  passed: true;
  detail: unknown;
}

const report: { steps: Step[]; passed: boolean; unverified: string[] } = {
  steps: [],
  passed: false,
  unverified: [
    "The real Slack Web API: the check reads the activity that the Slack poster gets, not a Slack post.",
    "The real Claude Code: a stand-in process sends the frames of its background tasks and of its late output.",
  ],
};

await writeFile(claudeExecutable, STAND_IN_CLAUDE, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "claude",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "claude"),
  finishCheck: false,
  clientFactory: (_provider, cli) => new ClaudeStandIn(cli),
});
const activities: MessagingActivity[] = [];
agents.messaging.onActivity((activity) => activities.push(activity));
const signal = (name: "late" | "build" | "held" | "checks" | "chained") => writeFileSync(join(signals, name), "1");
const messageOf = (activity: MessagingActivity) => activity.origin?.platformMessageId ?? null;

async function answer(text: string): Promise<{ started: string | null; finished: string | null }> {
  const finished = await waitFor(`the turn that answers "${text}"`, () =>
    activities.find((activity) => activity.type === "finished" && activity.answer === text),
  );
  const started = activities.find(
    (activity) => activity.type === "started" && finished.type === "finished" && activity.turnId === finished.turnId,
  );
  assert.ok(started, "The turn has a start.");
  return { started: messageOf(started), finished: messageOf(finished) };
}

function passed(name: string, detail: unknown): void {
  report.steps.push({ name, passed: true, detail });
}

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Slack Helper",
      description: "Answers in Slack.",
      avatarSeed: "slack",
      avatarHue: null,
      initialMessage: "REQUEST: hello",
      provider: "claude",
      model: CLAUDE_MODEL,
    }),
  );
  const slack = agents.messaging.store.ensureConnection("slack", "T-stop-source-e2e", "Workspace");
  const request = async (messageId: string, authorId: string, text: string) => {
    const received = await runCauseEffect(
      agents.messaging.receive({
        connectionId: slack.connectionId,
        agentId: agent.id,
        platformChannelId: "C-private",
        threadKey: "1700000000.000100",
        isDirect: false,
        title: "#private · thread",
        text: `REQUEST: ${text}`,
        sourcePaths: [],
        origin: { authorId, authorName: authorId, platformMessageId: messageId },
        idempotencyKey: `slack:${messageId}`,
      }),
    );
    if (received.status !== "queued") throw new Error("The request was not queued.");
    return received;
  };
  const statusOf = (deliveryId: string) => mailbox.getDelivery(deliveryId)?.delivery.status;

  const build = await request("build-message", "U-owner", BUILD);
  await waitFor("the build request to end", () => statusOf(build.deliveryId) === "completed");
  const held = await request("held-message", "U-other", HELD);
  await waitFor("the held request to run", () => statusOf(held.deliveryId) === "running");
  await waitFor("the held turn to start", () =>
    activities.some((activity) => activity.type === "started" && messageOf(activity) === "held-message"),
  );
  assert.ok(await runCauseEffect(agents.messaging.stop(held.link.linkId, "U-other")), "The stop found no request.");
  await waitFor("the held request to stop", () => statusOf(held.deliveryId) === "interrupted");
  await waitFor("the stopped activity", () =>
    activities.some((activity) => activity.type === "finished" && activity.status === "interrupted"),
  );

  signal("late");
  const late = await answer(LATE_ANSWER);
  assert.deepEqual(late, { started: null, finished: null }, "A late answer went to the stopped request.");
  passed("a late answer to the stopped request posts nothing", late);

  signal("chained");
  const chained = await answer(CHAINED_RESULT);
  assert.deepEqual(
    chained,
    { started: null, finished: null },
    "Work that the late answer of the stopped request started went to an older request.",
  );
  passed("work that the late answer started posts nothing", chained);

  signal("build");
  const buildResult = await answer(BUILD_RESULT);
  assert.deepEqual(
    buildResult,
    { started: "build-message", finished: "build-message" },
    "The background result of a request that nobody stopped did not reach its thread.",
  );
  passed("the background result of an older request reaches its thread after the stop", buildResult);

  const next = await request("next-message", "U-owner", "next");
  await waitFor("the next request to end", () => statusOf(next.deliveryId) === "completed");
  signal("held");
  const heldResult = await answer(HELD_RESULT);
  assert.deepEqual(
    heldResult,
    { started: null, finished: null },
    "The background result of the stopped request went to a newer request.",
  );
  passed("the background result of the stopped request posts nothing, also after a newer request", heldResult);

  const checks = await request("checks-message", "U-owner", CHECKS);
  await waitFor("the checks request to end", () => statusOf(checks.deliveryId) === "completed");
  const hold = await request("hold-message", "U-other", HOLD_ONLY);
  await waitFor("the second held turn to start", () =>
    activities.some((activity) => activity.type === "started" && messageOf(activity) === "hold-message"),
  );
  signal("checks");
  await waitFor("the checks to end during the held turn", () => existsSync(join(signals, "checks.ended-in-turn")));
  assert.ok(await runCauseEffect(agents.messaging.stop(hold.link.linkId, "U-other")), "The stop found no request.");
  const checksResult = await answer(CHECKS_RESULT);
  assert.deepEqual(
    checksResult,
    { started: "checks-message", finished: "checks-message" },
    "The background result that came during the stopped request did not reach its thread.",
  );
  passed("a result of an older request that came during the stopped request reaches its thread", checksResult);
  report.passed = true;
} finally {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(REPORT, `${JSON.stringify(report, null, 2)}\n`);
  await runCauseEffect(agents.stop()).catch(() => undefined);
  database.close();
  await rm(root, { recursive: true, force: true });
}
process.stdout.write(`Messaging stop background source check passed. Report: ${REPORT}\n`);
process.exit(0);
