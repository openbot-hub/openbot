import { EventEmitter } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type AgentEvent, defaultProviderModel } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import {
  type AppServerNotification,
  type AppServerRequest,
  getRecord,
  type RequestId,
  type ResponseDecoder,
} from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import { installFakeAgent } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/tool-preparing-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-tool-preparing-"));
const home = join(root, "home");
const claudeConfig = join(home, ".claude");
const projects = join(claudeConfig, "projects", "stand-in");
const piDirectory = join(root, "pi-agent");
const claudeExecutable = join(root, "bin", "claude");
const piExecutable = join(root, "bin", "pi");
const CLAUDE_MODEL = defaultProviderModel("claude");
const PI_MODEL = "fake/steps";
const PROVIDERS = [
  { provider: "claude", model: CLAUDE_MODEL },
  { provider: "openrouter", model: PI_MODEL },
] as const;
type CheckedProvider = (typeof PROVIDERS)[number]["provider"];

process.env.HOME = home;
process.env.CLAUDE_CONFIG_DIR = claudeConfig;
process.env.PI_CODING_AGENT_DIR = piDirectory;
process.env.OPENBOT_CLAUDE_PATH = claudeExecutable;
process.env.OPENBOT_PI_PATH = piExecutable;
for (const directory of [projects, piDirectory]) mkdirSync(directory, { recursive: true });
const releasePath = (provider: CheckedProvider) => join(root, `release-${provider}`);
await installFakeAgent(claudeExecutable, "claude-tool-preparing", {
  FAKE_PROJECTS: projects,
  FAKE_MODEL: CLAUDE_MODEL,
  FAKE_RELEASE: releasePath("claude"),
});
await installFakeAgent(piExecutable, "pi-tool-preparing", {
  FAKE_DIR: root,
  FAKE_RELEASE: releasePath("openrouter"),
});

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

const startedSteps: { provider: string; id: unknown }[] = [];

class StandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider: CheckedProvider;
  readonly contextCompaction?: NonNullable<AgentClient["contextCompaction"]>;
  readonly #model: string;
  readonly #real: AgentClient;

  constructor(provider: CheckedProvider, model: string, real: AgentClient) {
    super();
    this.provider = provider;
    this.#model = model;
    this.#real = real;
    if (real.contextCompaction) this.contextCompaction = real.contextCompaction;
    real.on("notification", (notification) => {
      if (notification.method === "item/started")
        startedSteps.push({ provider, id: getRecord(notification.params, "item")?.id });
      this.emit("notification", notification);
    });
    real.on("request", (request) => this.emit("request", request));
    real.on("diagnostic", (message) => this.emit("diagnostic", message));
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
        return providerSync(() => decoder({ account: { type: this.provider, email: null } }));
      case "account/rateLimits/read":
        return providerSync(() => decoder({ rateLimits: null, rateLimitsByLimitId: null }));
      case "model/list":
        return providerSync(() => decoder({ data: [{ model: this.#model, displayName: "Stand-in" }] }));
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

type Progress = Extract<AgentEvent, { type: "turn-progress" }>;

const report: {
  cases: Record<string, { whileWriting: Progress | null; details: string[]; status: string | null }>;
  dropped: Record<string, { afterDrop: Progress | null; status: string | null }>;
  passed: boolean;
  failures: string[];
  error?: string;
} = { cases: {}, dropped: {}, passed: false, failures: [] };

const database = new OpenBotDatabase(join(root, "user-data"));
const store = new AgentStore(join(root, "user-data"), home, database);
const mailbox = new MailboxStore(join(root, "user-data"), store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "claude",
  offProviders: AGENT_PROVIDERS.filter((provider) => !PROVIDERS.some((checked) => checked.provider === provider)),
  clientFactory: (provider, cli) => {
    const checked = PROVIDERS.find((candidate) => candidate.provider === provider);
    if (!checked) throw new Error(`This check does not use ${provider}.`);
    const real = requireProviderDriver(checked.provider).createClient(cli, 10_000, {
      apiKey: () => "fake-key",
      customProviders: () => [],
      mcpServers: () => [],
    });
    return new StandIn(checked.provider, checked.model, real);
  },
  cacheExpiryCompaction: () => false,
});
const progress: Progress[] = [];
agents.on("event", (event) => {
  if (event.type === "turn-progress") progress.push(event);
});
const settled = (agentId: string, text: string) => {
  const delivery = agents.listQueue(agentId).deliveries.find((item) => item.text === text);
  return delivery && !["queued", "starting", "running"].includes(delivery.status) ? delivery : null;
};

try {
  await runCauseEffect(agents.initialize());
  await Promise.all(
    PROVIDERS.map(async ({ provider, model }) => {
      const agent = await runCauseEffect(
        agents.createAgent({
          name: `Writer ${provider}`,
          description: "Writes a long file.",
          avatarSeed: provider,
          avatarHue: null,
          initialMessage: "First message.",
          provider,
          model,
        }),
      );
      await waitFor(`the first ${provider} turn to end`, () => settled(agent.id, "First message."));
      const text = "LONG-WRITE";
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text }));
      const own = () => progress.filter((event) => event.agentId === agent.id);
      const writing = sourceText("status.agent.changesMaking");
      const whileWriting = await waitFor(
        `${provider} to show the file write`,
        () => own().find((event) => event.detail === writing),
        10_000,
      ).catch(() => null);
      const startedEarly = startedSteps.some((step) => step.provider === provider && step.id === "call_long");
      writeFileSync(releasePath(provider), "");
      const delivery = await waitFor(`the ${provider} message to settle`, () => settled(agent.id, text));
      const details = own().map((event) => event.detail);
      report.cases[provider] = { whileWriting, details, status: delivery.status };
      if (!whileWriting) report.failures.push(`${provider}: the file write is not shown while the agent writes it.`);
      if (whileWriting && whileWriting.running !== true)
        report.failures.push(`${provider}: the shown file write does not count as running.`);
      const started = own().findLast((event) => event.detail === writing);
      if (whileWriting?.activity !== started?.activity)
        report.failures.push(
          `${provider}: the activity changes from ${whileWriting?.activity} to ${started?.activity} at the start.`,
        );
      if (startedEarly) report.failures.push(`${provider}: the step started before the agent finished writing it.`);
      if (!startedSteps.some((step) => step.provider === provider && step.id === "call_long"))
        report.failures.push(`${provider}: the step never started.`);
      if (details.includes(sourceText("status.agent.commandRunningUnnamed")))
        report.failures.push(`${provider}: a quick command shows an extra line without its name.`);
      if (delivery.status !== "completed")
        report.failures.push(`${provider}: the message ended as ${delivery.status}.`);

      const before = progress.length;
      const dropping = () => progress.slice(before).filter((event) => event.agentId === agent.id);
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "DROPPED-WRITE" }));
      await waitFor(`${provider} to show the write that it drops`, () =>
        dropping().some((event) => event.detail === writing && event.running === true),
      );
      if (provider === "claude")
        await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Do something else." }));
      else writeFileSync(`${releasePath(provider)}-drop`, "");
      const afterDrop = await waitFor(
        `${provider} to stop showing the dropped write`,
        () => dropping().find((event) => event.detail !== writing),
        5_000,
      ).catch(() => null);
      writeFileSync(`${releasePath(provider)}-dropped`, "");
      const dropped = await waitFor(`the ${provider} dropped write to settle`, () =>
        settled(agent.id, "DROPPED-WRITE"),
      );
      report.dropped[provider] = { afterDrop, status: dropped.status };
      if (!afterDrop) report.failures.push(`${provider}: a dropped file write still shows.`);
      if (afterDrop?.running === true)
        report.failures.push(`${provider}: a dropped file write still counts as running.`);
      if (dropped.status !== "completed")
        report.failures.push(`${provider}: the message with the dropped write ended as ${dropped.status}.`);
    }),
  );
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
