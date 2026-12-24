import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { MemoryHold } from "../src/backend/agent/memory-hold";
import type { AgentClient } from "../src/backend/agent-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { type AppServerNotification, getRecord, getString, isRecord } from "../src/backend/protocol";
import { NO_PROVIDER_CREDENTIALS, requireProviderDriver } from "../src/backend/provider-drivers";
import { DesktopMemory } from "../src/main/desktop-memory";
import { installFakeAgent, readJsonl, startThread, stopClients } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/antigravity-background-command-e2e");
const WAIT_MS = 60_000;

interface LogEntry {
  event: string;
  sessionId?: string;
  text?: string;
}

interface Seen {
  method: string;
  unprompted?: boolean;
  running?: boolean;
  status?: string | null;
  text?: string;
  id?: string;
  phase?: string;
  message?: string | null;
  causeCode?: string | null;
}

interface BlockedCase {
  events: Seen[];
  failedBeforeCommandEnds: boolean;
  waitsAfterBlock: boolean;
  prompts: number;
  stepsAfterBlock: number;
}

interface Report {
  passed: boolean;
  ownChat?: {
    answered: Seen[];
    waitsWhileCommandRuns: boolean;
    woke: Seen[];
    waitsAfterWake: boolean;
    wakePrompt: string;
  };
  otherTurn?: { events: Seen[]; turnsStarted: number; listedWhileOpen: boolean; answeredWhileOpen: boolean };
  silentWake?: { events: Seen[] };
  answeredInNextTurn?: { events: Seen[]; waitsAfterTurn: boolean };
  ownReply?: { events: Seen[]; prompts: number; waitsAfterReply: boolean };
  macMemory?: { heldAtWarning: boolean; heldAtCritical: boolean };
  safetyBlock?: Record<string, BlockedCase>;
  blockedOwnReply?: { events: Seen[] };
  quotedSafetyBlock?: { events: Seen[] };
  safetyBlockRequestError?: { events: Seen[] };
  rateLimitQuotingBlock?: { events: Seen[] };
  failure?: string;
}

const root = await mkdtemp(join(tmpdir(), "openbot-antigravity-background-command-e2e-"));
process.env.GEMINI_HOME = join(root, "gemini");
const finishDir = join(root, "finished");
await mkdir(finishDir, { recursive: true });
const report: Report = { passed: false };
const clients: AgentClient[] = [];

async function waitFor(check: () => boolean | Promise<boolean>, what: string): Promise<void> {
  const deadline = Date.now() + WAIT_MS;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error(`Timed out: ${what}.`);
    await new Promise((settle) => setTimeout(settle, 25));
  }
}

function record(client: AgentClient, thread: string): Seen[] {
  const seen: Seen[] = [];
  client.on("notification", (notification: AppServerNotification) => {
    const params = notification.params;
    if (getString(params, "threadId") !== thread || !isRecord(params)) return;
    if (notification.method === "turn/started")
      seen.push({ method: "turn/started", unprompted: params.unprompted === true });
    if (notification.method === "openbot/background-work")
      seen.push({ method: "background-work", running: params.running === true });
    if (notification.method === "turn/completed")
      seen.push({ method: "turn/completed", status: getString(getRecord(params, "turn"), "status") });
    if (notification.method === "error")
      seen.push({ method: "error", message: getString(params, "message"), causeCode: getString(params, "causeCode") });
    if (notification.method === "item/completed") {
      const text = getString(params.item, "text");
      const id = getString(params.item, "id") ?? "";
      const phase = getString(params.item, "phase") ?? "";
      if (text) seen.push({ method: "item/completed", text, id, phase });
    }
  });
  return seen;
}

async function open(
  name: string,
  env: Record<string, string> = {},
): Promise<{ client: AgentClient; log: string; thread: string }> {
  const executable = join(root, name, "bin", "antigravity");
  const log = join(root, name, "agent.jsonl");
  await installFakeAgent(executable, "antigravity-background-command", {
    FAKE_LOG: log,
    FAKE_FINISH_DIR: finishDir,
    ...env,
  });
  const client = requireProviderDriver("antigravity").createClient(
    { executable, version: "1.5.14", source: "managed" },
    10_000,
    NO_PROVIDER_CREDENTIALS,
  );
  clients.push(client);
  client.on("request", (request) =>
    client.respondError(request.id, { code: -32601, message: `The test does not answer ${request.method}.` }),
  );
  client.start();
  const thread = await startThread(client, { cwd: root });
  return { client, log, thread };
}

