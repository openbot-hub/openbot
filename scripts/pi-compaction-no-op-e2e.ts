import { EventEmitter } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type AgentContextState } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Deferred, Effect } from "effect";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import type { AgentCliInfo } from "../src/backend/cli";
import type { AppServerNotification, AppServerRequest, RequestId, ResponseDecoder } from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import {
  idleAgentBrowser,
  installFakeAgent,
  readJsonl,
  waitForProvider,
  writeProviderReport,
} from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/pi-compaction-no-op-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-pi-compaction-no-op-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const piDirectory = join(root, "pi-agent");
const executable = join(root, "bin", "pi");
const logPath = join(root, "pi.jsonl");
const MODEL = "openrouter/fake/no-op";
const CONTEXT_WINDOW = 1_000_000;
const SUMMED_TOKENS = 1_500_000;
const FULL_TOKENS = 900_000;

process.env.HOME = home;
process.env.OPENBOT_PI_PATH = executable;
process.env.PI_CODING_AGENT_DIR = piDirectory;
mkdirSync(home, { recursive: true });
mkdirSync(piDirectory, { recursive: true });
writeFileSync(join(piDirectory, "auth.json"), JSON.stringify({ openrouter: { type: "api_key", key: "fake" } }));
await installFakeAgent(executable, "pi-compaction-no-op", { FAKE_LOG: logPath, FAKE_DIR: root });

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

let holdsCompactions = false;
let sessionSwitch: { started: boolean; ended: boolean; release: Deferred.Deferred<void> } | null = null;

class PiStandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider = "pi";
  get contextCompaction(): "request" | "handoff" {
    return sessionSwitch ? "handoff" : "request";
  }
  readonly #real: AgentClient;

  constructor(cli: AgentCliInfo) {
    super();
    this.#real = requireProviderDriver("pi").createClient(cli, 10_000, {
      apiKey: () => null,
      customProviders: () => [],
      mcpServers: () => [],
      promptCacheTtl: () => "1h",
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

  promptCacheTtlMs(externalThreadId: string) {
    return this.#real.promptCacheTtlMs?.(externalThreadId) ?? null;
  }

  request<T>(method: string, params: unknown, decoder: ResponseDecoder<T>, timeoutMs?: number) {
    if (method === "thread/compact/start" && holdsCompactions) return Effect.never;
    const switching = sessionSwitch;
    if (method === "thread/start" && switching && !switching.started) {
      switching.started = true;
      return Deferred.await(switching.release).pipe(
        Effect.andThen(this.#real.request(method, params, decoder, timeoutMs)),
        Effect.tap(() => Effect.sync(() => (switching.ended = true))),
      );
    }
    switch (method) {
      case "account/read":
        return providerSync(() => decoder({ account: { type: "pi", email: null } }));
      case "account/rateLimits/read":
        return providerSync(() => decoder({ rateLimits: null, rateLimitsByLimitId: null }));
      case "model/list":
        return providerSync(() => decoder({ data: [{ model: MODEL, displayName: "Fake no-op" }] }));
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

interface AgentError {
  agentId: string | null;
  code: string;
  message: string;
}

const report: {
  summedUsage?: {
    compactCommands: number;
    manualCompactions: string[];
    errors: AgentError[];
    shownUsedTokens: number | null;
  };
  fullUsage?: { compactCommands: number; errors: AgentError[] };
  deleteDuringSessionSwitch?: { endedBeforeDelete: boolean; error: string | null; errors: AgentError[] };
  deleteDuringCompaction?: { queuedBehindIt: number; error: string | null; durationMs: number };
  passed: boolean;
  failures: string[];
  error?: string;
} = { passed: false, failures: [] };

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  preferredProvider: "pi",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "pi"),
  clientFactory: (_provider, cli) => new PiStandIn(cli),
  cacheExpiryCompaction: () => false,
});
const errors: AgentError[] = [];
agents.on("event", (event) => {
  if (event.type === "error") errors.push({ agentId: event.agentId ?? null, code: event.code, message: event.message });
});
const idle = (agentId: string) =>
  !agents.listQueue(agentId).deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));
const contextState = (agentId: string): AgentContextState | undefined =>
  agents.getRuntimeSnapshot().contextStates?.find((state) => state.agentId === agentId);
const logged = async (event: string) =>
  (await readJsonl<{ event: string }>(logPath)).filter((entry) => entry.event === event).length;
const setContextTokens = (tokens: number) => writeFileSync(join(root, "context-tokens"), String(tokens));

async function createAgent(name: string) {
  const prompts = await logged("prompt");
  const agent = await runCauseEffect(
    agents.createAgent({
      name,
      description: "Checks a Pi compaction with nothing to compact.",
      avatarSeed: name.toLowerCase(),
      avatarHue: null,
      initialMessage: "First message.",
      provider: "pi",
      model: MODEL,
    }),
  );
  await waitForProvider(`the first turn of ${name} to end`, async () => (await logged("prompt")) > prompts);
  await waitForProvider(
    `${name} to be idle`,
    () => idle(agent.id) && contextState(agent.id)?.compaction?.status !== "running",
  );
  return agent;
}

