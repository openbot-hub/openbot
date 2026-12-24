import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { agentProviderName } from "@openbot/contracts/agent-providers";
import { AGENT_PROVIDERS, type AgentEvent, PLAN_CONTINUATION_ITEM_TYPE } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/codex-midturn-compaction-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-midturn-compaction-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const fakeLog = join(root, "codex.jsonl");
const releaseReportFile = join(root, "release-report");
const releaseJoinFile = join(root, "release-join");
const releaseRefusedFile = join(root, "release-refused");
const releaseQuietFile = join(root, "release-quiet");
const releaseBusyFile = join(root, "release-busy");
const releaseHoldFile = join(root, "release-hold");
const NOTE_MARKER = "OpenBot note, not a message from the user";
const CODEX_ERROR = "Error running remote compact task: Connection failed: error sending request";
const COMPACTION_TIMEOUT_MS = 200;
const AUTO_COMPACT_LIMIT = 30_000;
const CONTEXT_WINDOW = 100_000;

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

type FakeTurn =
  | "ok"
  | "fail"
  | "stall"
  | "loop"
  | "refused"
  | "ask"
  | "askThenCompact"
  | "compact"
  | "compactThenSteer"
  | "hold"
  | "busy"
  | "report"
  | "join"
  | "answerRefused"
  | "answerCompact"
  | "answerQuiet"
  | "quiet";
const turns = (...list: FakeTurn[]) => `<<TURNS${JSON.stringify(list)}TURNS>>`;
const asks = (...list: { recipientAgentIds: string[]; text: string }[]) =>
  `<<ASKS${Buffer.from(JSON.stringify(list)).toString("base64")}ASKS>>`;
const TEAMMATE_RESULT = "RESULT-42: the build passes.";

