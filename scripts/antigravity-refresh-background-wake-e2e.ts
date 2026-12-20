import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { installFakeAgent, readJsonl } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/antigravity-refresh-background-wake-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-antigravity-refresh-wake-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeAgy = join(root, "agy", "1.5.9", "bin", "antigravity");
const logPath = join(root, "agy.jsonl");
const finishDir = join(root, "finished");
const WAKE_TIMEOUT_MS = 120_000;

process.env.HOME = home;
process.env.GEMINI_HOME = join(home, ".gemini");
process.env.OPENBOT_ANTIGRAVITY_PATH = fakeAgy;
mkdirSync(home, { recursive: true });
mkdirSync(finishDir, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

interface LogLine {
  event: string;
  sessionId?: string | undefined;
  text?: string | undefined;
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

async function waitFor<T>(label: string, read: () => Promise<T | null | undefined | false>, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 50));
  }
}

const report: {
  passed: boolean;
  commandSession?: string | undefined;
  wakePromptSession?: string | undefined;
  wakeReply?: string;
  nextMessageSession?: string | undefined;
  prompts?: LogLine[];
  error?: string;
} = { passed: false };

await installFakeAgent(fakeAgy, "antigravity-background-command", {
  FAKE_LOG: logPath,
  FAKE_FINISH_DIR: finishDir,
  FAKE_VERSION: "1.5.9",
});
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "antigravity",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "antigravity"),
});

const idle = (agentId: string) =>
  !agents.listQueue(agentId).deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));
const prompts = async () => (await readJsonl<LogLine>(logPath)).filter((line) => line.event === "prompt");
const sessionLists = async () => (await readJsonl<LogLine>(logPath)).filter((line) => line.event === "list").length;
const agentReplies = async (agentId: string) =>
  (await runCauseEffect(agents.readConversation(agentId))).messages
    .filter((message) => message.author !== "user" && message.author !== "system")
    .map((message) => message.text);

async function send(agentId: string, text: string): Promise<void> {
  await runCauseEffect(agents.sendMessage({ agentId, text }));
  const delivery = await waitFor(`the message "${text}" to settle`, async () => {
    const found = agents.listQueue(agentId).deliveries.find((item) => item.text === text);
    return found && ["completed", "failed", "interrupted", "cancelled"].includes(found.status) && idle(agentId)
      ? found
      : null;
  });
  assert.equal(delivery.status, "completed", `The message "${text}" completes.`);
}

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Gemini background command",
      description: "Checks a Gemini agent whose runtime refreshes while its command runs.",
      avatarSeed: "gemini-refresh-wake",
      avatarHue: null,
      initialMessage: "Hello.",
      provider: "antigravity",
      model: "gemini-fake",
    }),
  );
  await waitFor("the first turn to end", async () => idle(agent.id));

  await send(agent.id, "Run the build and linger");
  const commandPrompt = await waitFor("the command prompt", async () =>
    (await prompts()).find((line) => line.text?.endsWith("linger")),
  );
  report.commandSession = commandPrompt.sessionId;

  await runCauseEffect(agents.refreshAgentRuntime(agent.id));
  const listsBefore = await sessionLists();
  await waitFor(
    "the wake watch to read the session twice",
    async () => (await sessionLists()) >= listsBefore + 2,
    15_000,
  ).catch(() => false);
  writeFileSync(join(finishDir, report.commandSession ?? ""), "done");

  const wakePrompt = await waitFor(
    "the wake prompt after the command ends",
    async () => (await prompts()).find((line) => line.text?.includes("<openbot_background_wake>")),
    WAKE_TIMEOUT_MS,
  );
  report.wakePromptSession = wakePrompt.sessionId;
  assert.equal(
    report.wakePromptSession,
    report.commandSession,
    "The refresh waits, so the agent wakes in the session that ran the command.",
  );
  report.wakeReply = await waitFor("the wake reply in the chat", async () =>
    (await agentReplies(agent.id)).find((text) => text.includes("The command finished.")),
  );
  await waitFor("the wake turn to end", async () => idle(agent.id));

  await send(agent.id, "Message after the wake.");
  const nextPrompt = (await prompts()).find((line) => line.text?.endsWith("Message after the wake."));
  report.nextMessageSession = nextPrompt?.sessionId;
  assert.ok(report.nextMessageSession, "The next message reaches Gemini.");
  assert.notEqual(
    report.nextMessageSession,
    report.commandSession,
    "The held refresh applies before the next message, so it starts a new session.",
  );
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  report.prompts = (await prompts()).map((line) => ({
    event: line.event,
    sessionId: line.sessionId,
    text: line.text?.slice(-80),
  }));
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exit(report.passed ? 0 : 1);
}
