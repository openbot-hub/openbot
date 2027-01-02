import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, type AgentEvent, defaultProviderModel } from "@openbot/contracts/ipc";
import { isString } from "@openbot/contracts/runtime-values";
import type { AgentCliInfo } from "../src/backend/cli";
import { isRecord } from "../src/backend/protocol";
import {
  createPromptSuggestionTracker,
  type PromptSuggestion,
  suggestionForLatestTurn,
  threadSuggestionKey,
} from "../src/renderer/src/features/conversation/prompt-suggestions";
import { completeLines } from "./complete-lines";
import { ClaudeStandIn } from "./provider-fakes/agent-stand-in";
import { claudeProgram, claudeTranscript } from "./provider-fakes/claude-program";
import { idleAgentBrowser as browser, waitForProvider as waitFor } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/claude-prompt-suggestion-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-claude-prompt-suggestion-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const claudeConfig = join(home, ".claude");
const projectsDir = join(claudeConfig, "projects", "stand-in");
const claudeExecutable = join(root, "claude");
const logPath = join(root, "stand-in.jsonl");
const CLAUDE_MODEL = defaultProviderModel("claude");
const FAKE_SECRET = "ghp_FAKEFAKEFAKEFAKEFAKE0000";
const SECRET_MARKER = "ASK-FOR-SECRET";
const IGNORE_FLAG_MARKER = "IGNORE-SUGGESTION-FLAG";
const SUGGEST_FROM_NOW_MARKER = "SUGGEST-FROM-NOW ";
const HOLD_MARKER = "HOLD-REPLY";
const releasePath = join(root, "release-held-reply");
const PERSON = { id: "local", name: "You" };
const RUSSIAN_SUGGESTION = "Запусти тесты снова";

