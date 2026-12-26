import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type ConversationSubagent, defaultProviderModel } from "@openbot/contracts/ipc";
import { teeLogLines } from "@openbot/logging";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import type { ClaudeCliInfo } from "../src/backend/cli";
import type { HostMemory } from "../src/backend/host-memory";
import type { AppServerNotification, AppServerRequest, RequestId, ResponseDecoder } from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import type { ReadProviderHistory } from "../src/backend/provider-history";
import { completeLines } from "./complete-lines";
import { idleAgentBrowser as browser } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/claude-background-stop-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-claude-background-stop-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const claudeConfig = join(home, ".claude");
const projectDir = join(claudeConfig, "projects", "stand-in");
const processLog = join(root, "claude-processes.jsonl");
const claudeExecutable = join(root, "claude");
const CLAUDE_MODEL = defaultProviderModel("claude");

process.env.HOME = home;
process.env.OPENBOT_CLAUDE_PATH = claudeExecutable;
process.env.CLAUDE_CONFIG_DIR = claudeConfig;
mkdirSync(projectDir, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { AgentThreadStore } = await import("../src/backend/agent-threads/agent-thread-store");
const { ClaudeAgentClient } = await import("../src/backend/claude-client");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const STAND_IN_CLAUDE = `#!${process.execPath}
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const args = process.argv.slice(2);
if (args.includes("--version")) {
  process.stdout.write("2.1.346 (Claude Code)\\n");
  process.exit(0);
}
const option = (name) => {
  const index = args.findIndex((arg) => arg === name || arg.startsWith(name + "="));
  if (index < 0) return null;
  return args[index] === name ? (args[index + 1] ?? null) : args[index].slice(name.length + 1);
};
const resume = option("--resume");
const sessionId = resume ?? option("--session-id") ?? randomUUID();
const log = (entry) => fs.appendFileSync(${JSON.stringify(processLog)}, JSON.stringify({ pid: process.pid, ...entry }) + "\\n");
log({ event: "start", resume, sessionId });
let exited = false;
const exit = (reason) => {
  if (exited) return;
  exited = true;
  log({ event: "exit", reason });
  process.exit(0);
};
process.on("SIGTERM", () => exit("SIGTERM"));
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const taskId = "bg-" + process.pid;
let stuck = false;
let late = false;
let wakes = 0;
const frame = (message) => write({ parent_tool_use_id: null, session_id: sessionId, uuid: randomUUID(), ...message });
const toolUse = (id, name, input, parent = null) => frame({ type: "assistant", parent_tool_use_id: parent,
  message: { id: "msg_" + randomUUID(), type: "message", role: "assistant", model: ${JSON.stringify(CLAUDE_MODEL)},
    content: [{ type: "tool_use", id, name, input }], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } } });
const subagentTask = "subagent-" + sessionId;
const launchId = "toolu_launch_" + sessionId;
const subagentsDir = ${JSON.stringify(projectDir)} + "/" + sessionId + "/subagents";
const roster = (tasks) => frame({ type: "system", subtype: "background_tasks_changed", tasks });
let subagentRun = null;
let stoppedRun = null;
const startSubagent = (toolUseId) => {
  subagentRun = { task_id: subagentTask, run_id: randomUUID(), tool_use_id: toolUseId };
  const task = { ...subagentRun, task_type: "local_agent", subagent_type: "general-purpose", description: "Research" };
  roster([task]);
  frame({ type: "system", subtype: "task_started", ...task, is_backgrounded: true });
};
const endSubagent = (run, status, summary) =>
  frame({ type: "system", subtype: "task_notification", ...run, status, summary, output_file: "" });
const subagentTurn = (text) => {
  if (text.includes("Start a subagent")) {
    toolUse(launchId, "Agent", { description: "Research", prompt: "Research.", subagent_type: "general-purpose", run_in_background: true });
    fs.mkdirSync(subagentsDir, { recursive: true });
    fs.writeFileSync(${JSON.stringify(projectDir)} + "/" + sessionId + ".jsonl", JSON.stringify({ type: "user", uuid: randomUUID(),
      parentUuid: null, sessionId, timestamp: new Date().toISOString(), isSidechain: false,
      message: { role: "user", content: "Start a subagent." } }) + "\\n");
    fs.writeFileSync(subagentsDir + "/agent-" + subagentTask + ".meta.json", JSON.stringify({ toolUseId: launchId }));
    startSubagent(launchId);
  }
  if (text.includes("Resume the subagent")) {
    const sendId = "toolu_send_" + randomUUID();
    toolUse(sendId, "SendMessage", { to: subagentTask, message: "Go on." });
    startSubagent(sendId);
    if (stoppedRun) endSubagent(stoppedRun, "stopped", "Research");
    toolUse("toolu_step_" + randomUUID(), "Bash", { command: "step in " + process.pid }, launchId);
  }
  if (text.includes("Finish the subagent")) {
    endSubagent(subagentRun, "completed", "report from " + process.pid);
    subagentRun = null;
    roster([]);
  }
};
const turn = (text) => {
  subagentTurn(text);
  const id = "msg_" + process.pid + "_" + randomUUID();
  write({ type: "assistant", message: { id, type: "message", role: "assistant", model: ${JSON.stringify(CLAUDE_MODEL)},
    content: [{ type: "text", text: "Started." }], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } },
    parent_tool_use_id: null, session_id: sessionId, uuid: randomUUID() });
  if (text.includes("background task")) {
    stuck = text.includes("stuck");
    late = text.includes("late");
    write({ type: "system", subtype: "background_tasks_changed",
      tasks: [{ task_id: taskId, task_type: "local_bash", description: "Watch the build" }],
      session_id: sessionId, uuid: randomUUID() });
  }
  write({ type: "result", subtype: "success", is_error: false, result: "Started.", session_id: sessionId, uuid: randomUUID(),
    duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 },
    permission_denials: [] });
};
const wake = () => {
  if (exited) return;
  wakes += 1;
  log({ event: "wake" });
  write({ type: "assistant", message: { id: "msg_wake_" + process.pid + "_" + wakes, type: "message", role: "assistant",
    model: ${JSON.stringify(CLAUDE_MODEL)}, content: [{ type: "text", text: "The background task ended. I go on." }],
    stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } },
    parent_tool_use_id: null, session_id: sessionId, uuid: randomUUID() });
};
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline = buffer.indexOf("\\n");
  while (newline >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    newline = buffer.indexOf("\\n");
    if (!line) continue;
    const message = JSON.parse(line);
    if (message.type === "control_request") {
      if (message.request?.subtype === "stop_task") {
        log({ event: "stop-task", taskId: message.request.task_id });
        if (subagentRun && message.request.task_id === subagentTask) {
          stoppedRun = subagentRun;
          subagentRun = null;
          endSubagent(stoppedRun, "stopped", "Research");
          roster([]);
        } else if (!stuck) {
          write({ type: "system", subtype: "task_notification", task_id: message.request.task_id, status: "stopped",
            summary: "Stopped.", output_file: "", session_id: sessionId, uuid: randomUUID() });
          write({ type: "system", subtype: "background_tasks_changed", tasks: [], session_id: sessionId, uuid: randomUUID() });
        }
        if (late) setTimeout(wake, 300);
      }
      if (message.request?.subtype === "interrupt" && wakes > 0) {
        log({ event: "wake-interrupted" });
        write({ type: "result", subtype: "error_during_execution", is_error: true, errors: [], session_id: sessionId,
          uuid: randomUUID(), duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0,
          usage: { input_tokens: 1, output_tokens: 1 }, permission_denials: [] });
      }
      write({ type: "control_response", response: { subtype: "success", request_id: message.request_id, response: {} } });
    } else if (message.type === "user") {
      log({ event: "user", line });
      turn(line);
    }
  }
});
process.stdin.on("end", () => exit("stdin"));
`;

interface ClientEvents {
  notification: [notification: AppServerNotification];
  request: [request: AppServerRequest];
  exit: [error: Error];
  diagnostic: [message: string, origin?: DiagnosticOrigin];
}

const lostWorkNotes: string[] = [];

class ClaudeStandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider = "claude";
  readonly contextCompaction = "native";
  readonly #real: InstanceType<typeof ClaudeAgentClient>;
  readonly readHistory: ReadProviderHistory;

  constructor(cli: ClaudeCliInfo) {
    super();
    this.#real = new ClaudeAgentClient(cli);
    this.readHistory = this.#real.readHistory;
    this.#real.on("notification", (notification) => {
      if (notification.method === "openbot/background-work" && JSON.stringify(notification.params).includes("lost"))
        lostWorkNotes.push(JSON.stringify(notification.params));
      this.emit("notification", notification);
    });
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

  holdsBackgroundWork(threadId: string) {
    return this.#real.holdsBackgroundWork(threadId);
  }

  wakesAfterBackgroundWork(threadId: string) {
    return this.#real.wakesAfterBackgroundWork(threadId);
  }

  wakeAfterLostWork(threadId: string) {
    return this.#real.wakeAfterLostWork(threadId);
  }

  stopBackgroundWork(threadId: string) {
    return this.#real.stopBackgroundWork(threadId);
  }

  releaseThread(externalThreadId: string, resumes?: boolean) {
    return this.#real.releaseThread(externalThreadId, resumes);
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

const memory: HostMemory = {
  level: () => "ok",
  recentShortage: () => false,
  turnLimit: () => 8,
  reserveTurn: () => () => {},
  subscribe: () => () => {},
  host: "server",
};

interface Step {
  name: string;
  passed: boolean;
}
const report: { steps: Step[]; passed: boolean; error?: string } = { steps: [], passed: false };

async function waitFor<T>(
  label: string,
  read: () => T | null | undefined | false | Promise<T | null | undefined | false>,
  timeoutMs = 20_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

interface ProcessEntry {
  pid: number;
  event: "start" | "exit" | "stop-task" | "user" | "wake" | "wake-interrupted";
  line?: string;
  resume?: string | null;
  sessionId?: string;
  taskId?: string;
}
function entries(): ProcessEntry[] {
  try {
    return completeLines(readFileSync(processLog, "utf8"))
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}
const starts = () => entries().filter((entry) => entry.event === "start");
const exited = (pid: number) => entries().some((entry) => entry.pid === pid && entry.event === "exit");
const stopRequests = (pid: number) =>
  entries()
    .filter((entry) => entry.pid === pid && entry.event === "stop-task")
    .map((entry) => entry.taskId);

function step(name: string, check: () => void): void {
  const entry: Step = { name, passed: false };
  report.steps.push(entry);
  check();
  entry.passed = true;
}

await writeFile(claudeExecutable, STAND_IN_CLAUDE, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const tasks = new AgentThreadStore(store.database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  hostMemory: memory,
  preferredProvider: "claude",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "claude"),
  clientFactory: (_provider, cli) => new ClaudeStandIn(cli),
});

const idle = (agentId: string) =>
  !agents.listQueue(agentId).deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));
