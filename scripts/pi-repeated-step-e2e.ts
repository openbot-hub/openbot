import { EventEmitter } from "node:events";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, agentProviderDescriptor } from "@openbot/contracts/ipc";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import type { AgentCliInfo } from "../src/backend/cli";
import type { AppServerNotification, AppServerRequest, RequestId, ResponseDecoder } from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import { completeLines } from "./complete-lines";
import { installFakeAgent } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/pi-repeated-step-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-pi-repeated-step-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const piDirectory = join(root, "pi-agent");
const executable = join(root, "bin", "pi");
const logPath = join(root, "pi.jsonl");
const PROVIDER = "openrouter";
const MODEL = "fake/loop";
const DISPLAY_NAME = agentProviderDescriptor(PROVIDER).displayName;
const LOOP_STOPPED = sourceText("error.agent.toolLoopStopped", { provider: DISPLAY_NAME });
const STOP_NOTE = "you repeated the same step many times";
const STEP_CAP = 60;

process.env.HOME = home;
process.env.OPENBOT_PI_PATH = executable;
process.env.PI_CODING_AGENT_DIR = piDirectory;
mkdirSync(home, { recursive: true });
mkdirSync(piDirectory, { recursive: true });
await installFakeAgent(executable, "pi-repeated-step", { FAKE_LOG: logPath, FAKE_DIR: root });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { requireProviderDriver } = await import("../src/backend/provider-drivers");

interface ClientEvents {
  notification: [notification: AppServerNotification];
  request: [request: AppServerRequest];
  exit: [error: Error];
  diagnostic: [message: string, origin?: DiagnosticOrigin];
}

class OpenRouterStandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider = PROVIDER;
  readonly contextCompaction = "request";
  readonly #real: AgentClient;

  constructor(cli: AgentCliInfo) {
    super();
    this.#real = requireProviderDriver(PROVIDER).createClient(cli, 10_000, {
      apiKey: () => "fake-key",
      customProviders: () => [],
      mcpServers: () => [],
    });
    this.#real.on("notification", (notification) => this.emit("notification", notification));
    this.#real.on("request", (request) => this.emit("request", request));
    this.#real.on("diagnostic", (message) => this.emit("diagnostic", message));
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

  request<T>(method: string, params: unknown, decoder: ResponseDecoder<T>, timeoutMs?: number) {
    switch (method) {
      case "account/read":
        return providerSync(() => decoder({ account: { type: PROVIDER, email: null } }));
      case "account/rateLimits/read":
        return providerSync(() => decoder({ rateLimits: null, rateLimitsByLimitId: null }));
      case "model/list":
        return providerSync(() => decoder({ data: [{ model: MODEL, displayName: "Fake loop" }] }));
      default:
        return this.#real.request(method, params, decoder, timeoutMs);
    }
  }

  notify(method: string, params?: unknown): void {
    this.#real.notify(method, params);
  }

  respond(id: RequestId, result: unknown): void {
    this.#real.respond(id, result);
  }

  respondError(id: RequestId, error: Parameters<AgentClient["respondError"]>[1]): void {
    this.#real.respondError(id, error);
  }
}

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

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 30_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

interface CaseResult {
  status: string | null;
  errors: string[];
  steps: number | null;
  aborted: boolean | null;
  lastAnswer: string | null;
}

const report: {
  cases: Record<string, CaseResult>;
  stopNoteInNextPrompt: boolean;
  passed: boolean;
  failures: string[];
  error?: string;
} = { cases: {}, stopNoteInNextPrompt: false, passed: false, failures: [] };

interface FakeLogEntry {
  event: string;
  text: string | null;
  steps: number | null;
  aborted: boolean | null;
}

function fakeLogEntry(line: string): FakeLogEntry[] {
  const entry = JSON.parse(line);
  if (!isDynamicRecord(entry) || typeof entry.event !== "string") return [];
  return [
    {
      event: entry.event,
      text: typeof entry.text === "string" ? entry.text : null,
      steps: typeof entry.steps === "number" ? entry.steps : null,
      aborted: typeof entry.aborted === "boolean" ? entry.aborted : null,
    },
  ];
}

const fakeLog = (): FakeLogEntry[] =>
  existsSync(logPath) ? completeLines(readFileSync(logPath, "utf8")).filter(Boolean).flatMap(fakeLogEntry) : [];