process.env.HOME = home;
process.env.OPENBOT_CLAUDE_PATH = claudeExecutable;
process.env.CLAUDE_CONFIG_DIR = claudeConfig;
mkdirSync(projectsDir, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { ClaudeAgentClient } = await import("../src/backend/claude-client");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const STAND_IN_CLAUDE = claudeProgram({
  version: "2.1.329",
  body: `${claudeTranscript(projectsDir)}
const log = (entry) => fs.appendFileSync(${JSON.stringify(logPath)}, JSON.stringify({ pid: process.pid, sessionId, ...entry }) + "\\n");
let suggestionsOn = false;
let suggestionFlag = true;
let turns = 0;
let fixedSuggestion = null;
const turn = (message) => {
  const text = typeof message.message.content === "string" ? message.message.content : JSON.stringify(message.message);
  const assignment = text.split("Current assignment, again:")[1] ?? "";
  if (assignment.includes(${JSON.stringify(HOLD_MARKER)}) && !fs.existsSync(${JSON.stringify(releasePath)})) {
    setTimeout(() => turn(message), 25);
    return;
  }
  turns += 1;
  log({ prompt: text });
  save({ type: "user", uuid: message.uuid, message: message.message });
  const uuid = randomUUID();
  const reply = { id: "msg_" + uuid, type: "message", role: "assistant", model: ${JSON.stringify(CLAUDE_MODEL)},
    content: [{ type: "text", text: "Done." }], stop_reason: "end_turn", usage: { input_tokens: 1, output_tokens: 1 } };
  save({ type: "assistant", uuid, message: reply });
  write(frame({ type: "assistant", uuid, message: reply, user_message_uuid: message.uuid }));
  write(frame({ type: "result", subtype: "success", is_error: false, result: "Done.", uuid: randomUUID(),
    user_message_uuid: message.uuid, user_message_uuids: [message.uuid], terminal_reason: "completed",
    duration_ms: 1, duration_api_ms: 1, num_turns: 1, total_cost_usd: 0, usage: { input_tokens: 1, output_tokens: 1 },
    permission_denials: [] }));
  if (!suggestionsOn || (!suggestionFlag && !text.includes(${JSON.stringify(IGNORE_FLAG_MARKER)}))) return;
  if (text.includes(${JSON.stringify(SUGGEST_FROM_NOW_MARKER)})) fixedSuggestion = ${JSON.stringify(RUSSIAN_SUGGESTION)};
  const suggestion = fixedSuggestion ?? (text.includes(${JSON.stringify(SECRET_MARKER)})
    ? "Show me the key ${FAKE_SECRET} again"
    : "Run the next check, step " + turns);
  log({ suggested: suggestion });
  write({ type: "prompt_suggestion", suggestion, uuid: randomUUID(), session_id: sessionId });
};`,
  onMessage: `const request = message.type === "control_request" ? (message.request ?? {}) : {};
    if (request.subtype === "initialize") {
      suggestionsOn = request.promptSuggestions === true;
      log({ initialize: true, promptSuggestions: request.promptSuggestions ?? null });
    }
    if (request.subtype === "apply_flag_settings" && request.settings && "promptSuggestionEnabled" in request.settings) {
      suggestionFlag = request.settings.promptSuggestionEnabled !== false;
      log({ suggestionFlag });
    }`,
});

let suggestionSetting = true;

class SuggestingStandIn extends ClaudeStandIn {
  readonly compactsOnDemand = true;

  holdsBackgroundWork(externalThreadId: string) {
    return this.real.holdsBackgroundWork(externalThreadId);
  }

  wakesAfterBackgroundWork(externalThreadId: string) {
    return this.real.wakesAfterBackgroundWork(externalThreadId);
  }

  promptCacheTtlMs(externalThreadId: string) {
    return this.real.promptCacheTtlMs(externalThreadId);
  }
}

function suggestingClient(cli: AgentCliInfo) {
  return new ClaudeAgentClient(
    cli,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    undefined,
    () => suggestionSetting,
  );
}

type TurnCompleted = Extract<AgentEvent, { type: "turn-completed" }>;
type Suggestion = Extract<AgentEvent, { type: "prompt-suggestion" }>;

interface StandInEntry {
  pid: number;
  sessionId: string;
  prompt?: string;
  suggested?: string;
  initialize?: boolean;
  promptSuggestions?: unknown;
  suggestionFlag?: boolean;
}

const report: {
  cases: {
    userTurn?: {
      publicThreadId: string;
      turnId: string;
      suggestion: Suggestion;
      completedIndex: number;
      suggestionIndex: number;
      initializePromptSuggestions: unknown;
    };
    masking?: { sentByStandIn: string; emitted: string };
    settingOffNewSession?: {
      turnIds: string[];
      initializePromptSuggestions: unknown;
      flags: boolean[];
      standInSuggestionsWhileOff: number;
      suggestionEventsWhileOff: number;
      suggestionAfterOn: string;
    };
    settingOffRunningSession?: {
      offTurnId: string;
      sameProcessAsFirstTurn: boolean;
      flags: boolean[];
      standInSuggestionForOffTurn: string | null;
      markerTurnId: string;
      markerSuggestion: string;
      suggestionEventsForOffTurn: number;
    };
    agentSender?: {
      origin: string | null;
      agentTurnId: string;
      standInSuggestionForAgentTurn: string | null;
      flags: boolean[];
      markerTurnId: string;
      sameThread: boolean;
      suggestionEventsForAgentTurn: number;
    };
    chatScripts?: { sentByStandIn: number; shown: Record<string, string | null> };
    sideThread?: {
      threadId: string;
      differsFromMainChat: boolean;
      turnIds: string[];
      suggestions: Array<{ turnId: string; text: string }>;
    };
    channel?: {
      memberThreads: Array<{ agentId: string; threadId: string }>;
      first: { agentId: string; threadId: string; text: string };
      whileOtherMemberWorks: { standInSuggestion: string | null; suggestionEvents: number };
      afterLastMember: { agentId: string; threadId: string; text: string };
      fromAgent: { standInSuggestion: string | null; suggestionEvents: number };
    };
    shownInView?: { thread: string | undefined; channel: string | undefined };
    everySuggestionFollowsUserTurn?: { suggestions: number; withoutUserTurn: string[] };
    errors?: string[];
  };
  passed: boolean;
  failures: string[];
  error?: string;
  standInLog?: StandInEntry[];
} = { cases: {}, passed: false, failures: [] };

function decodeStandInEntry(line: string): StandInEntry[] {
  const entry = JSON.parse(line);
  if (!isRecord(entry) || typeof entry.pid !== "number" || !isString(entry.sessionId)) return [];
  return [
    {
      pid: entry.pid,
      sessionId: entry.sessionId,
      ...(isString(entry.prompt) ? { prompt: entry.prompt } : {}),
      ...(isString(entry.suggested) ? { suggested: entry.suggested } : {}),
      ...(entry.initialize === true ? { initialize: true, promptSuggestions: entry.promptSuggestions } : {}),
      ...(typeof entry.suggestionFlag === "boolean" ? { suggestionFlag: entry.suggestionFlag } : {}),
    },
  ];
}

const standInLog = (): StandInEntry[] =>
  existsSync(logPath) ? completeLines(readFileSync(logPath, "utf8")).filter(Boolean).flatMap(decodeStandInEntry) : [];
const promptEntry = (marker: string) => standInLog().find((entry) => entry.prompt?.includes(marker) === true);
const sessionWithPrompt = (marker: string) => promptEntry(marker)?.sessionId;
const initializeFor = (sessionId: string) =>
  standInLog().find((entry) => entry.sessionId === sessionId && entry.initialize === true)?.promptSuggestions;
const flagsFor = (sessionId: string) =>
  standInLog().flatMap((entry) =>
    entry.sessionId === sessionId && entry.suggestionFlag !== undefined ? [entry.suggestionFlag] : [],
  );
const suggestedBy = (sessionId: string) =>
  standInLog().filter((entry) => entry.sessionId === sessionId && entry.suggested !== undefined);
const suggestedAfterPrompt = (marker: string): string | null => {
  const entries = standInLog();
  const start = entries.findIndex((entry) => entry.prompt?.includes(marker) === true);
  const prompt = entries[start];
  if (!prompt) return null;
  const next = entries
    .slice(start + 1)
    .find(
      (entry) => entry.sessionId === prompt.sessionId && (entry.prompt !== undefined || entry.suggested !== undefined),
    );
  return next?.suggested ?? null;
};

await writeFile(claudeExecutable, STAND_IN_CLAUDE, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "claude",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "claude"),
  clientFactory: (_provider, cli) => new SuggestingStandIn(suggestingClient(cli), CLAUDE_MODEL),
  promptSuggestions: () => suggestionSetting,
});
const events: AgentEvent[] = [];
const errors: string[] = [];
agents.on("event", (event) => {
  events.push(event);
  if (event.type === "error") errors.push(event.message);
});
const idle = (agentId: string) =>
  !agents.listQueue(agentId).deliveries.some((delivery) => ["queued", "starting", "running"].includes(delivery.status));