const chatRow = (agentId: string) =>
  agents.getRuntimeSnapshot().backgroundWork?.some((work) => work.agentId === agentId && work.taskId === null) === true;

async function startAgent(name: string, initialMessage: string) {
  const before = starts().length;
  const agent = await runCauseEffect(
    agents.createAgent({
      name,
      description: "Checks Stop on the background work row.",
      avatarSeed: name.toLowerCase(),
      avatarHue: null,
      initialMessage,
      provider: "claude",
      model: CLAUDE_MODEL,
    }),
  );
  await waitFor(`${name}'s process`, () => starts().length === before + 1);
  await waitFor(`${name}'s first turn to end`, () => idle(agent.id));
  await waitFor(`${name}'s background work row`, () => chatRow(agent.id));
  const process = starts().at(-1);
  assert.ok(process?.sessionId, `${name}'s stand-in logged no session.`);
  return { agent, process };
}

async function sendAndWait(agentId: string, text: string) {
  const receipt = await runCauseEffect(agents.sendMessage({ agentId, text }));
  const deliveryId = receipt.deliveries[0]?.id;
  assert.ok(deliveryId, `No delivery for "${text}".`);
  const status = await waitFor(`"${text}" to end`, () => {
    const value = mailbox.getDelivery(deliveryId)?.delivery.status;
    return value === "completed" || value === "failed" || value === "interrupted" ? value : null;
  });
  assert.equal(status, "completed", mailbox.getDelivery(deliveryId)?.delivery.error ?? status);
}

