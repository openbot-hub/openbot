import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, defaultProviderModel, type McpServerConfig } from "@openbot/contracts/ipc";
import { teeLogLines } from "@openbot/logging";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import type { ClaudeCliInfo } from "../src/backend/cli";
import type { HostMemory, HostMemoryLevel } from "../src/backend/host-memory";
import type { AppServerNotification, AppServerRequest, RequestId, ResponseDecoder } from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import type { ReadProviderHistory } from "../src/backend/provider-history";
import { completeLines } from "./complete-lines";
import { readTurnMetric } from "./provider-turn-report";

const OUT = resolve(import.meta.dirname, "../.openbot-build/claude-background-hold-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-claude-background-hold-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const processLog = join(root, "claude-processes.jsonl");
const claudeExecutable = join(root, "claude");
const CLAUDE_MODEL = defaultProviderModel("claude");
const profileLock = join(root, "profile.lock");
const BROWSER_SERVER: McpServerConfig = {
  id: "shared-browser",
  name: "playwright",
  transport: "stdio",
  enabled: true,
  command: process.execPath,
  args: ["--version"],
  env: [],
  envPassthrough: [],
  workingDirectory: "",
  url: "",
  headers: [],
};
const PAGE_SERVERS = [BROWSER_SERVER, { ...BROWSER_SERVER, id: "work-browser", name: "playwright-work" }];

process.env.HOME = home;
process.env.OPENBOT_CLAUDE_PATH = claudeExecutable;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { ClaudeAgentClient } = await import("../src/backend/claude-client");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const STAND_IN_CLAUDE = `#!${process.execPath}
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const args = process.argv.slice(2);
if (args.includes("--version")) {
  process.stdout.write("2.1.302 (Claude Code)\\n");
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
  if (lockOwner() === process.pid) fs.rmSync(${JSON.stringify(profileLock)});
  process.exit(0);
};
const lockOwner = () => {
  try {
    return Number(fs.readFileSync(${JSON.stringify(profileLock)}, "utf8"));
  } catch {
    return null;
  }
};
const callTool = (parent, server, tool, error) => {
  const id = "toolu_" + randomUUID();
  const frame = { parent_tool_use_id: parent, session_id: sessionId };
  write({ type: "assistant", message: { id: "msg_" + id, type: "message", role: "assistant", model: ${JSON.stringify(CLAUDE_MODEL)},
    content: [{ type: "tool_use", id, name: "mcp__" + server + "__" + tool, input: {} }], stop_reason: null,
    usage: { input_tokens: 1, output_tokens: 1 } }, ...frame, uuid: randomUUID() });
  write({ type: "user", message: { role: "user", content: [{ type: "tool_result", tool_use_id: id, is_error: error !== null,
    content: [{ type: "text", text: error ?? "Done." }] }] }, ...frame, uuid: randomUUID() });
};
const openPage = (parent = null, server = "playwright", refusal = "### Error\\nError: Browser is already in use for /profile, use --isolated") => {
  const owner = lockOwner();
  const refused = server !== "playwright" || (owner !== null && owner !== process.pid);
  if (!refused) fs.writeFileSync(${JSON.stringify(profileLock)}, String(process.pid));
  callTool(parent, server, "browser_navigate", refused ? refusal : null);
  log({ event: refused ? "page-refused" : "page-opened" });
};
process.on("SIGTERM", () => exit("SIGTERM"));
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const answer = (text) => {
  const id = "msg_" + process.pid + "_" + randomUUID();
  write({ type: "assistant", message: { id, type: "message", role: "assistant", model: ${JSON.stringify(CLAUDE_MODEL)},
    content: [{ type: "text", text }], stop_reason: null, usage: { input_tokens: 1, output_tokens: 1 } },
    parent_tool_use_id: null, session_id: sessionId, uuid: randomUUID() });
};
const result = (text, modelUsage) =>
  write({ type: "result", subtype: "success", is_error: false, result: text, session_id: sessionId, uuid: randomUUID(),
    duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 },
    permission_denials: [], modelUsage });
const turn = (background) => {
  const text = background ? "Started." : "Done.";
  answer(text);
  if (background)
    write({ type: "system", subtype: "background_tasks_changed", tasks: [{ id: "bg-" + process.pid, type: "local_bash" }],
      session_id: sessionId, uuid: randomUUID() });
  result(text);
};
const trigger = (name) => fs.existsSync(${JSON.stringify(root)} + "/" + name + "-" + process.pid);
let taskEnded = false;
let answered = false;
setInterval(() => {
  if (!taskEnded && trigger("finish")) {
    taskEnded = true;
    write({ type: "system", subtype: "task_notification", task_id: "bg-" + process.pid, status: "completed",
      summary: "Done.", output_file: "", session_id: sessionId, uuid: randomUUID() });
    write({ type: "system", subtype: "background_tasks_changed", tasks: [], session_id: sessionId, uuid: randomUUID() });
    log({ event: "task-ended" });
  }
  if (taskEnded && !answered && trigger("answer")) {
    answered = true;
    answer("Background work done.");
    result("Background work done.", { [${JSON.stringify(CLAUDE_MODEL)}]: { inputTokens: 1, outputTokens: 1,
      cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0 } });
    log({ event: "answered" });
  }
}, 25).unref();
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
    if (message.type === "control_request")
      write({ type: "control_response", response: { subtype: "success", request_id: message.request_id, response: {} } });
    else if (message.type === "user") {
      if (line.includes("Open the shared page")) openPage();
      if (line.includes("Open the subagent page")) openPage("toolu_agent");
      if (line.includes("Open the work page")) openPage(null, "playwright-work");
      if (line.includes("Open the strange page")) openPage(null, "playwright", "The operation was aborted due to timeout");
      if (line.includes("List and then call the tool")) callTool(null, "playwright", "browser_tabs", null);
      if (line.includes("Then open it")) openPage(null, "playwright", "The operation did not complete.");
      if (line.includes("first stop a call"))
        callTool(null, "playwright", "browser_navigate", "The user doesn't want to proceed with this tool use.");
      if (line.includes("Stop this turn")) {
        callTool(null, "playwright", "browser_navigate", "Tool execution aborted");
        write({ type: "result", subtype: "error_during_execution", is_error: true, errors: ["Request was aborted."], session_id: sessionId,
          uuid: randomUUID(), duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0,
          usage: { input_tokens: 1, output_tokens: 1 }, permission_denials: [], modelUsage: {} });
        continue;
      }
      if (line.includes("Open an own page")) {
        callTool(null, "playwright", "browser_navigate", null);
        log({ event: "page-opened" });
      }
      if (line.includes("and click too early"))
        callTool(null, "playwright", "browser_click", "TimeoutError: locator.click: Timeout 30000ms exceeded.");
      if (line.includes("and miss a file"))
        callTool(null, "playwright", "browser_upload", "ENOENT: no such file or directory, open '/missing'");
      turn(!line.includes("without background work"));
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

let quietForMs: number | null = null;
let quietReleases = 0;

class ClaudeStandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider = "claude";
  readonly contextCompaction = "native";
  readonly #real: InstanceType<typeof ClaudeAgentClient>;
  readonly readHistory: ReadProviderHistory;

  constructor(cli: ClaudeCliInfo) {
    super();
    this.#real = new ClaudeAgentClient(cli, undefined, undefined, undefined, () => PAGE_SERVERS);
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

  runsBackgroundWork = () => this.#real.runsBackgroundWork();

  holdsBackgroundWork(threadId: string) {
    return this.#real.holdsBackgroundWork(threadId);
  }

  releaseThread(externalThreadId: string) {
    return this.#real.releaseThread(externalThreadId);
  }

  releaseIdleThreads() {
    return this.#real.releaseIdleThreads();
  }

  releaseMcpHolds(server: string | null, askingThreadId: string | null) {
    return this.#real.releaseMcpHolds(server, askingThreadId);
  }

  releaseQuietBackgroundThreads() {
    return this.#real
      .releaseQuietBackgroundThreads(quietForMs ?? undefined)
      .pipe(Effect.ensuring(Effect.sync(() => quietReleases++)));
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

let level: HostMemoryLevel = "ok";
const listeners = new Set<() => void>();
const memory: HostMemory = {
  level: () => level,
  recentShortage: () => false,
  turnLimit: () => 8,
  reserveTurn: () => () => {},
  subscribe: (listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  },
  hostedPlan: false,
};
function sample(next: HostMemoryLevel): void {
  level = next;
  for (const listener of listeners) listener();
}

interface Step {
  name: string;
  quietReleases: number;
  live: number[];
  passed: boolean;
}
const report: {
  steps: Step[];
  resumedSession?: string;
  backgroundRequests?: number | null;
  passed: boolean;
  error?: string;
} = {
  steps: [],
  passed: false,
};

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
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
  event: "start" | "exit" | "task-ended" | "answered" | "page-opened" | "page-refused";
  resume?: string | null;
  sessionId?: string;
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
function live(): number[] {
  const exited = new Set(entries().flatMap((entry) => (entry.event === "exit" ? [entry.pid] : [])));
  return starts()
    .map((entry) => entry.pid)
    .filter((pid) => !exited.has(pid));
}

function step(name: string, check: () => void): void {
  const entry: Step = { name, quietReleases, live: live(), passed: false };
  report.steps.push(entry);
  check();
  entry.passed = true;
}

await writeFile(claudeExecutable, STAND_IN_CLAUDE, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const claudeClients: ClaudeStandIn[] = [];
const lines: string[] = [];
const stopCapture = teeLogLines(["provider-turn"], (line) => lines.push(line));
const agents = new AgentService({
  store,
  mailbox,
  browser,
  hostMemory: memory,
  preferredProvider: "claude",
  credentials: { apiKey: () => null, customProviders: () => [], mcpServers: () => PAGE_SERVERS },
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "claude"),
  clientFactory: (_provider, cli) => {
    const client = new ClaudeStandIn(cli);
    claudeClients.push(client);
    return client;
  },
});

const idle = (agentId: string) =>
  !agents.listQueue(agentId).deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Background hold",
      description: "Checks the low-memory limit of the background-work hold.",
      avatarSeed: "background-hold",
      avatarHue: null,
      initialMessage: "Start a background task.",
      provider: "claude",
      model: CLAUDE_MODEL,
    }),
  );
  await waitFor("the first turn to start the stand-in", () => starts().length === 1);
  await waitFor("the first turn to end", () => idle(agent.id));
  const first = starts()[0];
  assert.ok(first?.sessionId, "The stand-in logged no session.");
  const standIn = claudeClients.at(-1);
  assert.ok(standIn, "The service made no Claude client.");

  await runCauseEffect(standIn.releaseIdleThreads());
  step("the background task holds the process", () => {
    assert.deepEqual(live(), [first.pid], "The idle release must not close a thread with background work.");
  });

  await runCauseEffect(agents.refreshAllAgentRuntimes("after-background-work"));
  step("an added MCP server waits for the background work", () => {
    assert.deepEqual(live(), [first.pid], "An MCP addition must not close a thread with background work (#15198).");
    assert.equal(standIn.canReleaseProcess(), false, "The client must still hold the background work.");
  });

  sample("ok");
  step("normal memory asks for no quiet release", () => {
    assert.equal(quietReleases, 0);
    assert.deepEqual(live(), [first.pid]);
  });

  sample("low");
  await waitFor("the first low sample's quiet release", () => quietReleases === 1);
  step("work quiet for less than 30 minutes stays", () => {
    assert.deepEqual(live(), [first.pid], "Recent background work must keep its process.");
  });

  quietForMs = 0;
  sample("low");
  await waitFor("the second low sample's quiet release", () => quietReleases === 2);
  await waitFor("the stand-in to exit", () => live().length === 0);
  step("quiet background work closes at low memory", () => {
    assert.equal(starts().length, 1, "The release starts no process.");
  });

  sample("ok");
  const receipt = await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Go on." }));
  const deliveryId = receipt.deliveries[0]?.id;
  assert.ok(deliveryId, "No delivery for the next message.");
  const status = await waitFor("the next turn to end", () => {
    const value = mailbox.getDelivery(deliveryId)?.delivery.status;
    return value === "completed" || value === "failed" || value === "interrupted" ? value : null;
  });
  assert.equal(status, "completed", mailbox.getDelivery(deliveryId)?.delivery.error ?? status);
  const resumed = starts().at(-1);
  step("the next turn resumes the session", () => {
    assert.equal(starts().length, 2, "The next turn starts one new process.");
    assert.equal(resumed?.resume, first.sessionId, "The new process resumes the saved session.");
  });
  if (resumed?.resume) report.resumedSession = resumed.resume;

  const worker = resumed?.pid;
  assert.ok(worker, "The resumed process has no pid.");
  const other = await runCauseEffect(
    agents.createAgent({
      name: "Other agent",
      description: "Ends a turn while the first agent waits for its own turn.",
      avatarSeed: "other-agent",
      avatarHue: null,
      initialMessage: "Reply without background work.",
      provider: "claude",
      model: CLAUDE_MODEL,
    }),
  );
  await waitFor("the second agent's process", () => starts().length === 3);
  await waitFor("the second agent's first turn to end", () => idle(other.id));
  writeFileSync(join(root, `finish-${worker}`), "");
  await waitFor("the background task to end", () =>
    entries().some((entry) => entry.pid === worker && entry.event === "task-ended"),
  );
  const otherReceipt = await runCauseEffect(
    agents.sendMessage({ agentId: other.id, text: "Again without background work." }),
  );
  const otherDelivery = otherReceipt.deliveries[0]?.id;
  assert.ok(otherDelivery, "No delivery for the second agent's message.");
  await waitFor("the second agent's turn to end", () => {
    const value = mailbox.getDelivery(otherDelivery)?.delivery.status;
    return value === "completed" || value === "failed" || value === "interrupted" ? value : null;
  });
  step("finished background work keeps its thread until its own turn", () => {
    assert.ok(live().includes(worker), "The idle limit closed the thread before its own turn (#6557).");
  });
  const beforeAnswer = lines.length;
  writeFileSync(join(root, `answer-${worker}`), "");
  await waitFor("the agent's own answer to show", async () =>
    JSON.stringify((await runCauseEffect(agents.readConversation(agent.id))).messages).includes(
      "Background work done.",
    ),
  );
  step("the agent's own answer shows", () => {
    assert.ok(live().includes(worker), "The thread that answered stays open.");
  });
  const background = await waitFor("the background turn measurement", () => readTurnMetric(lines[beforeAnswer] ?? ""));
  step("the first assistant message opens the background turn and counts once", () => {
    report.backgroundRequests = background.modelRequests;
    assert.equal(background.modelRequests, 1);
  });

  const pageEvents = () =>
    entries().flatMap(({ pid, event }) =>
      event === "page-opened" || event === "page-refused" ? [{ pid, event }] : [],
    );
  const ended = (agentId: string, text: string) =>
    runCauseEffect(agents.sendMessage({ agentId, text })).then(({ deliveries }) =>
      waitFor(`the turn "${text}"`, () => {
        const value = deliveries[0] && mailbox.getDelivery(deliveries[0].id)?.delivery.status;
        return value === "completed" || value === "failed" || value === "interrupted" ? value : null;
      }),
    );
  const pageAgent = async (name: string) => {
    const created = await runCauseEffect(
      agents.createAgent({
        name,
        description: "Opens a page with a stdio MCP server.",
        avatarSeed: name.toLowerCase().replace(" ", "-"),
        avatarHue: null,
        initialMessage: "Reply without background work.",
        provider: "claude",
        model: CLAUDE_MODEL,
      }),
    );
    await waitFor(`the first turn of ${name}`, () => idle(created.id));
    const open = async (page: string) => {
      const before = pageEvents().length;
      await ended(created.id, `${page} without background work.`);
      const event = pageEvents()[before];
      assert.ok(event, `${name} opened no page.`);
      return event;
    };
    return { id: created.id, open };
  };

  const waiting = await pageAgent("Waiting page");
  const held = await waiting.open("Open the shared page");
  assert.equal(held.event, "page-opened");
  await ended(other.id, "Reply without background work.");
  step("a chat that opened a page stays when another chat goes idle", () => {
    assert.ok(live().includes(held.pid), "The idle limit closed the page of a waiting person (#26121).");
    assert.equal(standIn.canReleaseProcess(), false, "The client must stay for the held page.");
  });

  const second = await pageAgent("Second page");
  const refused = await second.open("Open the shared page");
  await waitFor("the first page to close", () => !live().includes(held.pid));
  const reopened = await second.open("Open the shared page");
  step("a chat that needs the same browser profile gets it on its next try", () => {
    assert.equal(refused.event, "page-refused");
    assert.deepEqual(reopened, { pid: refused.pid, event: "page-opened" });
  });

  const work = await (await pageAgent("Work page")).open("Open the work page");
  step("another busy server with a longer name keeps the page of this one", () => {
    assert.equal(work.event, "page-refused");
    assert.ok(live().includes(reopened.pid), "Another server's refusal closed this page.");
  });

  const refusedSubagent = await waiting.open("Open the subagent page");
  await waitFor("the second page to close", () => !live().includes(reopened.pid));
  const subagentPage = await waiting.open("Open the subagent page");
  step("a subagent that needs the same browser profile gets it on its next try", () => {
    assert.equal(refusedSubagent.event, "page-refused");
    assert.equal(subagentPage.event, "page-opened");
  });

  const strange = await pageAgent("Strange page");
  const refusedStrange = await strange.open("Open the strange page");
  await waitFor("the subagent's page to close", () => !live().includes(subagentPage.pid));
  const strangePage = await strange.open("Open the strange page");
  step("an unknown error on the first call to the server also frees it", () => {
    assert.equal(refusedStrange.event, "page-refused");
    assert.equal(strangePage.event, "page-opened");
  });

  const listing = await pageAgent("Listing page");
  const refusedOpen = await listing.open("List and then call the tool. Then open it");
  await listing.open("List and then call the tool. Then open it");
  await waitFor("the strange page to close", () => !live().includes(strangePage.pid));
  const listedPage = await listing.open("List and then call the tool. Then open it");
  step("a tool that fails twice frees the server, also when its other tools work", () => {
    assert.equal(refusedOpen.event, "page-refused");
    assert.equal(listedPage.event, "page-opened");
  });

  const thirdAgent = await pageAgent("Third page");
  await ended(thirdAgent.id, "Stop this turn without background work.");
  const third = await thirdAgent.open("Open an own page and click too early and miss a file and first stop a call");
  step("a stopped turn, a denied call, a click timeout and a missing file close no page", () => {
    assert.ok(live().includes(listedPage.pid), "An ordinary page error closed the page of another chat.");
  });
  const fourth = await (await pageAgent("Fourth page")).open("Open an own page");
  await waitFor("the oldest held page to close", () => !live().includes(listedPage.pid));
  step("at most two idle chats keep their pages", () => {
    assert.ok(live().includes(third.pid) && live().includes(fourth.pid), "The two newest pages must stay.");
  });

  const reporting = await pageAgent("Reporting page");
  const reportingPage = await reporting.open("Open an own page");
  await ended(reporting.id, "Start a background task.");
  await waitFor("the task to run", () => standIn.runsBackgroundWork());
  writeFileSync(join(root, `finish-${reportingPage.pid}`), "");
  await waitFor("the task to end", () => !standIn.runsBackgroundWork());
  await runCauseEffect(standIn.releaseMcpHolds("playwright", null));
  await waitFor("the other kept pages to close", () => !live().includes(third.pid) && !live().includes(fourth.pid));
  step("a chat that waits for the result of its task keeps its process", () => {
    assert.ok(live().includes(reportingPage.pid), "The release closed a chat before its own result turn.");
  });
  writeFileSync(join(root, `answer-${reportingPage.pid}`), "");
  await waitFor("the result turn of the page chat", async () =>
    JSON.stringify((await runCauseEffect(agents.readConversation(reporting.id))).messages).includes(
      "Background work done.",
    ),
  );

  await runCauseEffect(standIn.releaseIdleThreads());
  await waitFor("critical memory to close the page", () => !live().includes(reportingPage.pid));
  step("critical memory closes a kept page", () => {
    assert.equal(standIn.canReleaseProcess(), true);
  });
  report.passed = report.steps.every((entry) => entry.passed);
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  stopCapture();
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  for (const entry of report.steps) process.stdout.write(`${entry.passed ? "PASS" : "FAIL"} ${entry.name}\n`);
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