const prompts = (): string[] =>
  fakeLog().flatMap((entry) => (entry.event === "prompt" && entry.text !== null ? [entry.text] : []));

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: PROVIDER,
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== PROVIDER),
  clientFactory: (_provider, cli) => new OpenRouterStandIn(cli),
  cacheExpiryCompaction: () => false,
});
const errors: { agentId: string | null; message: string }[] = [];
agents.on("event", (event) => {
  if (event.type === "error") errors.push({ agentId: event.agentId ?? null, message: event.message });
});
const idle = (agentId: string) =>
  !agents.listQueue(agentId).deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Loop",
      description: "Checks an OpenRouter turn that repeats the same failed step.",
      avatarSeed: "loop",
      avatarHue: null,
      initialMessage: "First message.",
      provider: PROVIDER,
      model: MODEL,
    }),
  );
  await waitFor("the first turn to end", () => prompts().length > 0 && idle(agent.id));
  const threadId = store.list().find((item) => item.id === agent.id)?.threadId;
  if (!threadId) throw new Error("The agent has no chat thread.");

  const runCase = async (text: string): Promise<CaseResult> => {
    const errorsBefore = errors.length;
    await runCauseEffect(agents.sendMessage({ agentId: agent.id, text }));
    const delivery = await waitFor(
      `the message "${text}" to settle`,
      () => {
        const found = agents.listQueue(agent.id).deliveries.find((item) => item.text === text);
        return found && ["completed", "failed", "interrupted", "cancelled"].includes(found.status) && idle(agent.id)
          ? found
          : null;
      },
      60_000,
    );
    const stopped = fakeLog().find((entry) => entry.event === "stopped" && entry.text === text);
    const shown = database.readConversationPage(agent.id, threadId, { type: "latest" }, 200).messages;
    const turnStart = shown.findLastIndex((message) => message.author === "user" && message.text === text);
    const answer = shown
      .slice(turnStart + 1)
      .findLast(
        (message) => message.author === "assistant" && message.itemType !== "commentary" && message.text.trim() !== "",
      );
    const result: CaseResult = {
      status: delivery.status,
      errors: errors
        .slice(errorsBefore)
        .filter((error) => error.agentId === agent.id)
        .map((error) => error.message),
      steps: stopped?.steps ?? null,
      aborted: stopped?.aborted ?? null,
      lastAnswer: answer?.text ?? null,
    };
    report.cases[text] = result;
    return result;
  };

  const loop = await runCase("SAME-NAMELESS-CALL");
  if (loop.status !== "failed")
    report.failures.push(`the same failed call: the message ended as ${loop.status}, not failed.`);
  if (loop.aborted !== true) report.failures.push("the same failed call: OpenBot did not abort the Pi turn.");
  if (loop.steps === null || loop.steps < 5 || loop.steps >= STEP_CAP)
    report.failures.push(`the same failed call: Pi ran ${loop.steps} steps, not 5 to ${STEP_CAP - 1}.`);
  if (JSON.stringify(loop.errors) !== JSON.stringify([LOOP_STOPPED]))
    report.failures.push(`the same failed call: errors ${JSON.stringify(loop.errors)}, not the loop stop text.`);

  const recovered = await runCase("PLAIN-AFTER-LOOP");
  if (recovered.status !== "completed" || recovered.lastAnswer !== "Done." || recovered.errors.length > 0)
    report.failures.push(`the next message: ${JSON.stringify(recovered)}.`);
  report.stopNoteInNextPrompt =
    prompts()
      .find((prompt) => prompt.includes("PLAIN-AFTER-LOOP"))
      ?.includes(STOP_NOTE) ?? false;
  if (!report.stopNoteInNextPrompt) report.failures.push("the next message: the prompt has no OpenBot stop note.");

  for (const text of ["DIFFERENT-FAILED-CALLS", "POLL-UNTIL-READY", "CHANGING-SCREENSHOTS"]) {
    const result = await runCase(text);
    if (
      result.status !== "completed" ||
      result.aborted !== false ||
      result.steps !== STEP_CAP ||
      result.errors.length > 0 ||
      result.lastAnswer !== "Done."
    )
      report.failures.push(`${text}: OpenBot stopped a turn that it must not stop: ${JSON.stringify(result)}.`);
  }
  report.passed = report.failures.length === 0;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.passed) process.exitCode = 1;
}