const FAKE_CODEX = `#!/usr/bin/env node
const fs = require("node:fs");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.167.0\\n");
  process.exit(0);
}
const LOG = ${JSON.stringify(fakeLog)};
const NOTE = ${JSON.stringify(NOTE_MARKER)};
const CODEX_ERROR = ${JSON.stringify(CODEX_ERROR)};
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
let buffer = "";
let threads = 0;
let count = 0;
const scripts = new Map();
const stalled = new Set();
const looping = new Set();
const toolCalls = new Map();
const steerable = new Set();
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const log = (entry) => fs.appendFileSync(LOG, JSON.stringify(entry) + "\\n");
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const compaction = (threadId, turnId) => {
  const item = { type: "contextCompaction", id: "compact-" + turnId };
  write({ method: "item/started", params: { threadId, turnId, item } });
};
const tokenUsage = { total: { totalTokens: 30000 }, last: { totalTokens: 30000 }, modelContextWindow: ${CONTEXT_WINDOW} };
const askTeammates = (threadId, turnId, calls, done) => {
  const call = calls.shift();
  if (!call) return done();
  const id = "tool-" + turnId + "-" + calls.length;
  toolCalls.set(id, () => askTeammates(threadId, turnId, calls, done));
  const tool = { name: "openbot.send_message", arguments: { ...call, expectsReply: true } };
  write({ id, method: "item/tool/call", params: { threadId, turnId, callId: "call-" + id, namespace: "openbot", tool: "tool_call", arguments: tool } });
};
const compactThen = (next) => (threadId, turnId) => {
  compaction(threadId, turnId);
  write({ method: "item/completed", params: { threadId, turnId, item: { type: "contextCompaction", id: "compact-" + turnId } } });
  log({ method: "compaction", threadId, turnId });
  next(threadId, turnId);
};
const compactThenFinish = compactThen(finish);
const finishAfter = (file, threadId, turnId, text) => {
  if (!fs.existsSync(file)) return setTimeout(() => finishAfter(file, threadId, turnId, text), 20);
  finish(threadId, turnId, text);
};
const run = (threadId, turnId, kind, text) => {
  if (kind === "busy") return finishAfter(${JSON.stringify(releaseBusyFile)}, threadId, turnId);
  if (kind === "hold") return finishAfter(${JSON.stringify(releaseHoldFile)}, threadId, turnId);
  if (kind === "report")
    return finishAfter(${JSON.stringify(releaseReportFile)}, threadId, turnId, ${JSON.stringify(`${TEAMMATE_RESULT} ${turns("compactThenSteer")}`)});
  if (kind === "join") return finishAfter(${JSON.stringify(releaseJoinFile)}, threadId, turnId, "The disk is full.");
  if (kind === "answerRefused")
    return finishAfter(${JSON.stringify(releaseRefusedFile)}, threadId, turnId, ${JSON.stringify(`RESULT-7. ${turns("refused")}`)});
  if (kind === "answerQuiet")
    return finishAfter(${JSON.stringify(releaseQuietFile)}, threadId, turnId, ${JSON.stringify(`RESULT-5. ${turns("quiet")}`)});
  if (kind === "quiet") {
    const id = "tool-" + turnId;
    toolCalls.set(id, () => write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } }));
    const tool = { name: "openbot.routine_no_update", arguments: {} };
    return write({ id, method: "item/tool/call", params: { threadId, turnId, callId: "call-" + id, namespace: "openbot", tool: "tool_call", arguments: tool } });
  }
  if (kind === "answerCompact") return finish(threadId, turnId, ${JSON.stringify(`RESULT-9. ${turns("compact")}`)});
  if (kind === "compactThenSteer") return compactThen(() => steerable.add(turnId))(threadId, turnId);
  if (kind === "compact") return compactThenFinish(threadId, turnId);
  if (kind === "ask" || kind === "askThenCompact") {
    const calls = JSON.parse(Buffer.from(/<<ASKS(.*?)ASKS>>/.exec(text)[1], "base64").toString("utf8"));
    return askTeammates(threadId, turnId, calls, () => (kind === "ask" ? finish : compactThenFinish)(threadId, turnId));
  }
  if (kind === "refused") {
    const error = { message: "The model refused the turn." };
    return write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "failed", error } } });
  }
  write({ method: "thread/tokenUsage/updated", params: { threadId, turnId, tokenUsage } });
  const work = { type: "commandExecution", id: "command-" + turnId, command: "ls", status: "completed", aggregatedOutput: "" };
  write({ method: "item/completed", params: { threadId, turnId, item: work } });
  if (kind === "fail") {
    compaction(threadId, turnId);
    return setTimeout(() => {
      const error = { message: CODEX_ERROR, codexErrorInfo: { responseStreamConnectionFailed: { httpStatusCode: null } } };
      write({ method: "error", params: { threadId, turnId, error, willRetry: false } });
      write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "failed", error } } });
    }, 50);
  }
  if (kind === "stall") {
    compaction(threadId, turnId);
    return stalled.add(turnId);
  }
  if (kind === "loop") {
    let left = 20;
    looping.add(turnId);
    const again = () => {
      if (!looping.has(turnId)) return;
      if (left-- === 0) {
        looping.delete(turnId);
        return finish(threadId, turnId);
      }
      const item = { type: "contextCompaction", id: "compact-" + turnId + "-" + left };
      write({ method: "item/started", params: { threadId, turnId, item } });
      log({ method: "compaction", threadId, turnId });
      setTimeout(() => {
        if (!looping.has(turnId)) return;
        write({ method: "item/completed", params: { threadId, turnId, item } });
        const usage = { total: { totalTokens: 60000 }, last: { totalTokens: 60000 }, modelContextWindow: 100000 };
        write({ method: "thread/tokenUsage/updated", params: { threadId, turnId, tokenUsage: usage } });
        setTimeout(again, 10);
      }, 10);
    };
    return again();
  }
  finish(threadId, turnId);
};
function finish(threadId, turnId, text = "Done.") {
  setTimeout(() => {
    const item = { type: "agentMessage", id: "message-" + turnId, text, phase: "final_answer" };
    write({ method: "item/completed", params: { threadId, turnId, item } });
    write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
  }, 20);
}
const answer = (message) => {
  const params = message.params || {};
  switch (message.method) {
    case "initialize": return write({ id: message.id, result: {} });
    case "account/read": return write({ id: message.id, result: { account: { type: "chatgpt", email: "codex@example.com" } } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: "gpt-6-luna", displayName: "GPT-6 Luna" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": {
      if (!params.cwd) return write({ id: message.id, result: config });
      const limited = { ...config, config: { ...config.config, model_auto_compact_token_limit: ${AUTO_COMPACT_LIMIT} } };
      return setTimeout(() => write({ id: message.id, result: limited }), 50);
    }
    case "config/batchWrite": return write({ id: message.id, result: {} });
    case "thread/start": return write({ id: message.id, result: { thread: { id: "thread-" + (++threads), turns: [] } } });
    case "thread/resume":
      write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
      return write({ method: "thread/tokenUsage/updated", params: { threadId: params.threadId, turnId: "turn-saved", tokenUsage } });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/turns/list":
    case "thread/items/list": return write({ id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/start": {
      const turnId = "turn-" + (++count);
      const text = (params.input || []).map((item) => item.text || "").join("\\n");
      const note = text.split("</openbot_teammate_requests>").at(-1).includes(NOTE);
      if (!note) {
        const named = [...text.split("--- current message ---").at(-1).matchAll(/<<TURNS([\\s\\S]*?)TURNS>>/g)].at(-1);
        scripts.set(params.threadId, named ? JSON.parse(named[1]) : []);
      }
      const kind = (scripts.get(params.threadId) || []).shift() || "ok";
      log({ method: "turn", threadId: params.threadId, turnId, note, kind, text });
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      return run(params.threadId, turnId, kind, text);
    }
    case "turn/steer": {
      if (!steerable.delete(params.expectedTurnId)) break;
      log({ method: "steer", threadId: params.threadId, turnId: params.expectedTurnId });
      write({ id: message.id, result: { turnId: params.expectedTurnId } });
      const item = { type: "userMessage", id: "user-" + params.expectedTurnId, content: params.input };
      write({ method: "item/started", params: { threadId: params.threadId, turnId: params.expectedTurnId, item } });
      write({ method: "item/completed", params: { threadId: params.threadId, turnId: params.expectedTurnId, item } });
      return finish(params.threadId, params.expectedTurnId);
    }
    case "thread/compact/start": {
      write({ id: message.id, result: {} });
      const turnId = "turn-" + (++count);
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      write({ method: "item/completed", params: { threadId: params.threadId, turnId, item: { type: "contextCompaction", id: "compact-" + turnId } } });
      log({ method: "compaction", threadId: params.threadId, turnId });
      return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: turnId, status: "completed" } } });
    }
    case "turn/interrupt": {
      log({ method: "interrupt", threadId: params.threadId, turnId: params.turnId, stalled: stalled.has(params.turnId) });
      stalled.delete(params.turnId);
      looping.delete(params.turnId);
      write({ id: message.id, result: {} });
      return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: params.turnId, status: "interrupted" } } });
    }
  }
  return write({ id: message.id, error: { code: -32601, message: "Method not found: " + message.method } });
};
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline = buffer.indexOf("\\n");
  while (newline >= 0) {
    const line = buffer.slice(0, newline);
    buffer = buffer.slice(newline + 1);
    if (line) {
      const message = JSON.parse(line);
      if (message.method && message.id !== undefined) answer(message);
      else if (!message.method && toolCalls.has(message.id)) {
        const next = toolCalls.get(message.id);
        toolCalls.delete(message.id);
        next();
      }
    }
    newline = buffer.indexOf("\\n");
  }
});
`;

