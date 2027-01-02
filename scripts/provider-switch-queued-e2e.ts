import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { agentProviderName } from "@openbot/contracts/agent-providers";
import { AGENT_PROVIDERS, type AgentEvent } from "@openbot/contracts/ipc";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { TEAM_API_ROUTES } from "@openbot/contracts/team-api-routes";
import { TEAM_APP_VERSION_HEADER, TEAM_PROTOCOL_VERSION_HEADER } from "@openbot/contracts/team-protocol";
import { AGENT_PENDING_RUNTIME_ROUTES } from "@openbot/contracts/team-protocol/agent-pending-runtime-v1";
import { teamCapabilitiesForProtocol, teamCapabilityHeaders } from "@openbot/contracts/team-protocol/current";
import { TEAM_PROTOCOL_V10 } from "@openbot/contracts/team-protocol/v10";
import { teeLogLines } from "@openbot/logging";
import { plugin } from "bun";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import type { AgentService as AgentServiceType } from "../src/backend/agent-service";
import type { AgentStore as AgentStoreType } from "../src/backend/agent-store";
import type { MailboxStore as MailboxStoreType } from "../src/backend/mailbox-store";
import type { OpenBotDatabase as OpenBotDatabaseType } from "../src/backend/openbot-database";
import type { TeamApiBrowser } from "../src/main/team-api/dependencies";