async function startTurn(
  client: AgentClient,
  thread: string,
  wakeAfterCommands: boolean,
  text = "linger",
): Promise<string> {
  const turnId = await runCauseEffect(
    client.request(
      "turn/start",
      {
        threadId: thread,
        input: [{ type: "text", text, text_elements: [] }],
        ...(wakeAfterCommands ? { wakeAfterCommands } : {}),
      },
      (value) => getString(getRecord(value, "turn"), "id"),
    ),
  );
  if (!turnId) throw new Error("turn/start answers no turn id.");
  return turnId;
}

const completions = (seen: Seen[]) => seen.filter((entry) => entry.method === "turn/completed").length;
const waits = (client: AgentClient, thread: string) =>
  client.wakesAfterBackgroundWork ? runCauseEffect(client.wakesAfterBackgroundWork(thread)) : Promise.resolve(false);
const lists = async (log: string) => (await readJsonl<LogEntry>(log)).filter((entry) => entry.event === "list").length;
const prompted = async (log: string) => (await readJsonl<LogEntry>(log)).filter((entry) => entry.event === "prompt");
const SAFETY_BLOCK = "This request was blocked by Gemini's filters. Try again with a different request.";

const SPLIT_BLOCK = [SAFETY_BLOCK.slice(0, 21), SAFETY_BLOCK.slice(21, 45), SAFETY_BLOCK.slice(45)];

async function blockedTurn(
  name: string,
  chunks: (string | { messageId: string; text: string })[],
  wakeAfterCommands: boolean,
  continues: "prompt" | "self" = "prompt",
): Promise<BlockedCase> {
  const blocked = await open(name, { FAKE_ANSWER: JSON.stringify(chunks), FAKE_CONTINUES: continues });
  const events = record(blocked.client, blocked.thread);
  await startTurn(blocked.client, blocked.thread, wakeAfterCommands);
  await waitFor(() => completions(events) === 1, `the blocked turn ${name} ends`);
  const failedBeforeCommandEnds = (await prompted(blocked.log)).length === 1;
  assert.ok(failedBeforeCommandEnds, "A blocked turn must not wait for its command or prompt again.");
  assert.equal(events.find((entry) => entry.method === "turn/completed")?.status, "failed");
  const error = events.find((entry) => entry.method === "error");
  assert.equal(error?.causeCode, "content_blocked");
  assert.match(error?.message ?? "", /^Gemini blocked this message because of its safety rules\./u);
  const waitsAfterBlock = await waits(blocked.client, blocked.thread);
  assert.equal(waitsAfterBlock, false, "A blocked turn must not wake when its command ends.");
  const prompts = (await prompted(blocked.log)).length;
  assert.equal(prompts, 1);
  await writeFile(join(finishDir, (await prompted(blocked.log))[0]?.sessionId ?? ""), "");
  const afterCommand = async () =>
    (await readJsonl<LogEntry>(blocked.log)).filter(({ event }) => event === "stayed-stopped" || event === "step");
  await waitFor(async () => (await afterCommand()).length > 0, `the command of ${name} ends`);
  const stepsAfterBlock = (await afterCommand()).filter(({ event }) => event === "step").length;
  assert.equal(stepsAfterBlock, 0, "A blocked agent must run no more steps when its command ends.");
  assert.equal(events.filter((entry) => entry.method === "turn/started").length, 1);
  return { events, failedBeforeCommandEnds, waitsAfterBlock, prompts, stepsAfterBlock };
}