const completions = (agentId: string): TurnCompleted[] =>
  events.filter((event): event is TurnCompleted => event.type === "turn-completed" && event.agentId === agentId);
const suggestions = (agentId?: string): Suggestion[] =>
  events.filter(
    (event): event is Suggestion =>
      event.type === "prompt-suggestion" && (agentId === undefined || event.agentId === agentId),
  );
const publicThread = (agentId: string) => {
  const threadId = store.list().find((item) => item.id === agentId)?.threadId;
  if (!threadId) throw new Error("The agent has no chat thread.");
  return threadId;
};
const nextCompletion = (agentId: string, before: number, label: string) =>
  waitFor(label, () => {
    const found = completions(agentId)[before];
    return found && idle(agentId) ? found : null;
  });
const taskCompletions = (taskId: string): TurnCompleted[] =>
  events.flatMap((event) => (event.type === "thread-turn-completed" && event.taskId === taskId ? [event.turn] : []));
const shownOnDesktop = (threadIds: string[], messages: Parameters<typeof suggestionForLatestTurn>[1]) => {
  const shown = new Map<string, PromptSuggestion>();
  const track = createPromptSuggestionTracker({
    showPromptSuggestion: (key, suggestion) => shown.set(key, suggestion),
    clearPromptSuggestion: (key) => shown.delete(key),
  });
  for (const event of events)
    track(event, "local", (agentId, threadId) =>
      store.list().some((agent) => agent.id === agentId && agent.threadId === threadId),
    );
  return threadIds
    .map((threadId) => suggestionForLatestTurn(shown.get(threadSuggestionKey("local", threadId)), messages))
    .find((text) => text !== null);
};
const suggestionFor = (agentId: string, turnId: string, label: string) =>
  waitFor(label, () => suggestions(agentId).find((event) => event.turnId === turnId));