const OUT = resolve(import.meta.dirname, "../.openbot-build/provider-switch-queued-e2e");
const HOST_VERSION = "0.0.0-e2e";
const OWNER = { username: "owner-user", password: "owner-password-123" };
const fixtureRoot = process.env.OPENBOT_PROVIDER_SWITCH_FIXTURE_ROOT;
if (!fixtureRoot) {
  await rm(join(OUT, "report.json"), { force: true });
  const isolatedRoot = await mkdtemp(join(tmpdir(), "openbot-provider-switch-queued-"));
  const fixtureHome = join(isolatedRoot, "home");
  try {
    await mkdir(fixtureHome);
    const child = spawnSync(process.execPath, ["--no-env-file", import.meta.path], {
      env: {
        ...(process.env.SystemRoot ? { SystemRoot: process.env.SystemRoot } : {}),
        HOME: fixtureHome,
        USERPROFILE: fixtureHome,
        APPDATA: join(fixtureHome, "AppData", "Roaming"),
        LOCALAPPDATA: join(fixtureHome, "AppData", "Local"),
        CODEX_HOME: join(fixtureHome, ".codex"),
        GEMINI_HOME: join(fixtureHome, ".gemini"),
        OPENBOT_CODEX_PATH: join(isolatedRoot, "codex-fixture.cjs"),
        OPENBOT_PROVIDER_SWITCH_FIXTURE_ROOT: isolatedRoot,
        TEMP: isolatedRoot,
        TMP: isolatedRoot,
        TMPDIR: isolatedRoot,
        PATH: isolatedRoot,
      },
      stdio: "inherit",
      windowsHide: true,
      timeout: 90_000,
    });
    if (child.error) throw child.error;
    process.exitCode = child.status ?? 1;
  } finally {
    await rm(isolatedRoot, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  }
  process.exit(process.exitCode);
}
const root = fixtureRoot;
const userData = join(root, "user-data");
const home = join(root, "home");
plugin({
  name: "provider-switch-queued-electron-boundary",
  setup(build) {
    class Inert {}
    build.module("electron", () => ({
      loader: "object",
      exports: {
        app: { getPath: () => root, getVersion: () => HOST_VERSION, isPackaged: false, on: () => undefined },
        BrowserWindow: Object.assign(class extends Inert {}, { getAllWindows: () => [] }),
        MessageChannelMain: class extends Inert {},
        Notification: Object.assign(class extends Inert {}, { isSupported: () => false }),
        clipboard: {},
        dialog: {},
        ipcMain: { handle: () => undefined, removeHandler: () => undefined, on: () => undefined },
        nativeImage: {},
        net: {},
        powerMonitor: { on: () => undefined },
        safeStorage: { isEncryptionAvailable: () => false },
        screen: {},
        session: {},
        shell: { openExternal: async () => undefined },
        systemPreferences: {},
        webContents: { getAllWebContents: () => [] },
      },
    }));
  },
});

const { TeamApiServer } = await import("../src/main/team-api-server");
const { TeamStore } = await import("../src/main/team-store");

const unused = () => Effect.die(new Error("Not used by this check."));
const agentBrowser: AgentBrowserHost = {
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
const teamBrowser: TeamApiBrowser = {
  listTabs: () => [],
  getControlState: () => ({ sessions: [] }),
  open: unused,
  activate: unused,
  navigate: unused,
  reload: unused,
  stop: unused,
  clearSiteData: unused,
  answerPermission: unused,
  takeUserControl: unused,
  startTeach: unused,
  stopTeach: () => [],
  releaseUserControl: () => {},
  releaseUserControlHeldBy: () => {},
  releaseUserControlRefused: () => {},
  close: unused,
  capturePreview: unused,
  setVisible: unused,
  getDisplayState: () => ({ tabs: [], activeTabId: null }),
  loadUrl: unused,
  isPrivate: () => false,
  startView: unused,
  dispatchViewInput: unused,
  copyViewSelection: unused,
  answerViewDialog: unused,
  answerViewFileChooser: unused,
  importSignIn: unused,
  answerHttpSignIn: unused,
  changeElementNotes: unused,
  takeElementNotes: unused,
};

interface Host {
  database: OpenBotDatabaseType;
  agentStore: AgentStoreType;
  agents: AgentServiceType;
  mailbox: MailboxStoreType;
  server: InstanceType<typeof TeamApiServer>;
  port: number;
}

const { AgentService } = await import("../src/backend/agent-service");
const { AgentRoutineStore } = await import("../src/backend/agent-routine-store");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { NO_PROVIDER_CREDENTIALS } = await import("../src/backend/provider-drivers");
const { RunnerService } = await import("../src/backend/runners/runner-service");
const { RunnerStore } = await import("../src/backend/runners/runner-store");
const { SidebarLayoutStore } = await import("../src/backend/sidebar-layout-store");
const runner = { id: "fixture-runner", name: "Fixture runner", connection: null, online: false, supported: true };
const events: AgentEvent[] = [];
const drainLog: string[] = [];
const closeDrainLog = teeLogLines(["drain-scheduler"], (line) => drainLog.push(line));
let host: Host | null = null;

async function startHost(data = userData): Promise<Host> {
  const database = new OpenBotDatabase(data);
  const agentStore = new AgentStore(data, home, database);
  const mailbox = new MailboxStore(data, agentStore.sharedRoot, agentStore.database);
  const sidebar = new SidebarLayoutStore(join(data, "sidebar-layout.json"));
  const team = new TeamStore(join(data, "openbot-team-server-v2.json"));
  await runCauseEffect(sidebar.initialize());
  await runCauseEffect(agentStore.initialize());
  await runCauseEffect(mailbox.initialize());
  await runCauseEffect(team.initialize());
  const runnerStore = new RunnerStore(join(data, "openbot-runners-v1.json"));
  await runCauseEffect(runnerStore.initialize());
  const runners = new RunnerService({
    store: runnerStore,
    computers: { list: () => [runner], request: unused },
    openbotRoot: join(home, "OpenBot"),
    userDataPath: data,
    excludedFolders: () => [],
    homeName: () => "Fixture home",
  });
  if (!team.getIdentity()) await runCauseEffect(team.configure("E2E Host", OWNER.username, OWNER.password));
  const agents = new AgentService({
    store: agentStore,
    mailbox,
    browser: agentBrowser,
    runners,
    requestTimeoutMs: 5_000,
    sidebarLayout: sidebar,
    preferredProvider: "codex",
    offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex" && provider !== "antigravity"),
    bundledExecutables: { codex: null, antigravity: executable },
    credentials: {
      ...NO_PROVIDER_CREDENTIALS,
      runners,
      launchProcess: ({ command, args, cwd, env }) => {
        assert.ok(command === executable || command === codexExecutable, "Only isolated provider fixtures can run.");
        return spawn(process.execPath, [command, ...args], { cwd, env, stdio: "pipe", windowsHide: true });
      },
    },
  });
  agents.on("event", (event) => events.push(event));
  const server = new TeamApiServer({
    store: team,
    agents,
    mailbox,
    attachmentPreviews: { file: () => Effect.succeed(null), thumbhash: () => Effect.succeed(null) },
    browser: teamBrowser,
    sidebarLayout: sidebar,
    appVersion: HOST_VERSION,
  });
  const port = await Effect.runPromise(server.start());
  return { database, agentStore, agents, mailbox, server, port };
}

async function stopHost(): Promise<void> {
  if (!host) return;
  const stopping = host;
  host = null;
  await Effect.runPromise(stopping.server.stop()).catch(() => undefined);
  await runCauseEffect(stopping.agents.stop()).catch(() => undefined);
  stopping.database.close();
}

function current(): Host {
  assert.ok(host, "The host is not running.");
  return host;
}

async function call(
  method: string,
  path: string,
  input: { token?: string; body?: unknown; protocol?: number; capabilities?: readonly string[] } = {},
): Promise<{ status: number; body: unknown }> {
  const protocol = input.protocol ?? TEAM_PROTOCOL_V10;
  const headers: Record<string, string> = {
    Accept: "application/json",
    [TEAM_PROTOCOL_VERSION_HEADER]: String(protocol),
    [TEAM_APP_VERSION_HEADER]: HOST_VERSION,
    ...teamCapabilityHeaders(protocol, input.capabilities ?? teamCapabilitiesForProtocol(protocol)),
  };
  if (input.body !== undefined) headers["Content-Type"] = "application/json";
  if (input.token) headers.Authorization = `Bearer ${input.token}`;
  const response = await fetch(`http://127.0.0.1:${current().port}${path}`, {
    method,
    headers,
    body: input.body === undefined ? null : JSON.stringify(input.body),
  });
  const body = await response.text();
  return { status: response.status, body: body ? JSON.parse(body) : null };
}

async function login(): Promise<string> {
  const response = await call("POST", TEAM_API_ROUTES.auth.login, { body: OWNER });
  assert.equal(response.status, 200, `Sign-in returned ${response.status}.`);
  assert.ok(isDynamicRecord(response.body) && typeof response.body.sessionToken === "string");
  return response.body.sessionToken;
}

const report: {
  passed: boolean;
  codexFailure?: string;
  before?: string;
  unauthenticatedStatus?: number;
  invalidModelStatus?: number;
  idleSwitchStatus?: number;
  switchStatus?: number;
  switchError?: unknown;
  after?: string;
  promptCount?: number;
  threadedPatchStatus?: number;
  runnerPatchStatus?: number;
  runnerRetryAfter?: string;
  threadedAfter?: string[];
  threadedPostAfter?: string[];
  threadedPromptCounts?: number[];
  mixedPatchStatus?: number;
  mixedPromptCount?: number;
  activePatchStatus?: number;
  pendingPostStatus?: number;
  pendingChoice?: string;
  pendingProviderAfter?: string;
  pendingChoiceAfter?: string;
  pendingErrors?: string[];
  pendingAfter?: string;
  pendingPromptCount?: number;
  plainPostStatus?: number;
  plainPostAfter?: string;
  plainPostPromptCount?: number;
  startupPostStatus?: number;
  startupRestored?: boolean;
  startupAfter?: string;
  startupProviderAfter?: string;
  startupChoiceAfter?: string;
  startupPromptCount?: number;
  ownDeliveryId?: string;
  ownDeliveryAfter?: string;
  ownRetryBefore?: string;
  ownRetryAfter?: string | null;
  signedOutPostStatus?: number;
  signedOutProviderAfter?: string;
} = { passed: false };
const MODEL = "gemini-switch-fixture";
const MESSAGE = "Scheduled provider switch fixture: ";
const executable = join(root, "antigravity-fixture.cjs");
const codexExecutable = join(root, "codex-fixture.cjs");
const promptLog = join(root, "prompts.txt");
const codexLog = join(root, "codex.txt");
const codexSignOut = join(root, "codex-signed-out");
const CODEX = `#!${process.execPath}
const { appendFileSync, existsSync } = require("node:fs");
const { createInterface } = require("node:readline");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.170.0\\n");
  process.exit(0);
}
const replies = {
  initialize: {},
  "account/read": { account: { type: "chatgpt", email: "codex@example.com" } },
  "account/rateLimits/read": { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null },
  "model/list": { data: [{ model: "gpt-6-luna", displayName: "GPT-6 Luna" }] },
  "plugin/list": { marketplaces: [] },
  "config/read": { config: { mcp_servers: {} }, layers: [] },
  "config/batchWrite": {},
};
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method } = JSON.parse(line);
  if (id === undefined) return;
  if (method === "thread/start" || method === "turn/start") {
    appendFileSync(${JSON.stringify(codexLog)}, method + "\\n");
    return;
  }
  const result = method === "account/read" && existsSync(${JSON.stringify(codexSignOut)})
    ? { account: null, requiresOpenaiAuth: true }
    : replies[method];
  process.stdout.write(JSON.stringify(result ? { id, result } : { id, error: { code: -32601, message: method } }) + "\\n");
});
`;
const AGY = `#!${process.execPath}
const { appendFileSync } = require("node:fs");
const { createInterface } = require("node:readline");
if (process.argv.includes("--version")) {
  process.stdout.write("1.5.32\\n");
  process.exit(0);
}
const write = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\\n");
let sessions = 0;
createInterface({ input: process.stdin }).on("line", (line) => {
  const { id, method, params } = JSON.parse(line);
  if (id === undefined) return;
  let result = {};
  if (method === "initialize") result = { protocolVersion: 1, authMethods: [], agentCapabilities: {} };
  if (method === "session/new") result = {
    sessionId: "fixture-" + process.pid + "-" + ++sessions,
    models: { currentModelId: "${MODEL}", availableModels: [{ modelId: "${MODEL}", name: "Fixture" }] },
  };
  if (method === "session/prompt") {
    const text = params.prompt.map((block) => block.text ?? "").join("");
    for (const label of ["Blocked", "Thread One", "Thread Two", "Thread POST", "Local switch", "Mixed", "Pending", "Plain POST", "Startup POST"]) {
      if (text.includes(${JSON.stringify(MESSAGE)} + label)) appendFileSync(${JSON.stringify(promptLog)}, label + "\\n");
    }
    write({ method: "session/update", params: {
      sessionId: params.sessionId,
      update: { sessionUpdate: "agent_message_chunk", content: { type: "text", text: "Done." } },
    } });
    result = { stopReason: "end_turn" };
  }
  write({ id, result });
});
`;

async function waitFor<T>(label: string, read: () => T | undefined | false): Promise<T> {
  const deadline = Date.now() + 15_000;
  for (;;) {
    const value = read();
    if (value) return value;
    assert.ok(Date.now() < deadline, `Timed out waiting for ${label}.`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

try {
  host = await startHost();
  await runCauseEffect(host.agents.initialize());
  const { agents, mailbox, agentStore } = current();
  const create = (name: string) =>
    runCauseEffect(agentStore.createAgent({ name, description: "", avatarSeed: name.toLowerCase(), avatarHue: null }));
  const blocked = await create("Blocked");
  const idle = await create("Idle");
  assert.equal(blocked.provider, "codex");
  const codex = agents.getStatus().providers?.find((provider) => provider.id === "codex");
  assert.ok(codex?.message);
  assert.match(codex.message, /ChatGPT is not downloaded/);
  report.codexFailure = codex.message;
  const queueRoutine = (agentId: string, label: string) =>
    runCauseEffect(
      agents.enqueueRoutineHandoff({
        run: {
          id: `scheduled-run-${label}`,
          routineId: "scheduled-routine",
          routineName: "Scheduled check",
          scheduledFor: new Date().toISOString(),
        },
        agentId,
        text: MESSAGE + label,
        idempotencyKey: `scheduled-provider-switch-${label}`,
      }),
    );
  const deliveryId = await queueRoutine(blocked.id, "Blocked");
  await writeFile(executable, AGY, { mode: 0o755 });
  await runCauseEffect(agents.refreshProvider("antigravity"));
  const waitForRetry = (agentId: string, id: string) =>
    waitFor(
      `the provider-start retry hold for ${id}`,
      () =>
        !mailbox.hasStartedDelivery(agentId) &&
        events.some(
          (event) =>
            event.type === "queue-changed" &&
            event.snapshot.agentId === agentId &&
            event.snapshot.deliveries.some((delivery) => delivery.id === id && delivery.status === "starting"),
        ) &&
        mailbox.getDelivery(id)?.delivery.status === "queued",
    );
  await waitForRetry(blocked.id, deliveryId);
  report.before = mailbox.getDelivery(deliveryId)?.delivery.status;
  const token = await login();
  const patch = (agentId: string, sessionToken: string, model = MODEL) =>
    call("PATCH", `/v1/agents/${agentId}`, { token: sessionToken, body: { provider: "antigravity", model } });
  const post = (agentId: string, sessionToken = token) =>
    call("POST", AGENT_PENDING_RUNTIME_ROUTES.update, {
      token: sessionToken,
      body: { agentId, provider: "antigravity", model: MODEL },
    });
  report.unauthenticatedStatus = (await patch(blocked.id, "")).status;
  assert.equal(report.unauthenticatedStatus, 401);
  const invalid = await patch(blocked.id, token, "fixture-model-unavailable");
  report.invalidModelStatus = invalid.status;
  assert.equal(invalid.status, 409, JSON.stringify(invalid.body));
  assert.equal(agentStore.get(blocked.id)?.provider, "codex");
  assert.equal(mailbox.getDelivery(deliveryId)?.delivery.status, "queued");
  const idleSwitch = await patch(idle.id, token);
  report.idleSwitchStatus = idleSwitch.status;
  assert.equal(idleSwitch.status, 200, JSON.stringify(idleSwitch.body));
  const switched = await patch(blocked.id, token);
  report.switchStatus = switched.status;
  if (switched.status !== 200) report.switchError = switched.body;
  assert.equal(switched.status, 200, JSON.stringify(switched.body));
  assert.equal(agentStore.get(blocked.id)?.provider, "antigravity");
  assert.equal(agentStore.get(blocked.id)?.workspacePath, blocked.workspacePath);
  report.after = await waitFor("the same delivery to complete", () => {
    const status = mailbox.getDelivery(deliveryId)?.delivery.status;
    return status === "completed" && status;
  });

  const scenarioFailures: string[] = [];
  const scenario = async (check: () => Promise<void>) => {
    try {
      await check();
    } catch (error) {
      scenarioFailures.push(error instanceof Error ? (error.stack ?? error.message) : String(error));
    }
  };
  const queueUserWork = async (agentId: string) => {
    const receipt = await runCauseEffect(
      mailbox.enqueue({
        sender: { kind: "user" },
        recipientAgentIds: [agentId],
        text: "Queued task sent by the user.",
        taskId: "fixture-task",
      }),
    );
    const [delivery] = receipt.deliveries;
    assert.ok(delivery);
    return delivery.id;
  };

  const threadedLabels = ["Thread One", "Thread Two"];
  const checkThreaded = async (method: "PATCH" | "POST", onRunner = false) => {
    const threaded = await create(onRunner ? "ThreadedRunner" : `Threaded${method}`);
    const labels = onRunner ? ["Thread runner"] : method === "PATCH" ? threadedLabels : ["Thread POST"];
    if (onRunner)
      await runCauseEffect(agents.chooseRunner({ agentId: threaded.id, taskId: null, runnerId: runner.id }));
    const routineStore = new AgentRoutineStore(current().database);
    const nextDay = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    agents.holdRoutines();
    const routines = labels.map((label) => {
      const routine = agents.createRoutine({
        agentId: threaded.id,
        name: label,
        instruction: MESSAGE + label,
        active: true,
        timezone: "UTC",
        schedule: { kind: "once", date: nextDay, time: "00:00" },
        runIn: "thread",
      });
      routineStore.advanceTrigger(routine.id, routine.trigger.id, new Date().toISOString());
      return routine;
    });
    agents.releaseRoutines();
    const deliveryIds: string[] = [];
    const threadIds = new Set<string>();
    for (const routine of routines) {
      const run = await waitFor(`the scheduled run of ${routine.name}`, () =>
        agents.listRoutineRuns({ agentId: threaded.id, routineId: routine.id }).find((run) => run.deliveryId),
      );
      assert.equal(run.kind, "scheduled");
      assert.ok(run.deliveryId);
      const task = agents.listTasks(threaded.id).tasks.find((task) => task.routineId === routine.id);
      assert.ok(task, "The scheduler must create a routine thread.");
      assert.equal(mailbox.laneIdForDelivery(run.deliveryId), task.id);
      threadIds.add(task.threadId);
      deliveryIds.push(run.deliveryId);
      const deliveryId = run.deliveryId;
      await waitFor(
        `the provider-start hold for ${routine.name}`,
        () =>
          mailbox.getDelivery(deliveryId)?.delivery.status === "queued" &&
          drainLog.some((line) => line.includes(`"taskId":"${task.id}","reason":"provider-start"`)),
      );
    }
    assert.equal(threadIds.size, labels.length);
    assert.deepEqual(mailbox.laneQueuedIds(threaded.id, null), []);
    if (onRunner) {
      const [id] = deliveryIds;
      assert.ok(id);
      assert.equal(agents.deliveryStartWait(id)?.provider, agentProviderName("codex"));
      assert.ok(drainLog.some((line) => line.includes(threaded.id) && line.includes(runner.name)));
      const response = await patch(threaded.id, token);
      report.runnerPatchStatus = response.status;
      assert.equal(response.status, 200, JSON.stringify(response.body));
      assert.equal(agentStore.get(threaded.id)?.provider, "antigravity");
      report.runnerRetryAfter = await waitFor("the switched delivery to try Antigravity", () => {
        const wait = agents.deliveryStartWait(id);
        return wait?.provider === agentProviderName("antigravity") ? (wait.retryAt ?? undefined) : undefined;
      });
      assert.deepEqual(mailbox.queuedDeliveryIds(threaded.id), [id]);
      assert.deepEqual(new Set(agents.listTasks(threaded.id).tasks.map((task) => task.threadId)), threadIds);
      return;
    }
    if (method === "PATCH") {
      const unrelated = await queueUserWork(threaded.id);
      const refused = await patch(threaded.id, token);
      assert.equal(refused.status, 409, "PATCH must refuse a switch when a thread queue includes unrelated work.");
      assert.equal(agentStore.get(threaded.id)?.provider, "codex");
      await runCauseEffect(agents.cancelQueuedMessage(threaded.id, unrelated));
      const response = await patch(threaded.id, token);
      report.threadedPatchStatus = response.status;
      assert.equal(
        response.status,
        200,
        `Threaded PATCH returned ${response.status}: ${JSON.stringify(response.body)}`,
      );
      assert.equal(agentStore.get(threaded.id)?.provider, "antigravity");
    } else {
      assert.equal((await post(threaded.id)).status, 200);
    }
    const completed: string[] = [];
    for (const id of deliveryIds) {
      const status = await waitFor(`the scheduled delivery ${id} to complete`, () => {
        const status = mailbox.getDelivery(id)?.delivery.status;
        return status === "completed" && status;
      });
      completed.push(status);
    }
    assert.deepEqual(new Set(agents.listTasks(threaded.id).tasks.map((task) => task.threadId)), threadIds);
    if (method === "PATCH") report.threadedAfter = completed;
    else report.threadedPostAfter = completed;
    assert.equal(agentStore.get(threaded.id)?.provider, "antigravity");
    assert.equal(agentStore.get(threaded.id)?.pendingRuntime, undefined);
  };
  await scenario(() => checkThreaded("PATCH"));
  await scenario(() => checkThreaded("POST"));
  await scenario(() => checkThreaded("PATCH", true));

  await scenario(async () => {
    const local = await create("LocalSwitch");
    const routine = await queueRoutine(local.id, "Local switch");
    await waitForRetry(local.id, routine);
    const updated = await runCauseEffect(
      agents.updateAgent({
        agentId: local.id,
        provider: "antigravity",
        model: MODEL,
        providerAccountId: null,
        reasoningEffort: local.reasoningEffort,
        leaveUsageLimit: true,
      }),
    );
    assert.equal(updated.provider, "antigravity");
    await waitFor(
      "the local usage-limit switch to release the routine",
      () => mailbox.getDelivery(routine)?.delivery.status === "completed",
    );
  });

  await scenario(async () => {
    const mixed = await create("Mixed");
    const routine = await queueRoutine(mixed.id, "Mixed");
    await waitForRetry(mixed.id, routine);
    const task = await queueUserWork(mixed.id);
    assert.deepEqual(mailbox.laneQueuedIds(mixed.id, null), [routine]);
    assert.deepEqual(mailbox.laneQueuedIds(mixed.id, "fixture-task"), [task]);
    const response = await patch(mixed.id, token);
    report.mixedPatchStatus = response.status;
    assert.equal(response.status, 409, "PATCH must refuse a provider switch while a side task is queued.");
    assert.equal(agentStore.get(mixed.id)?.provider, "codex");
    assert.equal(mailbox.getDelivery(routine)?.delivery.status, "queued");
    assert.equal(mailbox.getDelivery(task)?.delivery.status, "queued");
  });

  await scenario(async () => {
    const pending = await create("Pending");
    const routine = await queueRoutine(pending.id, "Pending");
    await waitForRetry(pending.id, routine);
    const task = await queueUserWork(pending.id);
    await runCauseEffect(mailbox.markStarting(task));
    assert.equal(mailbox.hasStartedDelivery(pending.id), true);
    const strict = await patch(pending.id, token);
    report.activePatchStatus = strict.status;
    assert.equal(strict.status, 409, "PATCH must refuse a provider switch during an active delivery.");
    const response = await post(pending.id);
    report.pendingPostStatus = response.status;
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(agentStore.get(pending.id)?.provider, "codex");
    report.pendingChoice = agentStore.get(pending.id)?.pendingRuntime?.provider;
    assert.equal(report.pendingChoice, "antigravity");
    await runCauseEffect(mailbox.restoreQueued(task));
    await runCauseEffect(agents.cancelQueuedMessage(pending.id, task));
    try {
      await waitFor("the same routine to complete after the queued POST", () => {
        const status = mailbox.getDelivery(routine)?.delivery.status;
        return status === "completed" && status;
      });
    } finally {
      report.pendingAfter = mailbox.getDelivery(routine)?.delivery.status;
      report.pendingProviderAfter = agentStore.get(pending.id)?.provider;
      report.pendingChoiceAfter = agentStore.get(pending.id)?.pendingRuntime?.provider;
      report.pendingErrors = events.flatMap((event) =>
        event.type === "error" && event.agentId === pending.id ? [`${event.code}: ${event.message}`] : [],
      );
    }
    assert.equal(agentStore.get(pending.id)?.provider, "antigravity");
    assert.equal(agentStore.get(pending.id)?.pendingRuntime, undefined);
    assert.equal(agentStore.get(pending.id)?.workspacePath, pending.workspacePath);
  });

  await scenario(async () => {
    const plain = await create("PlainPost");
    const routine = await queueRoutine(plain.id, "Plain POST");
    await waitForRetry(plain.id, routine);
    assert.deepEqual(mailbox.queuedDeliveryIds(plain.id), [routine]);
    assert.equal(agentStore.get(plain.id)?.pendingRuntime, undefined);
    const response = await post(plain.id);
    report.plainPostStatus = response.status;
    assert.equal(response.status, 200, JSON.stringify(response.body));
    report.plainPostAfter = await waitFor("the same routine to complete after the plain POST", () => {
      const status = mailbox.getDelivery(routine)?.delivery.status;
      return status === "completed" && status;
    });
    assert.equal(agentStore.get(plain.id)?.provider, "antigravity");
    assert.equal(agentStore.get(plain.id)?.pendingRuntime, undefined);
  });

  await scenario(async () => {
    await stopHost();
    await writeFile(codexExecutable, CODEX, { mode: 0o755 });
    await writeFile(codexLog, "");
    host = await startHost(join(root, "startup-user-data"));
    const { agents, agentStore, mailbox } = host;
    await runCauseEffect(agents.initialize());
    await runCauseEffect(agents.refreshProvider("antigravity"));
    const startupToken = await login();
    const starting = await runCauseEffect(
      agentStore.createAgent({ name: "StartupPost", description: "", avatarSeed: "startup", avatarHue: null }),
    );
    const createRoutine = (name: string) =>
      agents.createRoutine({
        agentId: starting.id,
        name,
        instruction: MESSAGE + name,
        active: true,
        timezone: "UTC",
        schedule: { kind: "once", date: new Date(Date.now() + 86_400_000).toISOString().slice(0, 10), time: "00:00" },
        runIn: "thread",
      });
    const routineStore = new AgentRoutineStore(current().database);
    agents.holdRoutines();
    const own = createRoutine("Own model startup");
    agents.setRoutineModel({
      agentId: starting.id,
      routineId: own.id,
      model: { provider: "codex", model: "gpt-6-luna", reasoningEffort: "low" },
    });
    routineStore.advanceTrigger(own.id, own.trigger.id, new Date().toISOString());
    agents.releaseRoutines();
    const ownRun = await waitFor("the scheduled own-model run", () =>
      agents.listRoutineRuns({ agentId: starting.id, routineId: own.id }).find((run) => run.deliveryId),
    );
    assert.ok(ownRun.deliveryId);
    const ownDeliveryId = ownRun.deliveryId;
    report.ownDeliveryId = ownDeliveryId;
    report.ownRetryBefore = await waitFor(
      "the own-model startup retry",
      () => agents.deliveryStartWait(ownDeliveryId)?.retryAt ?? undefined,
    );
    assert.equal(await readFile(codexLog, "utf8"), "thread/start\n");
    await writeFile(codexLog, "");
    agents.holdRoutines();
    const routine = createRoutine("Startup POST");
    routineStore.advanceTrigger(routine.id, routine.trigger.id, new Date().toISOString());
    agents.releaseRoutines();
    const run = await waitFor("the scheduled startup run", () =>
      agents.listRoutineRuns({ agentId: starting.id, routineId: routine.id }).find((run) => run.deliveryId),
    );
    assert.equal(run.kind, "scheduled");
    assert.ok(run.deliveryId);
    const deliveryId = run.deliveryId;
    const task = agents.listTasks(starting.id).tasks.find((task) => task.routineId === routine.id);
    assert.ok(task);
    await waitFor("Codex to receive the thread start", () => readFileSync(codexLog, "utf8").includes("thread/start\n"));
    assert.equal(mailbox.getDelivery(deliveryId)?.delivery.status, "starting");
    assert.deepEqual(mailbox.laneQueuedIds(starting.id, null), []);
    const logStart = drainLog.length;
    const response = await post(starting.id, startupToken);
    report.startupPostStatus = response.status;
    assert.equal(response.status, 200, JSON.stringify(response.body));
    assert.equal(agentStore.get(starting.id)?.provider, "codex");
    assert.equal(agentStore.get(starting.id)?.pendingRuntime?.provider, "antigravity");
    try {
      await waitFor(
        "the original threaded delivery after Codex startup times out",
        () => mailbox.getDelivery(deliveryId)?.delivery.status === "completed",
      );
    } finally {
      report.startupAfter = mailbox.getDelivery(deliveryId)?.delivery.status;
      report.startupProviderAfter = agentStore.get(starting.id)?.provider;
      report.startupChoiceAfter = agentStore.get(starting.id)?.pendingRuntime?.provider;
      report.startupRestored = drainLog
        .slice(logStart)
        .some(
          (line) =>
            line.includes("A routine run waits for its provider to open a session.") &&
            line.includes(starting.id) &&
            line.includes("thread/start"),
        );
    }
    assert.equal(report.startupRestored, true);
    assert.equal(report.startupProviderAfter, "antigravity");
    assert.equal(report.startupChoiceAfter, undefined);
    assert.equal(mailbox.laneIdForDelivery(deliveryId), task.id);
    assert.equal(agents.listTasks(starting.id).tasks.find((item) => item.id === task.id)?.threadId, task.threadId);
    const conversation = current().database.readConversation(starting.id, task.threadId);
    assert.equal(conversation.messages.filter((message) => message.text === "Done.").length, 1);
    report.ownDeliveryAfter = mailbox.getDelivery(ownDeliveryId)?.delivery.status;
    report.ownRetryAfter = agents.deliveryStartWait(ownDeliveryId)?.retryAt ?? null;
    assert.equal(report.ownRetryAfter, report.ownRetryBefore, "The own-model run must keep its retry deadline.");
    assert.equal(report.ownDeliveryAfter, "queued");
    assert.deepEqual(
      agents.listRoutineRuns({ agentId: starting.id, routineId: own.id }).map((run) => run.deliveryId),
      [ownDeliveryId],
    );
    assert.equal(await readFile(codexLog, "utf8"), "thread/start\n");
  });

  await scenario(async () => {
    await stopHost();
    await writeFile(codexSignOut, "");
    host = await startHost(join(root, "signed-out-user-data"));
    const { agents, agentStore, mailbox } = host;
    await runCauseEffect(agents.initialize());
    await runCauseEffect(agents.refreshProvider("antigravity"));
    const token = await login();
    const agent = await runCauseEffect(
      agentStore.createAgent({ name: "Signed out", description: "", avatarSeed: "signed-out", avatarHue: null }),
    );
    assert.equal(agent.provider, "codex");
    assert.equal(agents.getStatus().providers?.find((provider) => provider.id === "codex")?.state, "sign-in-required");
    const receipt = await runCauseEffect(
      mailbox.enqueue({ sender: { kind: "user" }, recipientAgentIds: [agent.id], text: "Cancel this message." }),
    );
    const delivery = receipt.deliveries[0];
    assert.ok(delivery);
    await runCauseEffect(mailbox.markStarting(delivery.id));
    report.signedOutPostStatus = (await post(agent.id, token)).status;
    assert.equal(report.signedOutPostStatus, 200);
    assert.equal(agentStore.get(agent.id)?.pendingRuntime?.provider, "antigravity");
    await runCauseEffect(mailbox.restoreQueued(delivery.id));
    await runCauseEffect(agents.cancelQueuedMessage(agent.id, delivery.id));
    assert.equal(mailbox.hasUnfinishedDelivery(agent.id), false);

    report.signedOutProviderAfter = await waitFor("the signed-out agent to switch with an empty queue", () => {
      const current = agentStore.get(agent.id);
      return current?.provider === "antigravity" && !current.pendingRuntime && current.provider;
    });
  });

  await stopHost();
  const prompts = (await readFile(promptLog, "utf8")).split("\n");
  const countPrompts = (label: string) => prompts.filter((line) => line === label).length;
  report.promptCount = countPrompts("Blocked");
  report.threadedPromptCounts = threadedLabels.map(countPrompts);
  report.pendingPromptCount = countPrompts("Pending");
  report.plainPostPromptCount = countPrompts("Plain POST");
  report.mixedPromptCount = countPrompts("Mixed");
  report.startupPromptCount = countPrompts("Startup POST");
  assert.deepEqual(scenarioFailures, []);
  assert.equal(report.promptCount, 1);
  assert.equal(countPrompts("Local switch"), 1);
  assert.equal(countPrompts("Thread POST"), 1);
  assert.deepEqual(report.threadedPromptCounts, [1, 1]);
  assert.equal(report.pendingPromptCount, 1);
  assert.equal(report.plainPostPromptCount, 1);
  assert.equal(report.mixedPromptCount, 0);
  assert.equal(report.startupPromptCount, 1);
  report.passed = true;
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.stack : String(error)}\n`);
  process.exitCode = 1;
} finally {
  await stopHost();
  closeDrainLog();
  await mkdir(OUT, { recursive: true });
  const result = `${JSON.stringify(report, null, 2)}\n`;
  await writeFile(join(OUT, "report.json"), result);
  process.stdout.write(result);
}