const report: {
  compactionRunDeadlineMs: number;
  checks: { name: string; passed: boolean; detail?: unknown }[];
  passed: boolean;
  checkedAt?: string;
  error?: string;
} = { compactionRunDeadlineMs: COMPACTION_TIMEOUT_MS * 10, checks: [], passed: false };

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unused,
  endTakeover: () => {},
  resolveUploadTarget: unused,
  handleDynamicTool: unused,
  userControlTabFor: () => null,
  awaitUserControlRelease: unused,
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

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 20_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

interface LoggedEntry {
  method: "turn" | "interrupt" | "compaction" | "steer";
  threadId: string;
  turnId: string;
  note?: boolean;
  kind?: FakeTurn;
  text?: string;
  stalled?: boolean;
}

function logged(): LoggedEntry[] {
  try {
    return completeLines(readFileSync(fakeLog, "utf8"))
      .filter(Boolean)
      .map((line): LoggedEntry => JSON.parse(line));
  } catch {
    return [];
  }
}

async function check(name: string, run: () => Promise<unknown>) {
  const detail = await run();
  report.checks.push({ name, passed: true, detail });
}

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const events: AgentEvent[] = [];
function newService() {
  const created = new AgentService({
    store,
    mailbox,
    browser,
    preferredProvider: "codex",
    offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
    contextCompactionTimeoutMs: COMPACTION_TIMEOUT_MS,
  });
  created.on("event", (event) => events.push(event));
  return created;
}
let service = newService();