try {
  const own = await open("own-chat");
  const ownSeen = record(own.client, own.thread);
  await startTurn(own.client, own.thread, true);
  await waitFor(() => completions(ownSeen) === 1, "the chat turn completes while its command runs");
  const answered = [...ownSeen];
  const listedAtAnswer = await lists(own.log);
  assert.deepEqual(
    answered.filter((entry) => entry.method !== "item/completed"),
    [
      { method: "turn/started", unprompted: false },
      { method: "background-work", running: true },
      { method: "turn/completed", status: "completed" },
    ],
  );
  assert.ok(
    answered.some((entry) => entry.text === "The report is ready."),
    "The answer must show at once.",
  );
  const waitsWhileCommandRuns = await waits(own.client, own.thread);
  assert.equal(waitsWhileCommandRuns, true);
  const sessionId = (await readJsonl<LogEntry>(own.log)).find((entry) => entry.event === "prompt")?.sessionId ?? "";
  assert.ok(sessionId, "The fake agent did not log the prompt.");
  await waitFor(async () => (await lists(own.log)) > listedAtAnswer, "the idle chat checks the session");
  await writeFile(join(finishDir, sessionId), "");
  await waitFor(() => completions(ownSeen) === 2, "a wake turn reads the finished command");
  const woke = ownSeen.slice(answered.length);
  assert.deepEqual(
    woke.filter((entry) => entry.method !== "item/completed"),
    [
      { method: "background-work", running: false },
      { method: "turn/started", unprompted: true },
      { method: "turn/completed", status: "completed" },
    ],
  );
  assert.ok(woke.some((entry) => entry.text === "The command finished."));
  const wakePrompt = (await readJsonl<LogEntry>(own.log)).filter((entry) => entry.event === "prompt")[1]?.text ?? "";
  assert.match(wakePrompt, /<openbot_background_wake>/u);
  const waitsAfterWake = await waits(own.client, own.thread);
  assert.equal(waitsAfterWake, false);
  report.ownChat = { answered, waitsWhileCommandRuns, woke, waitsAfterWake, wakePrompt };

  const other = await open("other-turn");
  const otherSeen = record(other.client, other.thread);
  await startTurn(other.client, other.thread, false);
  const otherSession = await (async () => {
    await waitFor(
      async () => (await readJsonl<LogEntry>(other.log)).some((entry) => entry.event === "prompt"),
      "the other turn reaches the agent",
    );
    return (await readJsonl<LogEntry>(other.log)).find((entry) => entry.event === "prompt")?.sessionId ?? "";
  })();
  await waitFor(async () => (await lists(other.log)) > 0, "the open turn checks the session");
  const listedWhileOpen = completions(otherSeen) === 0;
  assert.ok(listedWhileOpen, "A turn outside the agent's own chat must keep waiting for its command.");
  const answeredWhileOpen = otherSeen.some(
    (entry) =>
      entry.method === "item/completed" && entry.text === "The report is ready." && entry.phase === "commentary",
  );
  assert.ok(answeredWhileOpen, "The text before the wait must be a complete step while the turn waits.");
  assert.ok(
    !otherSeen.some((entry) => entry.phase === "final_answer"),
    "The text before the wait must not show as the reply while the turn waits.",
  );
  await writeFile(join(finishDir, otherSession), "");
  await waitFor(() => completions(otherSeen) === 1, "the other turn continues after the command");
  const turnsStarted = otherSeen.filter((entry) => entry.method === "turn/started").length;
  assert.equal(turnsStarted, 1);
  assert.ok(!otherSeen.some((entry) => entry.method === "background-work"));
  assert.ok(otherSeen.some((entry) => entry.text?.includes("The command finished.")));
  assert.equal(
    otherSeen.filter((entry) => entry.text?.includes("The report is ready.")).length,
    1,
    "The answer must complete once.",
  );
  assert.deepEqual(
    otherSeen.filter((entry) => entry.phase === "final_answer").map((entry) => entry.text),
    ["The command finished."],
    "Only the reply after the wake must show as the reply.",
  );
  report.otherTurn = { events: otherSeen, turnsStarted, listedWhileOpen, answeredWhileOpen };

  const silent = await open("silent-wake", { FAKE_SILENT_WAKE: "1" });
  const silentSeen = record(silent.client, silent.thread);
  await startTurn(silent.client, silent.thread, false);
  await waitFor(
    async () => (await readJsonl<LogEntry>(silent.log)).some((entry) => entry.event === "prompt"),
    "the silent turn reaches the agent",
  );
  const silentSession =
    (await readJsonl<LogEntry>(silent.log)).find((entry) => entry.event === "prompt")?.sessionId ?? "";
  await waitFor(async () => (await lists(silent.log)) > 0, "the silent turn checks the session");
  await writeFile(join(finishDir, silentSession), "");
  await waitFor(() => completions(silentSeen) === 1, "the silent turn ends after the command");
  const reportItems = silentSeen.filter((entry) => entry.text === "The report is ready.");
  assert.deepEqual(
    reportItems.map((entry) => entry.phase),
    ["commentary", "final_answer"],
    "The text before the wait must become the reply when the wake writes none.",
  );
  assert.equal(reportItems[0]?.id, reportItems[1]?.id, "The reply must replace the step, not add a message.");
  assert.equal(silentSeen.filter((entry) => entry.phase === "final_answer").length, 1);
  report.silentWake = { events: silentSeen };

  const next = await open("next-turn");
  const nextSeen = record(next.client, next.thread);
  await startTurn(next.client, next.thread, true);
  await waitFor(() => completions(nextSeen) === 1, "the chat turn completes while its command runs");
  assert.equal(await waits(next.client, next.thread), true);
  const beforeStatus = nextSeen.length;
  await startTurn(next.client, next.thread, true, "status");
  await waitFor(() => completions(nextSeen) === 2, "the next turn reads the finished command");
  const statusEvents = nextSeen.slice(beforeStatus);
  assert.ok(statusEvents.some((entry) => entry.text === "The command already finished."));
  assert.ok(
    !statusEvents.some((entry) => entry.method === "background-work" && entry.running),
    "A command that the next turn saw finish must not show the wait again.",
  );
  const waitsAfterTurn = await waits(next.client, next.thread);
  assert.equal(waitsAfterTurn, false);
  report.answeredInNextTurn = { events: statusEvents, waitsAfterTurn };

  const replying = await open("own-reply", { FAKE_OWN_REPLY: "1" });
  const replySeen = record(replying.client, replying.thread);
  await startTurn(replying.client, replying.thread, true);
  await waitFor(() => completions(replySeen) === 1, "the chat turn completes while its command runs");
  const replyAnswered = replySeen.length;
  const listedBeforeReply = await lists(replying.log);
  await waitFor(async () => (await lists(replying.log)) > listedBeforeReply, "the idle chat checks the session");
  const replySession =
    (await readJsonl<LogEntry>(replying.log)).find((entry) => entry.event === "prompt")?.sessionId ?? "";
  await writeFile(join(finishDir, replySession), "");
  await waitFor(() => completions(replySeen) === 2, "the agent's own reply after the command shows in a turn");
  const replyEvents = replySeen.slice(replyAnswered);
  assert.deepEqual(
    replyEvents.filter((entry) => entry.method !== "item/completed"),
    [
      { method: "background-work", running: false },
      { method: "turn/started", unprompted: true },
      { method: "turn/completed", status: "completed" },
    ],
  );
  assert.equal(replyEvents.filter((entry) => entry.text === "The command finished by itself.").length, 1);
  const prompts = (await readJsonl<LogEntry>(replying.log)).filter((entry) => entry.event === "prompt").length;
  assert.equal(prompts, 1, "An agent that replies by itself must not get the wake prompt.");
  const waitsAfterReply = await waits(replying.client, replying.thread);
  assert.equal(waitsAfterReply, false);
  report.ownReply = { events: replyEvents, prompts, waitsAfterReply };

  const lowOnMemory = await open("mac-memory");
  const memorySeen = record(lowOnMemory.client, lowOnMemory.thread);
  await startTurn(lowOnMemory.client, lowOnMemory.thread, true);
  await waitFor(() => completions(memorySeen) === 1, "the chat turn completes while its command runs");
  let pressure = 2;
  let quietReleases = 0;
  const memory = new DesktopMemory({
    onError: (message) => assert.fail(message),
    readPressure: Effect.sync(() => pressure),
  });
  const hold = new MemoryHold({
    memory,
    hooks: {
      scheduleAll: () => {},
      retryWaiting: () => {},
      releaseIdleThreads: () => lowOnMemory.client.releaseIdleThreads?.() ?? Effect.void,
      releaseQuietBackgroundThreads: () => {
        quietReleases += 1;
        return lowOnMemory.client.releaseQuietBackgroundThreads?.() ?? Effect.void;
      },
      releaseIdleBrowserTabs: () => Effect.void,
      emitError: (code) => assert.fail(code),
    },
  });
  const realNow = Date.now;
  const laterBy = 11 * 60_000;
  try {
    hold.start();
    Date.now = () => realNow() + laterBy;
    await Effect.runPromise(memory.tick());
    const heldAtWarning = await waits(lowOnMemory.client, lowOnMemory.thread);
    assert.equal(quietReleases, 0);
    assert.equal(heldAtWarning, true, "A macOS memory warning must not stop a command that runs.");
    pressure = 4;
    await Effect.runPromise(memory.tick());
    await waitFor(
      async () => !(await waits(lowOnMemory.client, lowOnMemory.thread)),
      "critical memory closes the session that is quiet for 10 minutes",
    );
    report.macMemory = { heldAtWarning, heldAtCritical: false };
  } finally {
    Date.now = realNow;
    await Effect.runPromise(hold.dispose());
  }

  report.safetyBlock = {
    channelTurn: await blockedTurn("blocked-channel", [SAFETY_BLOCK], false),
    splitNotice: await blockedTurn("blocked-split", SPLIT_BLOCK, false),
    noticeAfterText: await blockedTurn("blocked-after-text", ["I read the log.", SAFETY_BLOCK], false),
    splitAfterText: await blockedTurn("blocked-split-after-text", ["I read the log.", ...SPLIT_BLOCK], false),
    splitNewMessage: await blockedTurn(
      "blocked-split-new-message",
      [
        { messageId: "step-2", text: "The log is here" },
        ...SPLIT_BLOCK.map((text, index) => ({ messageId: "step-3", text: index === 0 ? `\n\n${text}` : text })),
      ],
      false,
    ),
    ownChat: await blockedTurn("blocked-own-chat", [SAFETY_BLOCK], true),
    wakesItselfInChannel: await blockedTurn("blocked-self-channel", [SAFETY_BLOCK], false, "self"),
    wakesItselfInOwnChat: await blockedTurn("blocked-self-own-chat", [SAFETY_BLOCK], true, "self"),
  };

  const blockedReply = await open("blocked-own-reply", { FAKE_OWN_REPLY: "1", FAKE_OWN_REPLY_TEXT: SAFETY_BLOCK });
  const blockedReplyEvents = record(blockedReply.client, blockedReply.thread);
  await startTurn(blockedReply.client, blockedReply.thread, true);
  await waitFor(() => completions(blockedReplyEvents) === 1, "the chat turn completes while its command runs");
  const listedBeforeBlock = await lists(blockedReply.log);
  await waitFor(async () => (await lists(blockedReply.log)) > listedBeforeBlock, "the idle chat checks the session");
  await writeFile(join(finishDir, (await prompted(blockedReply.log))[0]?.sessionId ?? ""), "");
  await waitFor(() => completions(blockedReplyEvents) === 2, "the blocked reply of the agent ends");
  assert.equal(blockedReplyEvents.findLast((entry) => entry.method === "turn/completed")?.status, "failed");
  assert.equal(blockedReplyEvents.find((entry) => entry.method === "error")?.causeCode, "content_blocked");
  assert.ok(!blockedReplyEvents.some((entry) => entry.text?.includes("This request was blocked")));
  assert.ok(
    (await readJsonl<LogEntry>(blockedReply.log)).some((entry) => entry.event === "cancel"),
    "A block in the agent's own reply must cancel the agent.",
  );
  report.blockedOwnReply = { events: blockedReplyEvents };

  const quoting = await open("quoted-block", { FAKE_ANSWER: JSON.stringify(['Gemini said: "', `${SAFETY_BLOCK}"`]) });
  const quoteEvents = record(quoting.client, quoting.thread);
  await startTurn(quoting.client, quoting.thread, false);
  const quoteSession = await (async () => {
    await waitFor(async () => (await prompted(quoting.log)).length > 0, "the quoting turn reaches the agent");
    return (await prompted(quoting.log))[0]?.sessionId ?? "";
  })();
  await waitFor(async () => (await lists(quoting.log)) > 0, "the quoting turn checks the session");
  assert.equal(completions(quoteEvents), 0, "A quoted notice must not end the turn.");
  await writeFile(join(finishDir, quoteSession), "");
  await waitFor(() => completions(quoteEvents) === 1, "the quoting turn continues after the command");
  assert.equal(quoteEvents.find((entry) => entry.method === "turn/completed")?.status, "completed");
  assert.ok(!quoteEvents.some((entry) => entry.method === "error"), "A quoted notice must not fail the turn.");
  report.quotedSafetyBlock = { events: quoteEvents };

  const refused = await open("blocked-request-error", { FAKE_PROMPT_ERROR: `Internal error: ${SAFETY_BLOCK}` });
  const refusedEvents = record(refused.client, refused.thread);
  await startTurn(refused.client, refused.thread, false);
  await waitFor(() => completions(refusedEvents) === 1, "the refused turn ends");
  const refusedError = refusedEvents.find((entry) => entry.method === "error");
  assert.equal(refusedError?.causeCode, "content_blocked", "A refused request must not move to a backup model.");
  assert.match(refusedError?.message ?? "", /^Gemini blocked this message because of its safety rules\./u);
  report.safetyBlockRequestError = { events: refusedEvents };

  const limited = await open("rate-limit-quoting-block", {
    FAKE_PROMPT_ERROR: `Internal error: RESOURCE_EXHAUSTED after the model wrote "${SAFETY_BLOCK}"`,
  });
  const limitedEvents = record(limited.client, limited.thread);
  await startTurn(limited.client, limited.thread, false);
  await waitFor(() => completions(limitedEvents) === 1, "the rate-limited turn ends");
  const limitedError = limitedEvents.find((entry) => entry.method === "error");
  assert.equal(limitedError?.causeCode, "rate_limit", "A rate limit that quotes the notice must keep its cause.");
  assert.doesNotMatch(limitedError?.message ?? "", /safety rules/u);
  report.rateLimitQuotingBlock = { events: limitedEvents };

  report.passed = true;
} catch (error) {
  report.failure = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await stopClients(clients);
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