function subagentRows(agentId: string): ConversationSubagent[] {
  const threadId = store.list().find((agent) => agent.id === agentId)?.threadId;
  if (!threadId) return [];
  return database.readConversation(agentId, threadId)?.messages.flatMap((message) => message.subagents ?? []) ?? [];
}

const subagentRow = (agentId: string, status: ConversationSubagent["status"]) =>
  waitFor(`the subagent row to be ${status}`, () => subagentRows(agentId).find((row) => row.status === status));

async function resumeSubagent(agentId: string, earlierSteps: readonly string[]) {
  await sendAndWait(agentId, "Resume the subagent.");
  const pid = starts().at(-1)?.pid;
  const steps = [...earlierSteps, `step in ${pid}`];
  const resumed = await waitFor("the step of the resumed run", () =>
    subagentRows(agentId).find((row) => row.steps.at(-1)?.text === `step in ${pid}`),
  );
  await sendAndWait(agentId, "Finish the subagent.");
  const finished = await subagentRow(agentId, "completed");
  return { resumed, finished, steps, finishedSteps: [...steps, `report from ${pid}`] };
}

function checkResumed({ resumed, finished, steps, finishedSteps }: Awaited<ReturnType<typeof resumeSubagent>>) {
  assert.equal(resumed.status, "running", "A late notice of the stopped run must not end the resumed run.");
  assert.equal(resumed.endedAt, null);
  assert.equal(resumed.error, null);
  assert.deepEqual(
    resumed.steps.map(({ text }) => text),
    steps,
  );
  assert.deepEqual(
    finished.steps.map(({ text }) => text),
    finishedSteps,
  );
}