const ended = (status: string | undefined) =>
  status === "completed" || status === "failed" || status === "interrupted" || status === "cancelled";

async function newAgent(name: string) {
  const agent = await runCauseEffect(
    service.createAgent({
      name,
      description: "Checks a compaction that loses the connection.",
      avatarSeed: name.toLowerCase(),
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await waitFor(`${name}'s first turn`, () =>
    service.listQueue(agent.id).deliveries.every((delivery) => ended(delivery.status)),
  );
  return agent;
}

async function request(name: string, script: FakeTurn[], existing?: { id: string }) {
  const agent = existing ?? (await newAgent(name));
  const mark = logged().length;
  const since = events.length;
  const startedAt = Date.now();
  const receipt = await runCauseEffect(
    service.sendMessage({ agentId: agent.id, text: `Do the work. ${turns(...script)}`, attachmentDraftIds: [] }),
  );
  const deliveryId = receipt.deliveries[0]?.id;
  assert.ok(deliveryId, "The message has a delivery.");
  const status = await waitFor(`${name}'s request to end`, () => {
    const value = mailbox.getDelivery(deliveryId)?.delivery.status;
    return ended(value) ? value : null;
  });
  const threadId = store.list().find((entry) => entry.id === agent.id)?.threadId ?? null;
  const messages = database.readConversation(agent.id, threadId).messages;
  const entries = logged().slice(mark);
  return {
    agent,
    status,
    threadIds: entries.filter((entry) => entry.method === "turn").map((entry) => entry.threadId),
    durationMs: Date.now() - startedAt,
    deliveryError: mailbox.getDelivery(deliveryId)?.delivery.error ?? null,
    turns: entries.filter((entry) => entry.method === "turn").map(({ kind, note }) => ({ kind, note })),
    interrupts: entries.filter((entry) => entry.method === "interrupt").map(({ stalled }) => ({ stalled })),
    compactions: entries.filter((entry) => entry.method === "compaction").length,
    continuationTexts: entries
      .filter((entry) => entry.method === "turn" && entry.note)
      .map((entry) => entry.text ?? ""),
    lines: messages.filter((message) => message.itemType === PLAN_CONTINUATION_ITEM_TYPE).map((line) => line.text),
    errors: events
      .slice(since)
      .flatMap((event) => (event.type === "error" && event.agentId === agent.id ? [event.message] : [])),
  };
}

const continuesLine = sourceText("status.agent.compactionContinues");
const plainError = sourceText("error.agent.compactionConnectionLost");
const loopError = sourceText("error.agent.compactionLoopStopped", { provider: agentProviderName("codex") });
const freshSessionError = sourceText("error.agent.compactionLoopFreshSession", {
  provider: agentProviderName("codex"),
});

try {
  await runCauseEffect(service.initialize());

  await check("a compaction that fails on the connection continues the turn once", async () => {
    const result = await request("Failed", ["fail", "ok"]);
    assert.equal(result.status, "completed", "The request did not complete.");
    assert.deepEqual(result.turns, [
      { kind: "fail", note: false },
      { kind: "ok", note: true },
    ]);
    assert.ok(
      result.continuationTexts.every((text) => !text.includes("Do the work.")),
      "The continuation sent the message again.",
    );
    assert.deepEqual(result.lines, [continuesLine]);
    assert.deepEqual(result.errors, [], "An error showed.");
    return result;
  });

  await check("a compaction that sends nothing is stopped at the deadline, then continues", async () => {
    const result = await request("Stalled", ["stall", "ok"]);
    assert.equal(result.status, "completed", "The request did not complete.");
    assert.deepEqual(result.interrupts, [{ stalled: true }], "OpenBot did not stop the stalled turn.");
    assert.deepEqual(result.turns, [
      { kind: "stall", note: false },
      { kind: "ok", note: true },
    ]);
    assert.ok(result.durationMs >= report.compactionRunDeadlineMs, "The turn stopped before the deadline.");
    assert.deepEqual(result.lines, [continuesLine]);
    assert.deepEqual(result.errors, [], "An error showed.");
    return result;
  });

  await check("a second failure shows the error in plain words and does not continue", async () => {
    const result = await request("Twice", ["fail", "fail", "ok"]);
    assert.equal(result.status, "failed", "The request did not fail.");
    assert.deepEqual(result.turns, [
      { kind: "fail", note: false },
      { kind: "fail", note: true },
    ]);
    assert.deepEqual(result.errors, [plainError], "The error is not the plain text.");
    assert.equal(result.deliveryError, plainError);
    return result;
  });

  await check(
    "a turn that compacts again and again is stopped, and the next message gets a fresh session",
    async () => {
      const result = await request("Looping", ["loop", "ok"]);
      assert.equal(result.status, "failed", "The request did not fail.");
      assert.equal(result.compactions, 3, "OpenBot did not stop the loop at its third compaction.");
      assert.equal(result.interrupts.length, 1, "OpenBot did not stop the turn once.");
      assert.deepEqual(result.turns, [{ kind: "loop", note: false }], "The stopped turn continued.");
      assert.deepEqual(result.errors, [freshSessionError], "The error does not say that a fresh session starts.");
      assert.equal(result.deliveryError, freshSessionError);
      const next = await request("Looping", ["ok"], result.agent);
      assert.notEqual(next.threadIds[0], result.threadIds[0], "The next message went to the full session again.");
      assert.equal(next.status, "completed", "The next message did not complete.");
      assert.deepEqual(next.turns, [{ kind: "ok", note: false }]);
      assert.deepEqual(next.errors, [], "An error showed.");
      return { result, next };
    },
  );

  await check("a fresh session that loops again is stopped without another fresh session", async () => {
    const first = await request("Again", ["loop"]);
    assert.deepEqual(first.errors, [freshSessionError]);
    const second = await request("Again", ["loop"], first.agent);
    assert.notEqual(second.threadIds[0], first.threadIds[0], "The second message did not get a fresh session.");
    assert.equal(second.status, "failed", "The second request did not fail.");
    assert.deepEqual(second.errors, [loopError], "The second error promises another fresh session.");
    const third = await request("Again", ["ok"], first.agent);
    assert.equal(third.status, "completed", "The third message did not complete.");
    assert.equal(third.threadIds[0], second.threadIds[0], "OpenBot started another fresh session.");
    return { first, second, third };
  });

  await check("the prompt after a compaction tells which teammates answered and which still work", async () => {
    const reporter = await newAgent("Reporter");
    const holder = await newAgent("Holder");
    const joiner = await newAgent("Joiner");
    const late = await newAgent("Late");
    const refuser = await newAgent("Refuser");
    const lead = await newAgent("Lead");
    const second = await newAgent("Second");
    const third = await newAgent("Third");
    const fourth = await newAgent("Fourth");
    const requestLines = (text = "") =>
      /<openbot_teammate_requests>[\s\S]*?<\/openbot_teammate_requests>/.exec(text)?.[0].match(/^- To .*$/gmu) ?? [];
    const idle = (agentId: string) => service.listQueue(agentId).deliveries.every((delivery) => ended(delivery.status));
    const requestTo = (agentId: string) =>
      service.listQueue(agentId).deliveries.find((delivery) => delivery.sender.kind === "agent")?.messageId ?? "";
    const promptOf = async (
      text: string,
      { agentId = lead.id, taskId }: { agentId?: string; taskId?: string } = {},
    ) => {
      const mark = logged().length;
      await runCauseEffect(
        service.sendMessage({ agentId, text, attachmentDraftIds: [], ...(taskId ? { taskId } : {}) }),
      );
      return waitFor(`the turn of "${text.slice(0, 20)}"`, () => {
        const turn = logged()
          .slice(mark)
          .find((entry) => entry.method === "turn" && entry.text?.includes(text));
        return turn && idle(agentId) ? turn : null;
      });
    };

    const ask = await promptOf(
      `Ask all. ${turns("ask")} ${asks(
        { recipientAgentIds: [reporter.id], text: `Check the build. ${turns("report")}` },
        { recipientAgentIds: [holder.id], text: `Check the logs. ${turns("hold")}` },
        { recipientAgentIds: [joiner.id], text: `Check the disk. ${turns("join")}` },
      )}`,
    );
    const busyTurn = promptOf(`Keep working. ${turns("busy")}`);
    writeFileSync(releaseReportFile, "");
    await waitFor("the reply to wait behind the user's turn", () =>
      service
        .listQueue(lead.id)
        .deliveries.some((delivery) => delivery.sender.kind === "agent" && delivery.status === "queued"),
    );
    writeFileSync(releaseBusyFile, "");
    const compacted = await waitFor("the compaction in the turn of the reply", () =>
      logged().find((entry) => entry.method === "compaction" && entry.threadId === ask.threadId),
    );
    const replyPrompt =
      logged().find((entry) => entry.method === "turn" && entry.turnId === compacted.turnId)?.text ?? "";
    assert.ok(replyPrompt.includes(TEAMMATE_RESULT), "The compacted turn did not start with the reply.");
    assert.deepEqual(requestLines(replyPrompt), [], "A turn with no compaction before it got the block.");

    writeFileSync(releaseJoinFile, "");
    await waitFor(
      "the reply that joins the compacted turn",
      () => logged().some((entry) => entry.method === "steer" && entry.turnId === compacted.turnId) && idle(lead.id),
    );

    await busyTurn;
    await promptOf(`Any news? ${turns("refused")}`);
    const answered = requestLines((await promptOf("Any news now?")).text);
    assert.equal(answered.length, 2, "The block does not hold only the compacted reply and the open request.");
    assert.ok(answered.some((line) => line.includes('"Reporter"') && line.includes(`answered: "${TEAMMATE_RESULT}`)));
    assert.ok(answered.some((line) => line.includes('"Holder"') && line.includes("no reply yet, still working")));
    assert.deepEqual(requestLines((await promptOf("Thanks.")).text), [], "The block was sent two times.");

    await promptOf(
      `Ask one more. ${turns("askThenCompact")} ${asks({ recipientAgentIds: [late.id], text: `Check the tests. ${turns("hold")}` })}`,
    );
    const sameTurn = requestLines((await promptOf("And now?")).text);
    assert.ok(
      sameTurn.some((line) => line.includes('"Late"') && line.includes("no reply yet, still working")),
      "The request sent in the compacted turn is missing.",
    );

    await promptOf(
      `Ask again. ${turns("askThenCompact")} ${asks({ recipientAgentIds: [refuser.id], text: `Check the size. ${turns("answerRefused")}` })}`,
      { agentId: second.id },
    );
    writeFileSync(releaseRefusedFile, "");
    await waitFor(
      "the turn of the reply to fail",
      () =>
        logged().some(
          (entry) => entry.method === "turn" && entry.kind === "refused" && entry.text?.includes("RESULT-7."),
        ) && idle(second.id),
    );
    const afterFailure = requestLines((await promptOf("What about the size?", { agentId: second.id })).text);
    assert.deepEqual(
      afterFailure.filter((line) => line.includes('"Refuser"')).map((line) => line.includes('answered: "RESULT-7.')),
      [true],
      "The reply of the failed turn is missing or shows as open.",
    );

    const askThird = await promptOf(
      `Ask. ${turns("ask")} ${asks({ recipientAgentIds: [joiner.id], text: `Check the date. ${turns("answerCompact")}` })}`,
      { agentId: third.id },
    );
    const thirdCompactions = () =>
      logged().filter((entry) => entry.method === "compaction" && entry.threadId === askThird.threadId).length;
    await waitFor("the compaction in the turn that gives the result", () => thirdCompactions() === 1 && idle(third.id));
    await runCauseEffect(service.compactAgentContext(third.id));
    await waitFor("the compaction between turns", () => thirdCompactions() === 2);
    const givenResult = await promptOf("What is next?", { agentId: third.id });
    assert.ok(givenResult.text?.includes("Your context was summarized."), "The chat was not compacted.");
    assert.deepEqual(requestLines(givenResult.text), [], "A result that the user already has came back.");

    const askFourth = await promptOf(
      `Ask. ${turns("ask")} ${asks(
        { recipientAgentIds: [joiner.id], text: "Check the name." },
        { recipientAgentIds: [refuser.id], text: `Check the color. ${turns("answerQuiet")}` },
      )}`,
      { agentId: fourth.id },
    );
    const promptsOfFourth = () =>
      logged().filter((entry) => entry.method === "turn" && entry.threadId === askFourth.threadId);
    await waitFor(
      "the first result to reach the user",
      () => promptsOfFourth().some((entry) => entry.text?.includes("collaborator message")) && idle(fourth.id),
    );
    writeFileSync(releaseQuietFile, "");
    await waitFor(
      "the second result to end quietly",
      () => promptsOfFourth().some((entry) => entry.kind === "quiet") && idle(fourth.id),
    );
    const external = await runCauseEffect(
      mailbox.enqueue({
        sender: { kind: "agent", agentId: fourth.id },
        recipientAgentIds: [joiner.id],
        text: "A contact in an external chat asks for the price.",
        messagingReturn: { linkId: "link", authorId: "author", authorName: "Contact", platformMessageId: "message" },
      }),
    );
    await runCauseEffect(service.compactAgentContext(fourth.id));
    await waitFor("the compaction after the quiet result", () =>
      logged().some((entry) => entry.method === "compaction" && entry.threadId === askFourth.threadId),
    );
    const afterQuiet = await promptOf("What else?", { agentId: fourth.id });
    assert.ok(afterQuiet.text?.includes("Your context was summarized."), "The chat was not compacted.");
    assert.deepEqual(
      requestLines(afterQuiet.text),
      [],
      "A result that the agent kept quiet or a request of an external chat is in the block.",
    );
    for (const delivery of external.deliveries)
      await runCauseEffect(service.cancelQueuedMessage(joiner.id, delivery.id));

    const task = await runCauseEffect(
      service.startTask({
        agentId: lead.id,
        text: `Thread. ${turns("ask")} ${asks({ recipientAgentIds: [holder.id], text: "Check the thread logs." })}`,
      }),
    );
    await waitFor("the thread's request", () =>
      service.listQueue(holder.id).deliveries.some((delivery) => delivery.text === "Check the thread logs."),
    );
    await promptOf(`Compact the thread. ${turns("compact")}`, { taskId: task.id });
    const inThread = requestLines((await promptOf("Any news in the thread?", { taskId: task.id })).text);
    assert.equal(inThread.length, 1, "The thread's block does not hold only the request of the thread.");
    assert.ok(inThread[0]?.includes("Check the thread logs.") && inThread[0].includes("no reply yet, still working"));
    writeFileSync(releaseHoldFile, "");
    await waitFor(
      "the teammates' last replies",
      () =>
        [holder, late].every(({ id }) => mailbox.hasReplyFrom(id, requestTo(id))) &&
        [holder, late, lead].every(({ id }) => idle(id)),
    );
    return { answered, sameTurn, afterFailure, inThread };
  });

  await check("the meter shows the Codex limit in a new chat, and in a resumed chat whose turn fails", async () => {
    const shownPoint = (agentId: string, since: number) =>
      events
        .slice(since)
        .flatMap((event) => (event.type === "runtime-snapshot" ? [event.snapshot.contextStates ?? []] : []))
        .at(-1)
        ?.find((state) => state.agentId === agentId)?.usage?.autoCompactAt ?? null;
    const limitPoint = AUTO_COMPACT_LIMIT / CONTEXT_WINDOW;
    const started = events.length;
    const first = await request("Limited", ["ok"]);
    await waitFor("the limit of the new chat", () => shownPoint(first.agent.id, started) === limitPoint);
    await runCauseEffect(service.stop());
    service = newService();
    await runCauseEffect(service.initialize());
    const restarted = events.length;
    const resumed = await request("Limited", ["refused"], first.agent);
    assert.equal(resumed.status, "failed", "The refused turn did not fail.");
    assert.equal(resumed.threadIds[0], first.threadIds[0], "The chat did not resume its thread.");
    await waitFor("the limit of the resumed chat", () => shownPoint(first.agent.id, restarted) === limitPoint, 5_000);
    return { limitPoint, resumedStatus: resumed.status };
  });

  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await runCauseEffect(service.stop()).catch(() => {});
  database.close();
  report.checkedAt = new Date().toISOString();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
