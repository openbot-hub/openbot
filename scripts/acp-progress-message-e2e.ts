import { mkdirSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { AGENT_PROVIDERS, type ConversationMessage } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { installFakeAgent, readJsonl, writeProviderReport } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/acp-progress-message-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-acp-progress-message-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeAgy = join(root, "agy", "1.5.27", "bin", "antigravity");
const logPath = join(root, "agy.jsonl");
const PROVIDER = "antigravity";
const MODEL = "gemini-4-neon";
const PROMPT = "PROGRESS-NUMBERS: write a random number every 5 seconds for 15 seconds.";
const NOTE = "I will write a number, then wait.";
const NUMBERS = ["Number 1: 17", "Number 2: 42", "Number 3: 8"];
const ANSWER = "All 3 numbers are written.";
const STEER_PROMPT = "PROGRESS-STEER: write a random number every 5 seconds.";
const STEER_MESSAGE = "what is 5+5";
const STEER_NOTE = "Waiting for the next number.";
const STEER_PROGRESS = ["Number 1: 17", "5 + 5 = 10", "Number 2: 42"];
const STEER_FINAL = "Both numbers are written.";
const STEER_ANSWER = "5 + 5 = 10";
const STEER_PROMPT_RULES = ["openbot.send_progress_message", "do not answer it again in your final answer"];
const FINISH_CHECK_PROGRESS_TAG = "<progress-messages>";
const steerRelease = join(root, "release", "after-steer");

process.env.HOME = home;
process.env.GEMINI_HOME = join(home, ".gemini");
process.env.OPENBOT_ANTIGRAVITY_PATH = fakeAgy;
mkdirSync(home, { recursive: true });
mkdirSync(dirname(steerRelease), { recursive: true });
await installFakeAgent(fakeAgy, "antigravity-progress-messages", {
  FAKE_LOG: logPath,
  FAKE_AFTER_STEER_RELEASE: steerRelease,
});

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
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

interface LogLine {
  event: string;
  offered?: boolean;
  value?: string;
  shown?: boolean;
  prompt?: string;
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

type Read<T> = T | null | undefined | false;

async function waitFor<T>(label: string, read: () => Read<T> | Promise<Read<T>>, timeoutMs = 30_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

const sameList = (left: readonly string[], right: readonly string[]) =>
  left.length === right.length && left.every((value, index) => value === right[index]);

interface TurnView {
  stored: { id: string; itemType: string | null; text: string }[];
  phone: { progress: string[]; answers: number };
  desktop: { progress: string[]; answers: number };
  shown: string[];
}

const report: {
  passed: boolean;
  offered: boolean | null;
  calls: LogLine[];
  progressTurn: TurnView | null;
  steerTurn: (TurnView & { steeredIntoTurn: boolean; steerPrompt: string; steerAnswers: number }) | null;
  finishCheckProgress: string[] | null;
  failures: string[];
  error?: string;
} = {
  passed: false,
  offered: null,
  calls: [],
  progressTurn: null,
  steerTurn: null,
  finishCheckProgress: null,
  failures: [],
};

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: PROVIDER,
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== PROVIDER),
  busyMessageMode: () => "steer",
  finishCheck: true,
});
const idle = (agentId: string) =>
  !agents.listQueue(agentId).deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));

function viewTurn(agentId: string, threadId: string, prompt: string, answer: string): TurnView {
  const page = database.readConversationPage(agentId, threadId, { type: "latest" }, 200).messages;
  const promptMessage = page.find((message) => message.author === "user" && message.text.includes(prompt));
  const turnMessages = page.filter(
    (message) => message.turnId !== undefined && message.turnId === promptMessage?.turnId,
  );
  const stored = turnMessages
    .filter((message) => message.author === "assistant")
    .map((message) => ({ id: message.id, itemType: message.itemType ?? null, text: message.text }));
  const phoneRows = projectChatMessages(turnMessages, null, null, { provider: () => PROVIDER });
  const answerIds = new Set(turnMessages.filter((message) => message.itemType !== "commentary").map(({ id }) => id));
  const desktopRows = naturalThreadRows(toAgentMessages(turnMessages), PROVIDER, () => false, false);
  return {
    stored,
    phone: {
      progress: phoneRows.flatMap((row) => (row.kind === "message" && row.progress === true ? [row.body] : [])),
      answers: phoneRows.filter((row) => row.kind === "message" && row.body === answer).length,
    },
    desktop: {
      progress: desktopRows.flatMap((row) => (row.kind === "text" && !answerIds.has(row.id) ? [row.body] : [])),
      answers: desktopRows.filter((row) => row.kind === "text" && row.body === answer).length,
    },
    shown: [
      ...phoneRows.flatMap((row) => (row.kind === "message" ? [row.body] : [])),
      ...desktopRows.flatMap((row) => (row.kind === "text" ? [row.body] : [])),
    ],
  };
}

