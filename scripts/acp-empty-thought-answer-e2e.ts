import { EventEmitter } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type ConversationMessage, NO_ANSWER_NOTICE_ITEM_TYPE } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import type { AppServerNotification, AppServerRequest, RequestId, ResponseDecoder } from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import { installFakeAgent } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/acp-empty-thought-answer-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-acp-empty-thought-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const executable = join(root, "bin", "devin-wrapper");
const PROVIDER = "opencode";
const MODEL = "feed/fake";
const REPLY = "The files are intact. Run the backup again tonight.";

process.env.HOME = home;
process.env.OPENBOT_OPENCODE_PATH = executable;
mkdirSync(home, { recursive: true });
await installFakeAgent(executable, "acp-empty-thought", { FAKE_LOG: join(root, "agent.jsonl") });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { AcpAgentClient } = await import("../src/backend/acp-client");
const { customAgentFlavor } = await import("../src/backend/acp-flavor");

interface ClientEvents {
  notification: [notification: AppServerNotification];
  request: [request: AppServerRequest];
  exit: [error: Error];
  diagnostic: [message: string, origin?: DiagnosticOrigin];
}

class CustomAgentStandIn extends EventEmitter<ClientEvents> implements AgentClient {
  readonly provider = PROVIDER;
  readonly #real: AgentClient;

  constructor() {
    super();
    this.#real = new AcpAgentClient({ executable, version: "", source: "system" }, 10_000, {
      provider: "acp",
      flavor: customAgentFlavor(executable),
      label: "Devin",
      allowNoModels: true,
      argv: [],
      env: {},
      signInMessage: "Sign in again.",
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
        return providerSync(() => decoder({ data: [{ model: MODEL, displayName: "Feed fake" }] }));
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

interface StoredRow {
  id: string;
  itemType: string | null;
  text: string;
}

interface Expectation {
  answer: string;
  notes: readonly string[];
  thoughts: readonly string[];
}

const EXPECTED: Record<string, Expectation> = {
  "PLAN-EMPTY-THOUGHT": { answer: REPLY, notes: [], thoughts: [] },
  "PLAN-SPACE-THOUGHT": { answer: REPLY, notes: [], thoughts: [] },
  "SPLIT-REPLY": { answer: REPLY, notes: [], thoughts: [] },
  "PLAN-TEXT-THOUGHT": { answer: "", notes: [REPLY], thoughts: ["Check the result."] },
  "THOUGHT-SPACES": { answer: REPLY, notes: [], thoughts: ["Check the files."] },
  "TOOL-AFTER-REPLY": { answer: REPLY, notes: ["Reading the second file."], thoughts: [] },
};

const report: {
  turns: Record<string, { delivery: string; rows: StoredRow[]; noAnswerNotice: boolean }>;
  failures: string[];
  passed: boolean;
  error?: string;
} = { turns: {}, failures: [], passed: false };

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: PROVIDER,
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== PROVIDER),
  clientFactory: () => new CustomAgentStandIn(),
  cacheExpiryCompaction: () => false,
});
const busy = (status: string) => ["queued", "starting", "running"].includes(status);
const idle = (agentId: string) => !agents.listQueue(agentId).deliveries.some((delivery) => busy(delivery.status));
const isThought = (message: ConversationMessage) => /:thought(?::\d+)?$/u.test(message.id);

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Devin",
      description: "Checks that an empty ACP thought keeps the reply as the answer.",
      avatarSeed: "devin",
      avatarHue: null,
      initialMessage: "First message.",
      provider: PROVIDER,
      model: MODEL,
    }),
  );
  await waitFor("the first turn to end", () => idle(agent.id));
  const threadId = store.list().find((item) => item.id === agent.id)?.threadId;
  if (!threadId) throw new Error("The agent has no chat thread.");

  for (const [prompt, expected] of Object.entries(EXPECTED)) {
    await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: prompt }));
    const delivery = await waitFor(`the ${prompt} turn to end`, () => {
      const found = agents.listQueue(agent.id).deliveries.find((item) => item.text === prompt);
      return found && !busy(found.status) && idle(agent.id) ? found : null;
    });
    const page = database.readConversationPage(agent.id, threadId, { type: "latest" }, 400).messages;
    const turnId = page.find((message) => message.author === "user" && message.text.includes(prompt))?.turnId;
    const turnMessages = page.filter((message) => turnId !== undefined && message.turnId === turnId);
    const agentRows = turnMessages.filter((message) => message.author === "assistant" && message.itemType !== "plan");
    const rows = agentRows.map((message) => ({
      id: turnId ? message.id.replace(turnId, "<turn>") : message.id,
      itemType: message.itemType ?? null,
      text: message.text,
    }));
    const noAnswerNotice = page.some(
      (message) => message.itemType === NO_ANSWER_NOTICE_ITEM_TYPE && message.id === `${turnId}:no-answer`,
    );
    report.turns[prompt] = { delivery: delivery.status, rows, noAnswerNotice };

    const answers = agentRows.filter((message) => message.itemType === "final_answer").map((message) => message.text);
    const thoughts = agentRows.filter(isThought).map((message) => message.text);
    const notes = agentRows
      .filter((message) => message.itemType === "commentary" && !isThought(message))
      .map((message) => message.text);
    const wantedAnswers = expected.answer ? [expected.answer] : [];
    if (JSON.stringify(answers) !== JSON.stringify(wantedAnswers))
      report.failures.push(`${prompt}: answers ${JSON.stringify(answers)}, expected ${JSON.stringify(wantedAnswers)}.`);
    if (JSON.stringify(notes) !== JSON.stringify(expected.notes))
      report.failures.push(
        `${prompt}: step notes ${JSON.stringify(notes)}, expected ${JSON.stringify(expected.notes)}.`,
      );
    if (JSON.stringify(thoughts) !== JSON.stringify(expected.thoughts))
      report.failures.push(
        `${prompt}: thoughts ${JSON.stringify(thoughts)}, expected ${JSON.stringify(expected.thoughts)}.`,
      );
    if (delivery.status !== "completed") report.failures.push(`${prompt}: the delivery ended as ${delivery.status}.`);
    if (noAnswerNotice) report.failures.push(`${prompt}: the chat shows the no-answer notice.`);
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
  process.stdout.write(
    `${JSON.stringify({ passed: report.passed, failures: report.failures, error: report.error }, null, 2)}\n`,
  );
  if (!report.passed) process.exitCode = 1;
}