const runTurn = async (agentId: string, text: string) => {
  const before = completions(agentId).length;
  await runCauseEffect(agents.sendMessage({ agentId, text }));
  return nextCompletion(agentId, before, `the message "${text}" to end`);
};
const createAgent = (name: string, initialMessage: string, requester?: string, welcome = false) =>
  runCauseEffect(
    agents.createAgent(
      {
        name,
        description: "Checks the suggested next prompt.",
        avatarSeed: name.toLowerCase(),
        avatarHue: null,
        initialMessage,
        provider: "claude",
        model: CLAUDE_MODEL,
      },
      undefined,
      undefined,
      undefined,
      welcome,
      false,
      requester ? { agentId: requester, requesterIds: [] } : undefined,
    ),
  );

try {
  await runCauseEffect(agents.initialize());

  const alpha = await createAgent("Alpha", "Alpha first message.");
  const alphaFirst = await nextCompletion(alpha.id, 0, "the first turn of Alpha to end");
  const alphaThread = publicThread(alpha.id);
  const firstSuggestion = await suggestionFor(alpha.id, alphaFirst.turnId, "the suggestion after the first turn");
  const alphaSession = sessionWithPrompt("Alpha first message.");
  report.cases.userTurn = {
    publicThreadId: alphaThread,
    turnId: alphaFirst.turnId,
    suggestion: firstSuggestion,
    completedIndex: events.indexOf(alphaFirst),
    suggestionIndex: events.indexOf(firstSuggestion),
    initializePromptSuggestions: alphaSession ? initializeFor(alphaSession) : "no session",
  };
  if (report.cases.userTurn.initializePromptSuggestions !== true)
    report.failures.push("The Claude CLI did not get promptSuggestions: true in initialize while the setting was on.");
  if (firstSuggestion.threadId !== alphaThread)
    report.failures.push(
      `The suggestion has thread ${firstSuggestion.threadId}, not the public thread ${alphaThread}.`,
    );
  if (alphaFirst.threadId !== alphaThread) report.failures.push("The turn-completed event has a different thread.");
  if (firstSuggestion.text !== "Run the next check, step 1")
    report.failures.push(`The suggestion text is "${firstSuggestion.text}".`);
  if (events.indexOf(firstSuggestion) < events.indexOf(alphaFirst))
    report.failures.push("The suggestion came before turn-completed.");
  if (alphaFirst.origin !== "user") report.failures.push(`The first turn has origin ${alphaFirst.origin}.`);

  const secretTurn = await runTurn(alpha.id, `Please ${SECRET_MARKER} for me.`);
  const masked = await suggestionFor(alpha.id, secretTurn.turnId, "the masked suggestion");
  const sentSecret =
    standInLog()
      .filter((entry) => entry.suggested !== undefined)
      .map((entry) => entry.suggested ?? "")
      .find((text) => text.includes(FAKE_SECRET)) ?? "";
  report.cases.masking = { sentByStandIn: sentSecret, emitted: masked.text };
  if (!sentSecret) report.failures.push("The stand-in did not send the suggestion with the fake key.");
  if (masked.text.includes(FAKE_SECRET) || masked.text.includes("FAKEFAKE"))
    report.failures.push("The suggestion shows the fake key.");
  if (masked.text !== "Show me the key [redacted] again")
    report.failures.push(`The masked suggestion is "${masked.text}".`);

  suggestionSetting = false;
  const offTurn = await runTurn(alpha.id, `Alpha message while the setting is off, ${IGNORE_FLAG_MARKER}.`);
  suggestionSetting = true;
  const markerTurn = await runTurn(alpha.id, "Alpha message after the setting is on again.");
  const markerSuggestion = await suggestionFor(alpha.id, markerTurn.turnId, "the suggestion after the setting is on");
  report.cases.settingOffRunningSession = {
    offTurnId: offTurn.turnId,
    sameProcessAsFirstTurn:
      promptEntry("Alpha message while the setting is off")?.pid === promptEntry("Alpha first message.")?.pid,
    flags: alphaSession ? flagsFor(alphaSession) : [],
    standInSuggestionForOffTurn: suggestedAfterPrompt("Alpha message while the setting is off"),
    markerTurnId: markerTurn.turnId,
    markerSuggestion: markerSuggestion.text,
    suggestionEventsForOffTurn: suggestions(alpha.id).filter((event) => event.turnId === offTurn.turnId).length,
  };
  if (!report.cases.settingOffRunningSession.sameProcessAsFirstTurn)
    report.failures.push(
      "The turn with the setting off ran in a new Claude CLI process, so the host drop was not checked.",
    );
  if (report.cases.settingOffRunningSession.flags.join() !== "false,true")
    report.failures.push(
      `The running Claude CLI got the suggestion flags ${report.cases.settingOffRunningSession.flags.join()}, not false,true.`,
    );
  if (report.cases.settingOffRunningSession.standInSuggestionForOffTurn === null)
    report.failures.push("The stand-in did not send a suggestion for the turn while the setting was off.");
  if (report.cases.settingOffRunningSession.suggestionEventsForOffTurn !== 0)
    report.failures.push("A suggestion event came for a turn that ended while the setting was off.");
  if (offTurn.threadId !== markerTurn.threadId) report.failures.push("The marker turn ran in a different thread.");

  suggestionSetting = false;
  const bravo = await createAgent("Bravo", "Bravo first message.");
  const bravoFirst = await nextCompletion(bravo.id, 0, "the first turn of Bravo to end");
  const bravoSecond = await runTurn(bravo.id, "Bravo second message.");
  const bravoSession = sessionWithPrompt("Bravo first message.");
  const standInSuggestionsWhileOff = bravoSession ? suggestedBy(bravoSession).length : -1;
  const suggestionEventsWhileOff = suggestions(bravo.id).length;
  suggestionSetting = true;
  const bravoThird = await runTurn(bravo.id, "Bravo third message after the setting is on.");
  const bravoSuggestion = await suggestionFor(
    bravo.id,
    bravoThird.turnId,
    "the Bravo suggestion after the setting is on",
  );
  report.cases.settingOffNewSession = {
    turnIds: [bravoFirst.turnId, bravoSecond.turnId, bravoThird.turnId],
    initializePromptSuggestions: bravoSession ? (initializeFor(bravoSession) ?? null) : "no session",
    flags: bravoSession ? flagsFor(bravoSession) : [],
    standInSuggestionsWhileOff,
    suggestionEventsWhileOff,
    suggestionAfterOn: bravoSuggestion.text,
  };
  if (!bravoSession) report.failures.push("The stand-in has no session for Bravo.");
  if (report.cases.settingOffNewSession.initializePromptSuggestions !== true)
    report.failures.push("The Claude CLI did not get promptSuggestions: true in initialize.");
  if (report.cases.settingOffNewSession.flags.join() !== "false,true")
    report.failures.push(
      `The Bravo Claude CLI got the suggestion flags ${report.cases.settingOffNewSession.flags.join()}, not false,true.`,
    );
  if (standInSuggestionsWhileOff !== 0) report.failures.push("The stand-in sent suggestions while the flag was off.");
  if (suggestionEventsWhileOff !== 0)
    report.failures.push("A suggestion event came for Bravo while the setting was off.");

  const charlie = await createAgent("Charlie", `Charlie request from Alpha, ${IGNORE_FLAG_MARKER}.`, alpha.id);
  const charlieFirst = await nextCompletion(charlie.id, 0, "the first turn of Charlie to end");
  const charlieMarker = await runTurn(charlie.id, "Charlie message from the user.");
  await suggestionFor(charlie.id, charlieMarker.turnId, "the suggestion after the user turn of Charlie");
  const charlieSession = sessionWithPrompt("Charlie request from Alpha");
  report.cases.agentSender = {
    origin: charlieFirst.origin ?? null,
    agentTurnId: charlieFirst.turnId,
    standInSuggestionForAgentTurn: suggestedAfterPrompt("Charlie request from Alpha"),
    flags: charlieSession ? flagsFor(charlieSession) : [],
    markerTurnId: charlieMarker.turnId,
    sameThread: charlieFirst.threadId === charlieMarker.threadId,
    suggestionEventsForAgentTurn: suggestions(charlie.id).filter((event) => event.turnId === charlieFirst.turnId)
      .length,
  };
  if (charlieFirst.origin !== "agent") report.failures.push(`The Charlie request has origin ${charlieFirst.origin}.`);
  if (report.cases.agentSender.standInSuggestionForAgentTurn === null)
    report.failures.push("The stand-in did not send a suggestion for the turn from the other agent.");
  if (report.cases.agentSender.flags.join() !== "false,true")
    report.failures.push(
      `The Charlie Claude CLI got the suggestion flags ${report.cases.agentSender.flags.join()}, not false,true.`,
    );
  if (!report.cases.agentSender.sameThread)
    report.failures.push("The marker turn of Charlie ran in a different thread, so the absence check is not ordered.");
  if (report.cases.agentSender.suggestionEventsForAgentTurn !== 0)
    report.failures.push("A suggestion event came for a turn from another agent.");

  const delta = await createAgent("Delta", `Greet the user, ${SUGGEST_FROM_NOW_MARKER}.`, undefined, true);
  const deltaTurns = {
    welcome: (await nextCompletion(delta.id, 0, "the welcome turn of Delta to end")).turnId,
    digits: (await runTurn(delta.id, "1")).turnId,
    portuguese: (await runTurn(delta.id, "Olá, corrija o teste.")).turnId,
    russian: (await runTurn(delta.id, "Проверь тесты.")).turnId,
  };
  await suggestionFor(delta.id, deltaTurns.russian, "the Russian suggestion after a Russian message");
  const deltaSession = sessionWithPrompt(SUGGEST_FROM_NOW_MARKER);
  report.cases.chatScripts = {
    sentByStandIn: deltaSession ? suggestedBy(deltaSession).length : -1,
    shown: Object.fromEntries(
      Object.entries(deltaTurns).map(([name, turnId]) => [
        name,
        suggestions(delta.id).find((event) => event.turnId === turnId)?.text ?? null,
      ]),
    ),
  };
  if (report.cases.chatScripts.sentByStandIn !== 4)
    report.failures.push("The stand-in did not send a Russian suggestion after each turn of Delta.");
  if (report.cases.chatScripts.shown.welcome !== RUSSIAN_SUGGESTION)
    report.failures.push("The hidden welcome prompt counted as text of the user.");
  if (report.cases.chatScripts.shown.digits !== RUSSIAN_SUGGESTION)
    report.failures.push("A chat with no letter from the user lost its suggestion.");
  if (report.cases.chatScripts.shown.portuguese !== null)
    report.failures.push("A Portuguese chat shows a suggestion in Cyrillic letters.");

  const echo = await createAgent("Echo", "Echo first message.");
  await suggestionFor(
    echo.id,
    (await nextCompletion(echo.id, 0, "the first turn of Echo to end")).turnId,
    "the suggestion in the main chat of Echo",
  );
  const task = await runCauseEffect(agents.startTask({ agentId: echo.id, text: "Echo thread message." }));
  const taskFirst = await waitFor("the first thread turn of Echo to end", () => taskCompletions(task.id)[0]);
  await suggestionFor(echo.id, taskFirst.turnId, "the suggestion after the first thread turn");
  await runCauseEffect(agents.sendMessage({ agentId: echo.id, taskId: task.id, text: "Echo thread follow-up." }));
  const taskSecond = await waitFor("the second thread turn of Echo to end", () => taskCompletions(task.id)[1]);
  await suggestionFor(echo.id, taskSecond.turnId, "the suggestion after the second thread turn");
  const inTask = suggestions(echo.id).filter((event) => event.threadId === task.threadId);
  report.cases.sideThread = {
    threadId: task.threadId,
    differsFromMainChat: task.threadId !== publicThread(echo.id),
    turnIds: [taskFirst.turnId, taskSecond.turnId],
    suggestions: inTask.map(({ turnId, text }) => ({ turnId, text })),
  };
  if (!report.cases.sideThread.differsFromMainChat)
    report.failures.push("The thread of Echo has the thread ID of the main chat.");
  if (inTask.map((event) => event.turnId).join() !== [taskFirst.turnId, taskSecond.turnId].join())
    report.failures.push("The thread of Echo does not have one suggestion for each of its two turns.");

  const foxtrot = await createAgent("Foxtrot", "Foxtrot first message.");
  await suggestionFor(
    foxtrot.id,
    (await nextCompletion(foxtrot.id, 0, "the first turn of Foxtrot to end")).turnId,
    "the suggestion in the main chat of Foxtrot",
  );
  const channelId = randomUUID();
  await runCauseEffect(
    agents.channels.command(
      {
        type: "save",
        operationId: randomUUID(),
        channelId,
        draft: {
          name: "Checks",
          title: "",
          instructions: "",
          members: [{ agentId: echo.id }, { agentId: foxtrot.id }],
          leadAgentId: echo.id,
        },
      },
      PERSON,
    ),
  );
  const askInChannel = (recipientAgentId: string, text: string) =>
    runCauseEffect(
      agents.channels.command(
        {
          type: "send",
          operationId: randomUUID(),
          channelId,
          text,
          recipientAgentId,
          replyToMessageId: null,
          attachmentDraftIds: [],
        },
        PERSON,
      ),
    );
  const memberThreads = () =>
    (agents.channels.store.summaries(PERSON.id, [channelId])[0]?.threads ?? []).map(({ agentId, threadId }) => ({
      agentId,
      threadId,
    }));
  const channelSuggestions = () =>
    suggestions().filter((event) => memberThreads().some((thread) => thread.threadId === event.threadId));
  const channelSettled = () =>
    agents.channels.store.tasks(channelId).every((item) => item.state !== "queued" && item.state !== "running");
  const place = ({ agentId, threadId, text }: Suggestion) => ({ agentId, threadId, text });

  await askInChannel(echo.id, "Channel request for Echo.");
  const channelFirst = await waitFor("the first suggestion in the channel", () => channelSuggestions()[0]);
  await waitFor("the first channel request to settle", channelSettled);

  await askInChannel(foxtrot.id, `Channel request for Foxtrot, ${HOLD_MARKER}.`);
  await waitFor("Foxtrot to work in the channel", () =>
    agents.channels.store.tasks(channelId).some((item) => item.state === "running"),
  );
  await askInChannel(echo.id, `Second channel request for Echo, ${IGNORE_FLAG_MARKER}.`);
  await waitFor("Echo to end its second channel request", () =>
    agents.channels.store
      .tasks(channelId)
      .some((item) => item.instruction.includes("Second channel request") && item.state === "completed"),
  );
  const whileOtherMemberWorks = {
    standInSuggestion: await waitFor("the stand-in suggestion while Foxtrot works", () =>
      suggestedAfterPrompt("Second channel request for Echo"),
    ),
    suggestionEvents: channelSuggestions().length - 1,
  };
  writeFileSync(releasePath, "");
  const channelLast = await waitFor(
    "the suggestion after the last member",
    () => channelSuggestions()[1 + whileOtherMemberWorks.suggestionEvents],
  );
  await waitFor("the second channel requests to settle", channelSettled);

  const beforeHandoff = channelSuggestions().length;
  await runCauseEffect(
    agents.channels.handoff({
      operationId: randomUUID(),
      channelId,
      senderAgentId: alpha.id,
      text: `Channel request from Alpha, ${IGNORE_FLAG_MARKER}.`,
      recipientAgentIds: [echo.id],
      sourcePaths: [],
    }),
  );
  const fromAgentSuggestion = await waitFor("the stand-in suggestion for the request from Alpha", () =>
    suggestedAfterPrompt("Channel request from Alpha"),
  );
  await waitFor("the request from Alpha to settle", channelSettled);
  await waitFor("Alpha and Echo to be idle", () => [alpha.id, echo.id].every(idle));
  await askInChannel(echo.id, "Last channel request for Echo.");
  await waitFor("the suggestion after the last channel request", () =>
    channelSuggestions().find((event) => event.text === suggestedAfterPrompt("Last channel request for Echo")),
  );
  await waitFor("the last channel request to settle", channelSettled);
  const channelRows = agents.channels.store.messages(channelId).map(({ author, message }) => ({
    author: author.kind === "member" ? "you" : "agent",
    turnId: message.turnId,
  }));
  const taskRows = agents
    .readTask(echo.id, task.id)
    .messages.map(({ author, turnId }) => ({ author: author === "user" ? "you" : author, turnId }));
  const shownInView = {
    thread: shownOnDesktop([task.threadId], taskRows),
    channel: shownOnDesktop(
      memberThreads().map(({ threadId }) => threadId),
      channelRows,
    ),
  };
  report.cases.shownInView = shownInView;
  if (shownInView.thread !== inTask.at(-1)?.text)
    report.failures.push("The desktop view does not show the suggestion of the thread.");
  if (shownInView.channel !== channelSuggestions().at(-1)?.text)
    report.failures.push("The desktop view does not show the suggestion of the channel.");
  report.cases.channel = {
    memberThreads: memberThreads(),
    first: place(channelFirst),
    whileOtherMemberWorks,
    afterLastMember: place(channelLast),
    fromAgent: {
      standInSuggestion: fromAgentSuggestion,
      suggestionEvents: channelSuggestions().length - beforeHandoff - 1,
    },
  };
  if (channelFirst.agentId !== echo.id) report.failures.push("The first channel suggestion is not from Echo.");
  if (whileOtherMemberWorks.suggestionEvents !== 0)
    report.failures.push("A suggestion event came in the channel while another member worked.");
  if (channelLast.agentId !== foxtrot.id)
    report.failures.push("The suggestion after two parallel requests is not from the last member.");
  if (report.cases.channel.fromAgent.suggestionEvents !== 0)
    report.failures.push("A suggestion event came for a channel request from another agent.");

  await waitFor("all agents to be idle", () =>
    [alpha.id, bravo.id, charlie.id, delta.id, echo.id, foxtrot.id].every(idle),
  );
  const userTurnIds = new Set(
    events
      .flatMap((event) =>
        event.type === "turn-completed" ? [event] : event.type === "thread-turn-completed" ? [event.turn] : [],
      )
      .filter((turn) => turn.origin === "user")
      .map((turn) => turn.turnId),
  );
  const inChannel = new Set(channelSuggestions());
  const withoutUserTurn = suggestions()
    .filter((event) => !inChannel.has(event) && !userTurnIds.has(event.turnId))
    .map((event) => event.turnId);
  report.cases.everySuggestionFollowsUserTurn = { suggestions: suggestions().length, withoutUserTurn };
  if (withoutUserTurn.length > 0) report.failures.push("A suggestion event has no completed user turn.");

  report.cases.errors = [...errors];
  if (errors.length > 0) report.failures.push(`Errors: ${JSON.stringify(errors)}.`);
  report.passed = report.failures.length === 0;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  report.standInLog = standInLog();
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.passed) process.exitCode = 1;
}
