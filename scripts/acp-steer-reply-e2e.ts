import { EventEmitter } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type AgentEvent, type ConversationMessage } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import type { AgentCliInfo } from "../src/backend/cli";
import type { AppServerNotification, AppServerRequest, RequestId, ResponseDecoder } from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import { installFakeAgent, readJsonl } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/acp-steer-reply-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-acp-steer-reply-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const executable = join(root, "bin", "opencode");
const fakeLog = join(root, "agent.jsonl");
const PROVIDER = "opencode";
const MODEL = "opencode/fake-free";
const STEERS = ["Why does it keep looping?"];
const NOTE_BEFORE_STEER = "Ready.";
const ANSWER = "done";

process.env.HOME = home;
process.env.OPENBOT_OPENCODE_PATH = executable;
mkdirSync(home, { recursive: true });
await installFakeAgent(executable, "opencode-steer", {
  FAKE_LOG: fakeLog,
  FAKE_REPLY_IDS: "1",
  FAKE_WORK_AFTER_STEER: "1",
  FAKE_STEERS_PER_TURN: String(STEERS.length),
});

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { requireProviderDriver } = await import("../src/backend/provider-drivers");
const { projectChatMessages } = await import("../apps/mobile/src/features/chat/model/chat-messages");

const DESKTOP_PROJECTION_MODULE = "../src/renderer/src/app-message-projection";
const DESKTOP_NARRATION_MODULE = "../src/renderer/src/features/conversation/narration-rows";

interface DesktopRow {
  kind: string;
  id: string;
  body: string;
}

interface DesktopProjectionModule {
  toAgentMessages(messages: readonly ConversationMessage[]): DesktopRow[];
}

interface DesktopNarrationModule {
  naturalThreadRows(
    messages: readonly DesktopRow[],
    provider: typeof PROVIDER,
    held: () => boolean,
    showAcpNotes: boolean,
  ): DesktopRow[];
}

const { toAgentMessages }: DesktopProjectionModule = await import(DESKTOP_PROJECTION_MODULE);
const { naturalThreadRows }: DesktopNarrationModule = await import(DESKTOP_NARRATION_MODULE);

interface ClientEvents {
  notification: [notification: AppServerNotification];
  request: [request: AppServerRequest];
  exit: [error: Error];
  diagnostic: [message: string, origin?: DiagnosticOrigin];
}

class OpenCodeStandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider = PROVIDER;
  readonly #real: AgentClient;

  constructor(cli: AgentCliInfo) {
    super();
    this.#real = requireProviderDriver(PROVIDER).createClient(cli, 10_000, {
      apiKey: () => null,
      customProviders: () => [],
      mcpServers: () => [],
    });
    this.#real.on("notification", (notification) => this.emit("notification", notification));
    this.#real.on("request", (request) => this.emit("request", request));
    this.#real.on("diagnostic", (message) => this.emit("diagnostic", message));
  }

  get contextCompaction(): NonNullable<AgentClient["contextCompaction"]> {
    return this.#real.contextCompaction ?? "unsupported";
  }

  get provisionalAnswers(): boolean {
    return this.#real.provisionalAnswers ?? false;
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
        return providerSync(() => decoder({ data: [{ model: MODEL, displayName: "Steer fake", steersTurns: true }] }));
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

async function waitForSteer(steer: string, timeoutMs = 30_000): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const entries = await readJsonl<{ event?: string; text?: string }>(fakeLog);
    if (entries.some((entry) => entry.event === "steering" && entry.text?.endsWith(steer))) return;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for the agent to get "${steer}".`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

interface Shown {
  phone: string[];
  desktop: string[];
}

const report: {
  stored: { id: string; author: string; itemType: string | null; steered: boolean; text: string }[];
  off: Shown | null;
  on: Shown | null;
  passed: boolean;
  failures: string[];
  error?: string;
} = { stored: [], off: null, on: null, passed: false, failures: [] };

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: PROVIDER,
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== PROVIDER),
  clientFactory: (_provider, cli) => new OpenCodeStandIn(cli),
  cacheExpiryCompaction: () => false,
});
const deliveries = (agentId: string) => agents.listQueue(agentId).deliveries;
const idle = (agentId: string) =>
  !deliveries(agentId).some((delivery) => ["queued", "starting", "running"].includes(delivery.status));

const phoneUpdates = (messages: ConversationMessage[], acpNotes: boolean | undefined) =>
  projectChatMessages(messages, null, null, {
    provider: () => PROVIDER,
    ...(acpNotes === undefined ? {} : { acpNotes }),
  }).flatMap((row) => (row.kind === "message" && row.progress === true ? [row.body] : []));

const desktopUpdates = (messages: ConversationMessage[], showAcpNotes: boolean) => {
  const plainIds = new Set(messages.filter((message) => message.itemType !== "commentary").map(({ id }) => id));
  return naturalThreadRows(toAgentMessages(messages), PROVIDER, () => false, showAcpNotes).flatMap((row) =>
    row.kind === "text" && !plainIds.has(row.id) ? [row.body] : [],
  );
};

function noteBeforeSteerShown(agentId: string): Promise<void> {
  return new Promise((done) => {
    const listen = (event: AgentEvent) => {
      if (event.type !== "conversation-delta" || event.agentId !== agentId || !event.messageId.endsWith(":assistant"))
        return;
      agents.off("event", listen);
      const shownAt = Date.parse(event.createdAt);
      const afterShown = () => {
        if (Date.now() > shownAt) done();
        else setTimeout(afterShown, 1);
      };
      afterShown();
    };
    agents.on("event", listen);
  });
}

const answersSteer = (text: string, steer: string) => text.startsWith("answer:") && text.endsWith(steer);

const sameShape = (shown: readonly string[], expected: readonly ((text: string) => boolean)[]) =>
  shown.length === expected.length && shown.every((text, index) => expected[index]?.(text) === true);

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Steer",
      description: "Checks that the reply to a message sent during a turn shows in the chat.",
      avatarSeed: "steer",
      avatarHue: null,
      initialMessage: "First message.",
      provider: PROVIDER,
      model: MODEL,
    }),
  );
  await waitFor("the first turn to end", () => idle(agent.id));
  const threadId = store.list().find((item) => item.id === agent.id)?.threadId;
  if (!threadId) throw new Error("The agent has no chat thread.");
  const noteShown = noteBeforeSteerShown(agent.id);
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "ask" }));
  await noteShown;
  for (const steer of STEERS) {
    await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: steer }));
    await waitForSteer(steer);
  }
  await waitFor("the turn to end", () => idle(agent.id));
  const page = database.readConversationPage(agent.id, threadId, { type: "latest" }, 200).messages;
  const ask = page.find((message) => message.author === "user" && message.text === "ask");
  const turn = page.filter((message) => message.turnId !== undefined && message.turnId === ask?.turnId);
  report.stored = turn.map((message) => ({
    id: message.id,
    author: message.author,
    itemType: message.itemType ?? null,
    steered: message.steered === true,
    text: message.text.slice(0, 120),
  }));
  if (turn.filter((message) => message.steered).length !== STEERS.length)
    report.failures.push("The turn did not store each message sent during it as a steer.");

  report.off = { phone: phoneUpdates(turn, undefined), desktop: desktopUpdates(turn, false) };
  report.on = { phone: phoneUpdates(turn, true), desktop: desktopUpdates(turn, true) };
  const replies = STEERS.map((steer) => (text: string) => answersSteer(text, steer));
  const allNotes = [(text: string) => text === NOTE_BEFORE_STEER, ...replies];
  if (!sameShape(report.off.phone, replies) || !sameShape(report.off.desktop, replies))
    report.failures.push(
      `With the switch off, the chat must show only the reply to each steer: ${JSON.stringify(report.off)}.`,
    );
  if (!sameShape(report.on.phone, allNotes) || !sameShape(report.on.desktop, allNotes))
    report.failures.push(`With the switch on, the chat must show each note once: ${JSON.stringify(report.on)}.`);
  for (const acpNotes of [false, true]) {
    const phoneAnswers = projectChatMessages(turn, null, null, { provider: () => PROVIDER, acpNotes }).filter(
      (row) => row.kind === "message" && row.body === ANSWER,
    ).length;
    const desktopAnswers = naturalThreadRows(toAgentMessages(turn), PROVIDER, () => false, acpNotes).filter(
      (row) => row.kind === "text" && row.body === ANSWER,
    ).length;
    if (phoneAnswers !== 1 || desktopAnswers !== 1)
      report.failures.push(
        `With the switch ${acpNotes ? "on" : "off"}, the answer shows ${phoneAnswers} times on the phone and ${desktopAnswers} on the desktop.`,
      );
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