async function compactByHand(agentId: string, previous: string | null): Promise<string> {
  await runCauseEffect(agents.compactAgentContext(agentId));
  const compaction = await waitForProvider("the compaction to end", () => {
    const current = contextState(agentId)?.compaction;
    return current && current.id !== previous && current.status !== "running" ? current : null;
  });
  return compaction.status;
}

try {
  await runCauseEffect(agents.initialize());

  setContextTokens(SUMMED_TOKENS);
  const gateway = await createAgent("Gateway");
  const secondPrompts = await logged("prompt");
  await runCauseEffect(agents.sendMessage({ agentId: gateway.id, text: "Second message." }));
  await waitForProvider("the second turn to start", async () => (await logged("prompt")) > secondPrompts);
  await waitForProvider("the second turn to end", () => idle(gateway.id));
  const automaticCompactions = await logged("compact");
  const manualCompactions: string[] = [];
  for (let attempt = 0; attempt < 2; attempt += 1) {
    manualCompactions.push(await compactByHand(gateway.id, contextState(gateway.id)?.compaction?.id ?? null));
  }
  const gatewayErrors = errors.filter((error) => error.agentId === gateway.id);
  report.summedUsage = {
    compactCommands: await logged("compact"),
    manualCompactions,
    errors: gatewayErrors,
    shownUsedTokens: contextState(gateway.id)?.usage?.usedTokens ?? null,
  };
  if (automaticCompactions !== 0)
    report.failures.push(`Usage above the window started ${automaticCompactions} automatic compactions.`);
  if (manualCompactions.some((status) => status !== "completed"))
    report.failures.push(`Compactions with nothing to compact ended as ${manualCompactions.join(", ")}.`);
  if (gatewayErrors.length > 0)
    report.failures.push(`Usage above the window gave errors: ${gatewayErrors.map((error) => error.code).join(", ")}.`);
  if ((report.summedUsage.shownUsedTokens ?? 0) > CONTEXT_WINDOW)
    report.failures.push(`The context meter shows ${report.summedUsage.shownUsedTokens} tokens of ${CONTEXT_WINDOW}.`);

  setContextTokens(FULL_TOKENS);
  const compactsBefore = await logged("compact");
  const local = await createAgent("Local");
  const windowMessage = sourceText("error.provider.opencodeContextTooSmall");
  await waitForProvider("the context window message", () =>
    errors.some((error) => error.agentId === local.id && error.message === windowMessage),
  );
  report.fullUsage = {
    compactCommands: (await logged("compact")) - compactsBefore,
    errors: errors.filter((error) => error.agentId === local.id),
  };
  if (report.fullUsage.compactCommands !== 1)
    report.failures.push(`A full session got ${report.fullUsage.compactCommands} compact commands, not 1.`);

  setContextTokens(1_000);
  const doomed = await createAgent("Doomed");
  setContextTokens(FULL_TOKENS);
  holdsCompactions = true;
  await runCauseEffect(agents.sendMessage({ agentId: doomed.id, text: "Fill the context." }));
  await waitForProvider("the held compaction to run", () => contextState(doomed.id)?.compaction?.status === "running");
  await runCauseEffect(agents.sendMessage({ agentId: doomed.id, text: "Wait behind it." }));
  const queuedBehindIt = agents
    .listQueue(doomed.id)
    .deliveries.filter((delivery) => delivery.status === "queued").length;
  const deleteStarted = Date.now();
  const deleteError = await runCauseEffect(agents.deleteAgent(doomed.id, "delete", true)).then(
    () => null,
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
  report.deleteDuringCompaction = { queuedBehindIt, error: deleteError, durationMs: Date.now() - deleteStarted };
  if (deleteError !== null || agents.listAgents().some((agent) => agent.id === doomed.id))
    report.failures.push(`A delete during a compaction failed: ${deleteError}`);
  if (queuedBehindIt !== 1) report.failures.push(`${queuedBehindIt} messages waited behind the compaction, not 1.`);

  holdsCompactions = false;
  setContextTokens(1_000);
  const switcher = await createAgent("Switcher");
  const switching = { started: false, ended: false, release: Deferred.makeUnsafe<void>() };
  sessionSwitch = switching;
  const compacting = runCauseEffect(agents.compactAgentContext(switcher.id)).catch(() => {});
  await waitForProvider("the new session to start", () => switching.started);
  let endedBeforeDelete = false;
  const switchDelete = runCauseEffect(agents.deleteAgent(switcher.id, "delete", true)).then(
    () => {
      endedBeforeDelete = switching.ended;
      return null;
    },
    (error: unknown) => (error instanceof Error ? error.message : String(error)),
  );
  await Promise.race([switchDelete, new Promise((done) => setTimeout(done, 1_000))]);
  Deferred.doneUnsafe(switching.release, Effect.void);
  const switchError = await switchDelete;
  await compacting;
  sessionSwitch = null;
  report.deleteDuringSessionSwitch = {
    endedBeforeDelete,
    error: switchError,
    errors: errors.filter((error) => error.agentId === switcher.id),
  };
  if (switchError !== null || !endedBeforeDelete || report.deleteDuringSessionSwitch.errors.length > 0)
    report.failures.push("A delete did not wait for a session switch.");

  report.passed = report.failures.length === 0;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  await rm(root, { recursive: true, force: true });
  process.stdout.write(await writeProviderReport(OUT, report));
  if (!report.passed) process.exitCode = 1;
}