try {
  await runCauseEffect(agents.initialize());

  const stopping = await startAgent("Stopping", "Start a background task.");
  await runCauseEffect(agents.stopBackgroundWork(stopping.agent.id));
  await waitFor("the row to go after a stopped task", () => !chatRow(stopping.agent.id));
  step("Stop asks Claude Code to stop the listed job and keeps the process", () => {
    assert.deepEqual(stopRequests(stopping.process.pid), [`bg-${stopping.process.pid}`]);
    assert.equal(exited(stopping.process.pid), false, "A job that stopped needs no process restart.");
  });

  await runCauseEffect(agents.refreshAllAgentRuntimes("now"));
  await waitFor("the process to close after a tools change", () => exited(stopping.process.pid));
  const afterChange = await runCauseEffect(
    agents.sendMessage({ agentId: stopping.agent.id, text: "After the change." }),
  );
  const afterChangeId = afterChange.deliveries[0]?.id;
  assert.ok(afterChangeId, "No delivery for the message after the change.");
  await waitFor("the turn after the change", () => mailbox.getDelivery(afterChangeId)?.delivery.status === "completed");
  step("a tools change after Stop does not report the stopped job", () => {
    const line = entries().find((entry) => entry.event === "user" && entry.line?.includes("After the change."))?.line;
    assert.ok(line, "The stand-in got no message after the change.");
    assert.ok(!line.includes("openbot_lost_background_work"), line);
  });

  const stuck = await startAgent("Stuck", "Start a stuck background task.");
  const startsBeforeStop = starts().length;
  await runCauseEffect(agents.stopBackgroundWork(stuck.agent.id));
  await waitFor("the stuck process to close", () => exited(stuck.process.pid));
  await waitFor("the row to go after the process closes", () => !chatRow(stuck.agent.id));
  step("a job that stays in the list closes the idle process without a lost-work wake", () => {
    assert.deepEqual(stopRequests(stuck.process.pid), [`bg-${stuck.process.pid}`]);
    assert.equal(starts().length, startsBeforeStop, "Stop must not start a turn.");
    assert.deepEqual(lostWorkNotes, [], "Stop must not report the work as lost.");
  });

  await sendAndWait(stuck.agent.id, "Go on.");
  step("the next message resumes the same session", () => {
    assert.equal(starts().at(-1)?.resume, stuck.process.sessionId);
  });
  step("the next message does not report work that the user stopped", () => {
    const line = entries().find((entry) => entry.event === "user" && entry.line?.includes("Go on."))?.line;
    assert.ok(line, "The stand-in got no next message.");
    assert.ok(!line.includes("openbot_lost_background_work"), line);
  });

  const owner = await startAgent("Owner", "Start a background task.");
  const taskRow = (taskId: string) =>
    agents.getRuntimeSnapshot().backgroundWork?.some((work) => work.taskId === taskId) === true;
  const taskState = (taskId: string) => agents.listTasks(owner.agent.id).tasks.find(({ id }) => id === taskId)?.state;
  async function startThread(text: string) {
    const task = await runCauseEffect(agents.startTask({ agentId: owner.agent.id, text }));
    await waitFor("the thread's background work", () => taskRow(task.id));
    await waitFor("the thread's first turn to end", () => taskState(task.id) === "idle");
    const threadId = tasks.task(task.id)?.threadId;
    assert.ok(threadId, "The thread is not saved.");
    const sessions = store.database.listProviderSessions(threadId).map((session) => session.externalSessionId);
    const process = starts().find((entry) => entry.sessionId && sessions.includes(entry.sessionId));
    assert.ok(process, "The stand-in logged no process for the thread.");
    return { task, pid: process.pid };
  }

  const closing = await startThread("Start a background task in a thread.");
  await runCauseEffect(agents.closeTask({ agentId: owner.agent.id, taskId: closing.task.id }));
  step("closing a thread stops its background job and leaves the main chat's job", () => {
    assert.deepEqual(stopRequests(closing.pid), [`bg-${closing.pid}`]);
    assert.equal(taskState(closing.task.id), "closed");
    assert.equal(taskRow(closing.task.id), false);
    assert.deepEqual(stopRequests(owner.process.pid), []);
    assert.equal(chatRow(owner.agent.id), true);
  });

  const late = await startThread("Start a late background task in a thread.");
  await runCauseEffect(agents.closeTask({ agentId: owner.agent.id, taskId: late.task.id }));
  const ofLate = (event: ProcessEntry["event"]) =>
    entries().filter((entry) => entry.pid === late.pid && entry.event === event).length;
  await waitFor("the late turn to stop", () => ofLate("wake-interrupted") > 0);
  step("a turn that starts by itself in a closed thread is stopped", () => {
    assert.equal(ofLate("wake"), 1);
    assert.equal(taskState(late.task.id), "closed");
  });

  agents.reopenTask({ agentId: owner.agent.id, taskId: closing.task.id });
  const followUp = await runCauseEffect(
    agents.sendMessage({ agentId: owner.agent.id, taskId: closing.task.id, text: "Follow up." }),
  );
  const followUpId = followUp.deliveries[0]?.id;
  assert.ok(followUpId, "No delivery for the follow-up.");
  await waitFor("the follow-up turn", () => mailbox.getDelivery(followUpId)?.delivery.status === "completed");
  step("a follow-up in the opened thread runs and does not report the stopped job", () => {
    const line = entries().find((entry) => entry.event === "user" && entry.line?.includes("Follow up."))?.line;
    assert.ok(line, "The stand-in got no follow-up.");
    assert.ok(!line.includes("openbot_lost_background_work"), line);
  });

  const { agent: parent, process: parentProcess } = await startAgent("Parent", "Start a subagent.");
  await subagentRow(parent.id, "running");
  await runCauseEffect(agents.stopBackgroundWork(parent.id));
  await subagentRow(parent.id, "stopped");
  const sameProcess = await resumeSubagent(parent.id, []);
  step("a stopped subagent that Claude resumes works again in its first row", () => {
    checkResumed(sameProcess);
    assert.equal(starts().at(-1)?.pid, parentProcess.pid);
    assert.equal(subagentRows(parent.id).length, 1);
  });

  await sendAndWait(parent.id, "Start a stuck background task.");
  await waitFor("the row of the stuck task", () => chatRow(parent.id));
  await runCauseEffect(agents.stopBackgroundWork(parent.id));
  await waitFor("the parent's process to close", () => exited(parentProcess.pid));
  const newProcess = await resumeSubagent(parent.id, sameProcess.finishedSteps);
  step("a subagent that a new Claude process resumes works again in its first row", () => {
    checkResumed(newProcess);
    assert.notEqual(starts().at(-1)?.pid, parentProcess.pid);
    assert.equal(subagentRows(parent.id).length, 1);
  });

  const secondPid = starts().at(-1)?.pid;
  assert.ok(secondPid, "The resumed subagent has no process.");
  await sendAndWait(parent.id, "Start a stuck background task.");
  await waitFor("the row of the second stuck task", () => chatRow(parent.id));
  await runCauseEffect(agents.stopBackgroundWork(parent.id));
  await waitFor("the second process to close", () => exited(secondPid));
  const { sessionId } = parentProcess;
  assert.ok(sessionId, "The parent has no Claude session.");
  await rm(join(projectDir, sessionId, "subagents", `agent-subagent-${sessionId}.meta.json`));
  const rowsBefore = subagentRows(parent.id);
  const unknownSubagent = "Could not find which subagent Claude resumed.";
  const warnings: string[] = [];
  const stopWarnings = teeLogLines(["claude-query"], (line) => {
    if (line.includes(unknownSubagent)) warnings.push(line);
  });
  await sendAndWait(parent.id, "Resume the subagent.");
  stopWarnings();
  step("a resumed subagent without its Claude Code file leaves the row and writes one warning", () => {
    assert.deepEqual(subagentRows(parent.id), rowsBefore);
    assert.equal(warnings.length, 1, warnings.join("\n"));
  });
  report.passed = report.steps.every((entry) => entry.passed);
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  for (const entry of report.steps) process.stdout.write(`${entry.passed ? "PASS" : "FAIL"} ${entry.name}\n`);
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