function checkTurn(label: string, view: TurnView, progress: readonly string[], note: string): void {
  if (!sameList(view.phone.progress, progress))
    report.failures.push(`${label}: the phone shows the progress messages ${JSON.stringify(view.phone.progress)}.`);
  if (!sameList(view.desktop.progress, progress))
    report.failures.push(`${label}: the desktop shows the progress messages ${JSON.stringify(view.desktop.progress)}.`);
  if (view.phone.answers !== 1 || view.desktop.answers !== 1)
    report.failures.push(
      `${label}: the answer shows ${view.phone.answers} times on the phone and ${view.desktop.answers} on the desktop.`,
    );
  if (view.shown.includes(note)) report.failures.push(`${label}: the chat shows the hidden note "${note}".`);
  if (!view.stored.some((message) => message.text.trim() === note && message.itemType === "commentary"))
    report.failures.push(`${label}: the turn did not keep "${note}" as a note.`);
}

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Gemini progress",
      description: "Checks that a Gemini agent can send progress messages to the chat.",
      avatarSeed: "gemini-progress",
      avatarHue: null,
      initialMessage: "Hello.",
      provider: PROVIDER,
      model: MODEL,
    }),
  );
  await waitFor("the first turn to end", () => idle(agent.id));
  const threadId = store.list().find((item) => item.id === agent.id)?.threadId;
  if (!threadId) throw new Error("The agent has no chat thread.");
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: PROMPT }));
  await waitFor("the progress turn to end", () => {
    const found = agents.listQueue(agent.id).deliveries.find((item) => item.text === PROMPT);
    return found?.status === "completed" && idle(agent.id);
  });

  const progressLog = await readJsonl<LogLine>(logPath);
  report.offered = progressLog.find((line) => line.event === "tools")?.offered ?? null;
  const progressCalls = progressLog.filter((line) => line.event === "call");
  if (report.offered !== true) report.failures.push("The openbot MCP server does not list send_progress_message.");
  if (progressCalls.length !== NUMBERS.length || progressCalls.some((call) => call.shown !== true))
    report.failures.push(`Not every progress call succeeded: ${JSON.stringify(progressCalls)}.`);
  report.progressTurn = viewTurn(agent.id, threadId, PROMPT, ANSWER);
  checkTurn("Progress turn", report.progressTurn, NUMBERS, NOTE);

  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: STEER_PROMPT }));
  const steerTurnId = await waitFor("the agent to wait after its note", async () => {
    const waiting = (await readJsonl<LogLine>(logPath)).some((line) => line.event === "waiting");
    const delivery = agents.listQueue(agent.id).deliveries.find((item) => item.text === STEER_PROMPT);
    return waiting && delivery?.status === "running" ? delivery.turnId : null;
  });
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: STEER_MESSAGE }));
  const steered = await waitFor("the message to join the running turn", () => {
    const delivery = agents.listQueue(agent.id).deliveries.find((item) => item.text === STEER_MESSAGE);
    return delivery?.status === "running" ? delivery : null;
  });
  await writeFile(steerRelease, "");
  await waitFor("the steered turn to end", () => {
    const found = agents.listQueue(agent.id).deliveries.find((item) => item.text === STEER_PROMPT);
    return found?.status === "completed" && idle(agent.id);
  });

  const steerLog = await readJsonl<LogLine>(logPath);
  report.calls = steerLog.filter((line) => line.event === "call");
  if (report.calls.some((call) => call.shown !== true))
    report.failures.push(`Not every progress call succeeded: ${JSON.stringify(report.calls)}.`);
  const steerView = viewTurn(agent.id, threadId, STEER_PROMPT, STEER_FINAL);
  report.steerTurn = {
    ...steerView,
    steeredIntoTurn: steered.turnId === steerTurnId,
    steerPrompt: steerLog.find((line) => line.event === "steered")?.prompt ?? "",
    steerAnswers: steerView.shown.filter((text) => text.includes(STEER_ANSWER)).length,
  };
  if (!report.steerTurn.steeredIntoTurn) report.failures.push("The message did not join the running turn.");
  if (!report.steerTurn.steerPrompt.includes(STEER_MESSAGE))
    report.failures.push("The agent did not get the message that the user sent during the turn.");
  if (!STEER_PROMPT_RULES.every((rule) => report.steerTurn?.steerPrompt.includes(rule)))
    report.failures.push(
      "The steer note does not tell the agent to answer with send_progress_message and not again in the final answer.",
    );
  if (report.steerTurn.steerAnswers !== 2)
    report.failures.push(
      `The answer to the message sent during the turn shows ${report.steerTurn.steerAnswers} times, not once on the phone and once on the desktop.`,
    );
  checkTurn("Steered turn", report.steerTurn, STEER_PROGRESS, STEER_NOTE);
  const checkPrompt = await waitFor(
    "the finish check of the steered turn",
    async () =>
      (await readJsonl<LogLine>(logPath)).find(
        (line) => line.event === "finish-check" && line.prompt?.includes(STEER_PROMPT),
      )?.prompt,
  );
  const progressPart = checkPrompt.split(FINISH_CHECK_PROGRESS_TAG)[1]?.split("</progress-messages>")[0] ?? "";
  report.finishCheckProgress = STEER_PROGRESS.filter((text) => progressPart.includes(text));
  if (!sameList(report.finishCheckProgress, STEER_PROGRESS))
    report.failures.push(
      `The finish check sees only the progress messages ${JSON.stringify(report.finishCheckProgress)}, so it can ask the agent to answer again.`,
    );
  report.passed = report.failures.length === 0;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  const output = await writeProviderReport(OUT, report);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(output);
  process.exit(report.passed ? 0 : 1);
}
