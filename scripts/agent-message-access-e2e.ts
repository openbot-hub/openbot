import assert from "node:assert/strict";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { serializeChatTagReference } from "@openbot/contracts/chat-tag-references";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import {
  AGENT_PROVIDERS,
  AGENT_RUNTIME_TEXT_LIMIT,
  type AgentEvent,
  AVATAR_HUES,
  CHANNEL_ICON_NAMES,
  CONVERSATION_SNAPSHOT_MESSAGE_LIMIT,
  type ConversationMessage,
  isQueuedMessageReceipt,
  latestTurnAnswer,
  type McpServerConfig,
} from "@openbot/contracts/ipc";
import { markdownPreviewText } from "@openbot/contracts/markdown-preview-text";
import {
  decodeMcpManagementState,
  type McpLinkTool,
  type McpManagementInput,
  parseMcpManagementInput,
} from "@openbot/contracts/openbot-mcp";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { z } from "zod";
import { LinkedChannels } from "../src/backend/agent/linked-channels";
import { linkedAppsPermitted } from "../src/backend/agent/mcp-link-tools";
import { isLinkedTaskRequester, isMcpTaskSender, mcpTaskSenderId } from "../src/backend/agent/mcp-task-access";
import { channelLinkedRequesterId } from "../src/backend/channel-service";
import { readJsonLines } from "./complete-lines";
import { makePass } from "./e2e-report";
import { fakeCodexProgram } from "./provider-fakes/codex-app-server";
import { idleAgentBrowser } from "./provider-fakes/host";
import { isIdle, waitFor } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/agent-message-access-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-message-access-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const fakeLog = join(root, "codex.jsonl");
const planFile = join(root, "plan.json");
const sessionLog = join(root, "sessions.jsonl");
const releasePrefix = join(root, "release-");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });

const { DashboardPagesStore } = await import("../src/backend/dashboard-pages-store");
const { DashboardPagesService } = await import("../src/main/dashboard-pages-service");
const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { AgentThreadStore } = await import("../src/backend/agent-threads/agent-thread-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { digest } = await import("../src/main/openbot-mcp-access");
const { AUTO_RESULT_KEY_PREFIX, CHANNEL_RETURN_KEY_PREFIX, MailboxStore } = await import(
  "../src/backend/mailbox-store"
);
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const { GAME_STUDIO_PROMPT } = await import("../src/renderer/src/features/game-studio/game-studio-prompt");

const PERSON = { id: "local", name: "Alex" };
const listedAgents = z.object({ agents: z.array(z.object({ id: z.string() })) });
const isLinkedServer = (personId: string) => isMcpTaskSender(personId) || isLinkedTaskRequester(personId);
const MEMBER = { id: "member-remote", name: "Sam" };

const FAKE_CODEX = fakeCodexProgram({
  logPath: fakeLog,
  setup: `
threads = process.pid * 1000;
turns = process.pid * 1000;
const fs = require("node:fs");
const servers = new Map();
const whenReleased = (step, run) => {
  if (fs.existsSync(${JSON.stringify(releasePrefix)} + step)) return run();
  setTimeout(() => whenReleased(step, run), 10);
};
const steerable = new Map();
const nextBatch = (threadId, turnId, step, batches, index = 0) => {
  const batch = batches[index];
  const next = () => nextBatch(threadId, turnId, step, batches, index + 1);
  if (!batch) return finish(threadId, turnId);
  if (batch === "steer") return steerable.set(turnId, next);
  if (batch === "release") return whenReleased(step + "-" + index, next);
  let open = batch.length;
  const done = () => {
    open -= 1;
    if (open === 0) next();
  };
  batch.forEach((call, position) => requestTool(threadId, turnId, step, call, "-" + index + "-" + position, done));
};
const callStep = (threadId, turnId, step) => {
  const call = step ? JSON.parse(fs.readFileSync(${JSON.stringify(planFile)}, "utf8"))[step] : undefined;
  if (!call) return setTimeout(() => finish(threadId, turnId), 20);
  if (Array.isArray(call)) return nextBatch(threadId, turnId, step, call);
  return requestTool(threadId, turnId, step, call, "", () => finish(threadId, turnId));
};
const requestTool = (threadId, turnId, step, call, suffix, done) => {
  const id = "tool-" + turnId + suffix;
  waiting.set(id, { step, done });
  write({
    id,
    method: "item/tool/call",
    params: {
      threadId,
      turnId,
      callId: "call-" + turnId + suffix,
      namespace: "openbot",
      tool: "tool_call",
      arguments: { name: "openbot." + call.tool, arguments: call.args },
    },
  });
};
let limited = false;`,
  cases: `
    case "thread/start": {
      const id = "thread-" + (++threads);
      servers.set(id, Object.keys(params.config?.mcp_servers || {}));
      return reply(message, { thread: { id, turns: [] } });
    }
    case "turn/start": {
      const text = inputText(message);
      const namesThread = text.startsWith("OpenBot thread title.");
      if (!namesThread) fs.appendFileSync(${JSON.stringify(sessionLog)}, JSON.stringify({ servers: servers.get(params.threadId) ?? null, text }) + "\\n");
      const turnId = startTurn(message);
      if (namesThread) return finish(params.threadId, turnId, '{"title":"Named thread"}');
      const step = [...text.matchAll(/STEP:([a-z0-9-]+)/g)].at(-1)?.[1];
      if (step === "mcp-wait") return;
      if (step === "reads-two-parts") {
        write({ method: "item/completed", params: { threadId: params.threadId, turnId, item: { type: "agentMessage", id: "part-" + turnId, text: "First part.", phase: "final_answer" } } });
        return whenReleased(step, () => finish(params.threadId, turnId));
      }
      if (step === "reads-background") {
        finish(params.threadId, turnId, "The build started.");
        return whenReleased(step, () => {
          const ownTurnId = "turn-" + (++turns);
          write({ method: "turn/started", params: { threadId: params.threadId, unprompted: true, turn: { id: ownTurnId } } });
          finish(params.threadId, ownTurnId, "The build is complete.");
        });
      }
      if (step?.startsWith("held-")) return whenReleased(step, () => finish(params.threadId, turnId, "Result of " + step));
      if (step?.startsWith("says-")) return finish(params.threadId, turnId, "STEP:" + step.slice(5));
      if (step === "reads-found") return finish(params.threadId, turnId, "STEP:reads-report");
      if (step === "reads-released") return whenReleased(step, () => finish(params.threadId, turnId));
      if (step === "reads-limited" && !limited) {
        limited = true;
        const error = { message: "You've hit your usage limit. Try again later.", codexErrorInfo: "usageLimitExceeded" };
        write({ method: "item/completed", params: { threadId: params.threadId, turnId, item: { type: "agentMessage", id: "part-" + turnId, text: "Part before the limit.", phase: "final_answer" } } });
        write({ method: "error", params: { threadId: params.threadId, turnId, error, willRetry: false } });
        return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: turnId, status: "failed", error } } });
      }
      if (step === "mcp-redact") return finish(params.threadId, turnId, "Result: mcp-test-private-value");
      if (step === "quiet-preview") return finish(params.threadId, turnId, "[[no-update]]");
      if (step === "fail-preview") {
        return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: turnId, status: "failed", error: { message: "Test failure" } } } });
      }
      if (step?.startsWith("studio-")) {
        finish(params.threadId, turnId, "The helpers started.");
        return whenReleased(step, () => {
          const ownTurnId = "turn-" + (++turns);
          const continues = step.startsWith("studio-unknown") ? [] : [turnId];
          write({ method: "turn/started", params: { threadId: params.threadId, unprompted: true, continues, turn: { id: ownTurnId } } });
          callStep(params.threadId, ownTurnId, step);
        });
      }
      return callStep(params.threadId, turnId, step);
    }
    case "turn/steer": {
      const next = steerable.get(params.expectedTurnId);
      if (!next) return write({ id: message.id, error: { code: -32600, message: "no active turn to steer" } });
      steerable.delete(params.expectedTurnId);
      reply(message, { turnId: params.expectedTurnId });
      const item = { type: "userMessage", id: params.clientUserMessageId, content: params.input };
      write({ method: "item/started", params: { threadId: params.threadId, turnId: params.expectedTurnId, item } });
      write({ method: "item/completed", params: { threadId: params.threadId, turnId: params.expectedTurnId, item } });
      return next();
    }`,
  onMessage: `
    if (!message.method && waiting.has(message.id)) {
      const { step, done } = waiting.get(message.id);
      waiting.delete(message.id);
      log({ step, result: message.result ?? null, error: message.error ?? null });
      done();
      continue;
    }`,
});

interface ToolLog {
  step: string;
  result: { success: boolean; contentItems: { type: string; text: string }[] } | null;
  error: unknown;
}

const toolLogs = () => readJsonLines<ToolLog>(fakeLog);

const report: {
  calls: { step: string; success: boolean; text: string }[];
  checks: { name: string; passed: boolean }[];
  passed: boolean;
  error?: string;
} = { calls: [], checks: [], passed: false };

const pass = makePass(report.checks);

async function stepResult(step: string) {
  const entry = await waitFor(`the ${step} tool result`, () =>
    toolLogs().find((item) => item.step === step && (!step.startsWith("mcp-") || item.result !== null)),
  );
  const text = entry.result?.contentItems.map((item) => item.text).join("\n") ?? JSON.stringify(entry.error);
  const result = { step, success: entry.result?.success === true, text };
  report.calls.push(result);
  return result;
}

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const hidden: { agentId: string | null } = { agentId: null };
const pages = new DashboardPagesStore(join(userData, "pages.json"));
const dashboard = new DashboardPagesService(pages);
let autoApprove = true;
const { actionFixture, mcpTables } = await import("./openbot-mcp-actions-e2e");
const tables = mcpTables(store.sharedRoot);
const agents = new AgentService({
  tables,
  dashboardPages: dashboard.forAgents(),
  personCanAdminister: (personId) => personId === PERSON.id,
  store,
  mailbox,
  browser: idleAgentBrowser,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  timezone: () => "UTC",
  channelRemotePerson: (personId) => personId === MEMBER.id || isLinkedServer(personId),
  channelPersonAgentLevel: (personId, agentId) =>
    isLinkedServer(personId) || (personId === MEMBER.id && agentId === hidden.agentId) ? "none" : "chat",
  approvalAutomation: {
    autoApproves: () => autoApprove,
    set: () => Effect.succeed({ defaultAutoApprove: true, autoApproveOverrides: {} }),
  },
});

const approvals: { requestId: string | number; reason: string | null }[] = [];
agents.on("event", (event) => {
  if (event.type === "approval") approvals.push({ requestId: event.approval.requestId, reason: event.approval.reason });
});

const idle = (agentId: string) => waitFor("the agent to finish", () => isIdle(agents, agentId));

async function create(name: string) {
  const agent = await runCauseEffect(
    agents.createAgent({
      name,
      description: `${name} helps with tests.`,
      avatarSeed: name.toLowerCase(),
      avatarHue: null,
      initialMessage: "Hello.",
    }),
  );
  await idle(agent.id);
  return agent;
}

async function checkPreviewOutsideSnapshot() {
  const { id: agentId } = await runCauseEffect(
    store.createAgent({ name: "Reporter", description: "Writes reports.", avatarSeed: "reporter", avatarHue: null }),
  );
  const threadId = store.ensureThreadIdNow(agentId);
  const request = "Check the last two reports.";
  const answer = "Both reports are complete.";
  const count = CONVERSATION_SNAPSHOT_MESSAGE_LIMIT * 2;
  const message = (index: number, author: ConversationMessage["author"], text: string): ConversationMessage => ({
    id: `report-${index}`,
    author,
    text,
    createdAt: new Date(index * 1000).toISOString(),
    status: "completed",
  });
  const marker = message(count + 1, "assistant", "[[no-update]]");
  const reply = message(count + 2, "assistant", answer);
  database.persistConversationChanges({
    agentId,
    threadId,
    activeTurnId: null,
    changedMessages: [
      message(0, "user", request),
      ...Array.from({ length: count }, (_, index) => ({
        ...message(index + 1, "assistant", "Checking the report."),
        itemType: "commentary",
      })),
      marker,
      reply,
    ],
    eventType: "conversation.updated",
  });
  await runCauseEffect(store.updatePreview(agentId, answer));
  const recent = database.readConversationPage(
    agentId,
    threadId,
    { type: "latest" },
    CONVERSATION_SNAPSHOT_MESSAGE_LIMIT,
  );
  assert.ok(recent.pageInfo.hasOlder && recent.messages.every((item) => item.text !== request));
  assert.ok(recent.messages.some((item) => item.id === marker.id));
  await Effect.runPromise(
    agents.deleteConversationMessage({ agentId, messageId: reply.id }, { memberId: null, deleteAny: true }),
  );
  pass(
    "A request outside the recent chat pages replaces the deleted reply and skips a saved quiet marker",
    database.listAgents().find((agent) => agent.id === agentId)?.preview === request &&
      store.get(agentId)?.preview === request,
  );
}

async function checkLongReplyPreviews() {
  const newAgent = (name: string) =>
    runCauseEffect(
      store.createAgent({ name, description: "Writes long replies.", avatarSeed: name.toLowerCase(), avatarHue: null }),
    );
  const { id: agentId } = await newAgent("Writer");
  const editor = await newAgent("Editor");
  const threadId = store.ensureThreadIdNow(agentId);
  const saved = () => database.listAgents().find((agent) => agent.id === agentId)?.preview ?? "";
  const shown = async (reply: string) => {
    await runCauseEffect(store.updatePreview(agentId, reply));
    assert.ok(saved().length <= AGENT_RUNTIME_TEXT_LIMIT);
    return markdownPreviewText(saved());
  };
  const path = "C:\\Users\\someone\\OpenBot\\Agents\\writer\\workspace\\projects\\website\\docs\\AGENTS.md";
  const intro =
    "I updated the instructions so the agent runs the checks before each commit and says which check failed.";
  const link = `[AGENTS.md](${path})`;
  const arabic = "حدّثت تعليمات الوكيل حتى يشغّل كل الفحوصات قبل كل حفظ ويذكر الفحص الذي فشل. راجع الملف الجديد";
  pass(
    "A long reply shows its link, code and bold text without Markdown",
    (await shown(`${intro} See ${link} for the rule, then run \`bun test\`.`)) ===
      `${intro} See AGENTS.md for the rule, then run bun test.` &&
      (await shown(`${arabic} ${link} من فضلك.`)) === `${arabic} AGENTS.md من فضلك.` &&
      (await shown(`${intro} ${intro.slice(0, 60)} **${intro}**`)) ===
        `${intro} ${intro.slice(0, 60)} ${intro}`.slice(0, 180) &&
      (await shown(`See [the page](https://example.com/${"a".repeat(1_200)}) and approve it.`)) ===
        "See the page and approve it.",
  );
  const literal = "Use `<Button>`, `__init__`, `**/*.ts`, `[a](b)` and `$a$ $b$` with https://example.com/a_b_c now.";
  const literalText = literal.replaceAll("`", "");
  pass(
    "Code in a long reply keeps its characters",
    (await shown(`${literal} ${link} is ready.`)) === `${literalText} AGENTS.md is ready.` &&
      (await shown(
        `Use \`https://example.com/users/<id>\`, \`https://*.example.com/*\` and \`www.<name>.com\`. ${intro} ${link}`,
      )) ===
        `Use https://example.com/users/<id>, https://*.example.com/* and www.<name>.com. ${intro} ${link}`.slice(
          0,
          180,
        ) &&
      (await shown(`\`1. one\` is the first line. ${intro} ${link}`)) ===
        `1. one is the first line. ${intro} AGENTS.md`,
  );
  await shown(literal);
  pass("A short reply is saved as written", saved() === literal);
  await shown(`![The new page](https://example.com/${"a".repeat(200)}.png)`);
  pass("A reply with only an image shows the image name", saved() === "The new page");

  const tag = serializeChatTagReference("agent", editor.name, editor.id);
  const message = (index: number, text: string): ConversationMessage => ({
    id: `long-reply-${index}`,
    author: "assistant",
    text,
    createdAt: new Date(index * 1000).toISOString(),
    status: "completed",
  });
  const long = message(1, `${tag} ran all the checks. See ${link} for the rule.`);
  const later = message(2, "The work is complete.");
  database.persistConversationChanges({
    agentId,
    threadId,
    activeTurnId: null,
    changedMessages: [long, later],
    eventType: "conversation.updated",
  });
  const saveAsOlderVersion = (text: string) => runCauseEffect(store.updatePreview(agentId, text.slice(0, 180)));
  await saveAsOlderVersion(long.text);
  assert.ok(saved().includes("[AGENTS.md]("));
  await runCauseEffect(agents.updateAgent({ agentId: editor.id, name: "Checker" }));
  pass(
    "A rename updates a preview from an older version",
    markdownPreviewText(saved()) === "@Checker ran all the checks. See AGENTS.md for the rule.",
  );
  await saveAsOlderVersion(long.text.replace(editor.name, "Checker"));
  await Effect.runPromise(
    agents.deleteConversationMessage({ agentId, messageId: long.id }, { memberId: null, deleteAny: true }),
  );
  pass("A deleted message removes its preview from an older version", saved() === later.text);
}

async function checkDeletedPreviews() {
  const { id: agentId } = await create("Preview");
  const mentioned = await create("Mentioned");
  const tag = serializeChatTagReference("agent", mentioned.name, mentioned.id);
  const request = `Ask ${tag} to check the latest release. ${"Review the notes. ".repeat(11).trim()}`;
  await runCauseEffect(agents.sendMessage({ agentId, text: request }, PERSON));
  await idle(agentId);
  const { messages, threadId } = await runCauseEffect(agents.readConversation(agentId));
  const first = messages.find((message) => message.text === "Hello.");
  const last = messages.findLast((message) => message.author === "assistant" && message.text === "Done.");
  const current = messages.find((message) => message.text === request);
  assert.ok(first && last && current);
  const preview = () => database.listAgents().find((agent) => agent.id === agentId);
  const remove = (messageId: string) =>
    Effect.runPromise(agents.deleteConversationMessage({ agentId, messageId }, { memberId: null, deleteAny: true }));
  const time = preview()?.updatedAt;
  await remove(first.id);
  pass("Deleting an older request keeps the latest reply in the sidebar", preview()?.preview === last.text);
  await remove(last.id);
  const shortened = preview()?.preview;
  pass(
    "The previous request replaces a deleted reply",
    !!shortened && shortened.startsWith("Ask @Mentioned") && shortened.length < request.length,
  );
  const saved = () => database.readConversationMessages(agentId, threadId, [current.id]).length === 1;
  database.connection.exec(`
    CREATE TEMP TRIGGER reject_preview BEFORE INSERT ON orchestration_events
    WHEN NEW.event_type = 'agent.preview-updated'
    BEGIN SELECT RAISE(ABORT, 'Test preview write failure'); END
  `);
  try {
    await assert.rejects(remove(current.id));
    const retained = await runCauseEffect(agents.readConversation(agentId));
    pass(
      "A failed preview write keeps the message, delivery and preview",
      saved() &&
        retained.messages.some((item) => item.id === current.id) &&
        !!mailbox.getDelivery(current.id) &&
        preview()?.preview === shortened &&
        store.get(agentId)?.preview === shortened,
    );
  } finally {
    database.connection.exec("DROP TRIGGER reject_preview");
  }
  await runCauseEffect(store.updateAgent({ agentId: mentioned.id, name: "Renamed" }));
  await remove(current.id);
  pass(
    "Deleting a long request removes its shortened preview after a rename",
    !saved() && !mailbox.getDelivery(current.id) && preview()?.preview === "Done.",
  );
  pass("Removing a message keeps the chat time", preview()?.updatedAt === time);
  const previous = messages.find(
    (message) => message.author === "assistant" && message.id !== last.id && message.text === "Done.",
  );
  assert.ok(previous);
  await remove(previous.id);
  pass("An empty chat keeps no deleted preview", preview()?.preview === "");
  const repeat = "STEP:fail-preview";
  const send = async (text: string) => {
    await runCauseEffect(agents.sendMessage({ agentId, text }, PERSON));
    await idle(agentId);
  };
  await send(repeat);
  await send("Check the old result.");
  await send(repeat);
  const history = await runCauseEffect(agents.readConversation(agentId));
  const attempts = history.messages.filter((item) => item.text === repeat);
  assert.ok(attempts[0] && attempts[1]?.status === "failed" && preview()?.preview === repeat);
  await remove(attempts[0].id);
  pass("A repeated request that failed keeps its preview", preview()?.preview === repeat);
  const routine = agents.createRoutine({
    agentId,
    name: "Check for updates",
    instruction: "STEP:quiet-preview",
    active: false,
    timezone: "UTC",
    schedule: { kind: "daily", time: "09:00" },
  });
  const run = await runCauseEffect(agents.testRoutine({ agentId, routineId: routine.id }));
  const deliveryId = run.deliveryId;
  assert.ok(deliveryId);
  const status = await waitFor("the quiet routine to finish", () => {
    const state = mailbox.getDelivery(deliveryId)?.delivery.status;
    return state === "completed" || state === "failed" || state === "interrupted" ? state : null;
  });
  assert.equal(status, "completed");
  assert.equal(preview()?.preview, repeat);
  await send("STEP:fail-preview after a quiet routine");
  const after = await runCauseEffect(agents.readConversation(agentId));
  const recent = after.messages.find((item) => item.text === "STEP:fail-preview after a quiet routine");
  assert.ok(recent && recent.status === "failed");
  assert.ok(after.messages.every((item) => item.text !== "[[no-update]]"));
  await remove(recent.id);
  pass("A quiet routine marker stays out of the preview", preview()?.preview === repeat);
}

interface TeammateMessage {
  recipientAgentIds?: string[];
  text: string;
  newThreadTitle?: string;
  replyToMessageId?: string;
  expectsReply?: boolean;
  paths?: string[];
}

async function checkTeammateThreads() {
  const lead = await create("Lead");
  const worker = await create("Builder");
  const spare = await create("Spare");
  const addStep = (step: string, args: TeammateMessage) =>
    writeFileSync(
      planFile,
      JSON.stringify({ ...JSON.parse(readFileSync(planFile, "utf8")), [step]: { tool: "send_message", args } }),
    );
  const ask = async (step: string, args: TeammateMessage) => {
    addStep(step, { recipientAgentIds: [worker.id], ...args });
    await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: `STEP:${step}` }, PERSON));
    return stepResult(step);
  };
  const release = (step: string) => writeFileSync(`${releasePrefix}${step}`, "");
  const threads = () => agents.listTasks(worker.id).tasks.filter((task) => task.state !== "closed");
  const chat = (agentId: string) => runCauseEffect(agents.readConversation(agentId));
  const thread = (taskId: string) => agents.readTask(worker.id, taskId);
  const resultOf = async (text: string) => {
    const found = await waitFor(`the ${text} result`, () =>
      mailbox
        .conversationMessages(lead.id)
        .find((message) => message.exchange?.direction === "incoming" && message.text.includes(text)),
    );
    await idle(lead.id);
    assert.ok(found?.exchange);
    return found.exchange;
  };

  const before = (await chat(worker.id)).messages.length;
  const pricing = await ask("thread-pricing", { text: "STEP:held-pricing", newThreadTitle: "Competitor pricing" });
  const sources = await ask("thread-sources", { text: "STEP:held-sources", newThreadTitle: "Launch sources" });
  pass("An agent can start threads in a teammate", pricing.success && sources.success, pricing.text);
  await waitFor("both threads to run", () => threads().filter((task) => task.state === "running").length === 2);
  pass(
    "The threads have the given titles and name the agent that started them",
    threads()
      .map((task) => `${task.title}:${task.startedByAgentId === lead.id}`)
      .sort()
      .join() === "Competitor pricing:true,Launch sources:true",
  );
  await runCauseEffect(agents.sendMessage({ agentId: worker.id, text: "Are you free?" }, PERSON));
  await waitFor("the teammate's own chat to answer", () =>
    mailbox.conversationMessages(worker.id).some((message) => message.text === "Are you free?" && message.turnId),
  );
  await waitFor("the teammate's own chat to end", () =>
    agents
      .listQueue(worker.id)
      .deliveries.every((delivery) => delivery.text !== "Are you free?" || delivery.status === "completed"),
  );
  pass(
    "The teammate's own chat answers while both threads run",
    threads().filter((task) => task.state === "running").length === 2,
  );
  const sent = (await chat(lead.id)).messages.flatMap(({ exchange }) =>
    exchange?.direction === "outgoing" ? [exchange.recipientThread?.title] : [],
  );
  pass("The sender's chat names each thread", sent.join() === "Competitor pricing,Launch sources", sent.join());

  release("held-pricing");
  const pricingResult = await resultOf("Result of held-pricing");
  pass(
    "One result comes back while the other thread still runs",
    threads().some((task) => task.state === "running"),
  );
  release("held-sources");
  await resultOf("Result of held-sources");
  await idle(worker.id);
  const own = (await chat(worker.id)).messages;
  pass(
    "The teammate's own chat has no brief, result or task report of the threads",
    own.length === before + 2 && own.every((message) => !message.text.includes("held-")),
    own.map((message) => message.text).join(" | "),
  );

  const unread = () => agents.listTaskReads(worker.id, PERSON.id).reduce((sum, read) => sum + read.unreadCount, 0);
  await waitFor("the threads to be read", () => unread() === 0);
  pass("Threads that work for a teammate leave no unread badge", unread() === 0);
  const pricingThread = threads().find((task) => task.title === "Competitor pricing");
  assert.ok(pricingThread);
  const followUp = await ask("thread-follow-up", {
    text: "Add the yearly prices.",
    replyToMessageId: pricingResult.messageId,
  });
  pass("A follow-up on a result is accepted", followUp.success, followUp.text);
  await waitFor("the follow-up result", () =>
    mailbox
      .conversationMessages(lead.id)
      .some((message) => message.exchange?.direction === "incoming" && message.text === "Done."),
  );
  pass(
    "The follow-up continues the same thread",
    threads().length === 2 &&
      thread(pricingThread.id).messages.some((message) => message.text === "Add the yearly prices."),
  );

  await idle(worker.id);
  await runCauseEffect(agents.closeTask({ agentId: worker.id, taskId: pricingThread.id }));
  await ask("thread-reopen", { text: "Add the free plans.", replyToMessageId: pricingResult.messageId });
  await waitFor("the archived thread to open again", () => threads().some((task) => task.id === pricingThread.id));
  await idle(worker.id);
  pass(
    "A follow-up opens an archived thread again",
    thread(pricingThread.id).messages.some((message) => message.text === "Add the free plans."),
  );

  await ask("thread-stopped", { text: "STEP:held-stopped", newThreadTitle: "Stopped" });
  const stoppedThread = await waitFor("the thread to run", () =>
    threads().find((task) => task.title === "Stopped" && task.activeTurnId),
  );
  await runCauseEffect(agents.stopTask({ agentId: worker.id, taskId: stoppedThread.id }));
  await resultOf("the user selected Stop for this work");
  pass("The agent that sent the work learns that the user stopped its thread", true);
  await runCauseEffect(agents.closeTask({ agentId: worker.id, taskId: stoppedThread.id }));

  const group = await ask("thread-group", {
    recipientAgentIds: [worker.id, spare.id],
    text: "Read this.",
    newThreadTitle: "Group",
  });
  const both = await ask("thread-both", {
    text: "Read this.",
    newThreadTitle: "Both",
    replyToMessageId: pricingResult.messageId,
  });
  const silent = await ask("thread-silent", { text: "Read this.", newThreadTitle: "Silent", expectsReply: false });
  pass(
    "A new thread takes one recipient, no reply reference, and work that expects a result",
    !group.success && !both.success && !silent.success && threads().length === 2,
    `${group.text} ${both.text} ${silent.text}`,
  );

  for (let index = 0; index < 8; index += 1)
    await ask(`thread-fill-${index}`, { text: `STEP:held-fill-${index}`, newThreadTitle: `Fill ${index}` });
  const count = threads().length;
  const refused = await ask("thread-ninth", { text: "STEP:held-ninth", newThreadTitle: "Ninth" });
  pass(
    "A ninth unfinished thread is refused, sends nothing and leaves no thread",
    !refused.success &&
      threads().length === count &&
      !mailbox.conversationMessages(lead.id).some((message) => message.text === "STEP:held-ninth"),
    refused.text,
  );
  const lateFollowUp = await ask("thread-late", {
    text: "One more thing.",
    replyToMessageId: pricingResult.messageId,
  });
  pass(
    "A follow-up over the limit is refused and does not go to the teammate's own chat",
    !lateFollowUp.success &&
      !mailbox.conversationMessages(lead.id).some((message) => message.text === "One more thing."),
    lateFollowUp.text,
  );
  const waiting = threads().filter((task) => task.state === "queued");
  const [archived, deleted, stopped, cancelled] = waiting;
  assert.ok(archived && deleted && stopped && cancelled, "The thread limit holds at least four threads.");
  const [queued] = cancelled.queuedMessages;
  assert.ok(queued);
  const ownBefore = (await chat(worker.id)).messages.length;
  await runCauseEffect(agents.closeTask({ agentId: worker.id, taskId: archived.id }));
  await runCauseEffect(agents.deleteTask({ agentId: worker.id, taskId: deleted.id }));
  await runCauseEffect(agents.stopTask({ agentId: worker.id, taskId: stopped.id }));
  await runCauseEffect(agents.cancelQueuedMessage(worker.id, queued.deliveryId));
  const stopNotes = () =>
    mailbox
      .conversationMessages(lead.id)
      .filter((message) => message.text.includes("the user selected Stop for this work")).length;
  await waitFor("the sender to learn of each ended request", () => stopNotes() === 5);
  const running = threads().find((task) => task.state === "running");
  assert.ok(running);
  await runCauseEffect(agents.closeTask({ agentId: worker.id, taskId: running.id }));
  await waitFor("the sender to learn of the archived running thread", () => stopNotes() === 6);
  for (let index = 0; index < 8; index += 1) release(`held-fill-${index}`);
  await idle(worker.id);
  await idle(lead.id);
  pass(
    "A waiting request does not run after its thread is archived, deleted or stopped",
    (await chat(worker.id)).messages.length === ownBefore &&
      [archived, deleted, stopped, cancelled, running].every(
        (task) =>
          !mailbox
            .conversationMessages(lead.id)
            .some((message) => message.text === `Result of held-fill-${task.title.split(" ").at(-1)}`),
      ),
  );

  await ask("thread-chatty", { text: "STEP:held-chatty", newThreadTitle: "Chatty" });
  const chatty = await waitFor("the chatty thread to run", () =>
    threads().find((task) => task.title === "Chatty" && task.activeTurnId),
  );
  const brief = mailbox
    .conversationMessages(lead.id)
    .find(({ exchange }) => exchange?.recipientThread?.taskId === chatty.id)?.exchange;
  assert.ok(brief);
  const early = await runCauseEffect(
    mailbox.enqueue({
      sender: { kind: "agent", agentId: worker.id },
      senderTaskId: chatty.id,
      recipientAgentIds: [lead.id],
      text: "Early result.",
      replyToMessageId: brief.messageId,
      idempotencyKey: "early-result",
    }),
  );
  await ask("thread-chatty-more", { text: "STEP:held-more", replyToMessageId: early.messageId });
  const more = await waitFor("the follow-up to wait in the thread", () =>
    threads()
      .find((task) => task.id === chatty.id)
      ?.queuedMessages.find((message) => message.text === "STEP:held-more"),
  );
  await runCauseEffect(agents.stopTask({ agentId: worker.id, taskId: chatty.id }));
  const moreStatus = () => mailbox.getDelivery(more.deliveryId)?.delivery.status;
  pass(
    "Stop also ends a follow-up on a result that did not say that it needs no reply",
    moreStatus() === "cancelled",
    moreStatus(),
  );
  release("held-more");
  await idle(worker.id);
  await idle(lead.id);

  const threadStore = new AgentThreadStore(database);
  const open = () => threadStore.openTaskIds(worker.id, "ordinary");
  const ownThread = threadStore.create({
    agentId: worker.id,
    origin: "user",
    title: "Own thread",
    titleSource: "auto",
  });
  await runCauseEffect(
    mailbox.enqueue({
      sender: { kind: "agent", agentId: lead.id },
      recipientAgentIds: [worker.id],
      taskId: ownThread.taskId,
      text: "An answer that is the oldest message left.",
      replyToMessageId: null,
      expectsReply: false,
      idempotencyKey: "own-thread-answer",
    }),
  );
  pass(
    "A thread that a person started never names a teammate as its starter",
    mailbox.teammateStarter(worker.id, ownThread.taskId) === null &&
      mailbox
        .conversationMessages(lead.id)
        .every(({ exchange }) => exchange?.recipientThread?.taskId !== ownThread.taskId),
  );
  while (open().length < INPUT_LIMITS.agentTasks)
    threadStore.create({ agentId: worker.id, origin: "user", title: "Filler", titleSource: "auto" });
  const full = open();
  const roomy = await ask("thread-roomy", { text: "Read this.", newThreadTitle: "Roomy" });
  pass(
    "A new thread archives an idle one when the list of the teammate is full",
    roomy.success && threads().some((task) => task.title === "Roomy") && full.some((id) => !open().includes(id)),
    roomy.text,
  );
}

const sentMessage = z.object({ messageId: z.string().optional(), thread: z.object({ taskId: z.string() }).optional() });

const waitingHistory = z.object({
  waitingAgentMessages: z.number().optional(),
  stateNote: z.string().optional(),
  messages: z.array(z.object({ text: z.string() })).default([]),
});

async function checkWaitingReplies() {
  const lead = await create("Waiter");
  const worker = await create("Answerer");
  const run = async (step: string, batches: unknown[], count: number) => {
    writeFileSync(planFile, JSON.stringify({ ...JSON.parse(readFileSync(planFile, "utf8")), [step]: batches }));
    await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: `STEP:${step}` }, PERSON));
    return (total = count) =>
      waitFor(`${total} ${step} tool results`, () => {
        const found = toolLogs().filter((item) => item.step === step);
        return found.length >= total ? found.map((item) => item.result?.contentItems[0]?.text ?? "") : null;
      });
  };
  const work = (name: string, thread = {}) => ({
    tool: "send_message",
    args: { recipientAgentIds: [worker.id], text: `STEP:held-${name}`, ...thread },
  });
  const looks = [
    { tool: "history_read", args: {} },
    { tool: "history_search", args: { query: "Result" } },
    { tool: "history_search", args: {} },
  ];
  const asked = await run(
    "waits-look",
    [
      [work("waits-thread", { newThreadTitle: "Waiting job" })],
      [work("waits-chat")],
      "release",
      ...looks.map((look) => [look]),
    ],
    5,
  );
  const taskId = sentMessage.parse(JSON.parse((await asked(2))[0] ?? "")).thread?.taskId;
  const sideThread = new AgentThreadStore(database).create({
    agentId: lead.id,
    origin: "user",
    title: "Side",
    titleSource: "auto",
  });
  for (const text of ["STEP:held-waits-side", "A second note for the side thread."])
    await runCauseEffect(
      mailbox.enqueue({
        sender: { kind: "agent", agentId: worker.id },
        recipientAgentIds: [lead.id],
        taskId: sideThread.taskId,
        text,
        expectsReply: false,
        idempotencyKey: `waits-side-${text}`,
      }),
    );
  for (const name of ["waits-thread", "waits-chat"]) writeFileSync(`${releasePrefix}held-${name}`, "");
  await waitFor(
    "both results to wait",
    () =>
      agents
        .listQueue(lead.id)
        .deliveries.filter(({ status, text }) => status === "queued" && text.includes("Result of")).length === 2,
  );
  writeFileSync(`${releasePrefix}waits-look-2`, "");
  const during = (await asked()).slice(2);
  const sideThreadWaits = mailbox.queuedTaskMessages(lead.id, sideThread.taskId).length > 0;
  pass(
    "The history of a chat counts the agent messages that wait for it, not those of its side thread",
    sideThreadWaits &&
      during.length === looks.length &&
      during.every((text) => {
        const { waitingAgentMessages, stateNote } = waitingHistory.parse(JSON.parse(text));
        return waitingAgentMessages === 2 && stateNote?.includes("after this turn ends");
      }),
    during.join(" | "),
  );
  pass("The history does not show the text of a waiting result", !during.join().includes("Result of held-waits"));
  writeFileSync(`${releasePrefix}held-waits-side`, "");
  await idle(lead.id);
  const later = await (
    await run(
      "waits-later",
      [
        [looks[0]],
        [{ tool: "history_read", args: { taskId } }],
        [{ tool: "history_read", args: { taskId: "unknown" } }],
      ],
      3,
    )
  )();
  const history = waitingHistory.parse(JSON.parse(later[0] ?? ""));
  pass(
    "After the turn, the history shows the results and no waiting note",
    history.waitingAgentMessages === undefined &&
      history.stateNote === undefined &&
      history.messages.filter(({ text }) => text.includes("Result of held-waits")).length === 2,
    later[0],
  );
  pass(
    "The refusal of a teammate's thread says whose it is, and an unknown thread keeps the general refusal",
    Boolean(taskId) &&
      later[1]?.includes("belongs to the teammate") === true &&
      later[2]?.includes(sourceText("error.backend.threadNotFound")) === true,
    later.slice(1).join(" | "),
  );
}

async function checkRepeatedMessages() {
  const lead = await create("Repeater");
  const worker = await create("Receiver");
  const message = (args: TeammateMessage) => ({
    tool: "send_message",
    args: { recipientAgentIds: [worker.id], expectsReply: false, ...args },
  });
  const status = message({ text: "Status: ready." });
  type Call = { tool: string; args: object };
  const run = async (step: string, batches: (Call[] | "steer" | "release")[], pause?: () => Promise<unknown>) => {
    writeFileSync(planFile, JSON.stringify({ ...JSON.parse(readFileSync(planFile, "utf8")), [step]: batches }));
    const results = (count: number) =>
      waitFor(`${count} ${step} tool results`, () => {
        const found = toolLogs().filter((item) => item.step === step);
        return found.length >= count ? found : null;
      });
    await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: `STEP:${step}` }, PERSON));
    if (pause) {
      await results(1);
      await pause();
    }
    const calls = batches.flatMap((batch) => (typeof batch === "string" ? [] : batch));
    const entries = await results(calls.length);
    await idle(lead.id);
    await idle(worker.id);
    return entries.map((entry) => {
      assert.ok(entry.result?.success, JSON.stringify(entry));
      return sentMessage.parse(JSON.parse(entry.result.contentItems[0]?.text ?? ""));
    });
  };
  const ids = (sent: { messageId?: string | undefined }[]) => sent.map(({ messageId }) => messageId);
  const received = (text: string) =>
    agents
      .listQueue(worker.id)
      .deliveries.filter((delivery) => delivery.sender.kind === "agent" && delivery.text === text).length;

  const burst = ids(
    await run("repeat-burst", [
      [status, status, status, status, status],
      [status],
      [message({ text: "Status: changed." })],
    ]),
  );
  pass(
    "Identical messages in one turn reach the teammate once, also from parallel calls",
    new Set(burst.slice(0, 6)).size === 1 && received("Status: ready.") === 1,
    burst.join(),
  );
  pass(
    "A message with new text in the same turn is sent",
    burst[6] !== burst[0] && received("Status: changed.") === 1,
    burst.join(),
  );
  const again = ids(await run("repeat-new-turn", [[status]]));
  pass(
    "The same message in a new turn is sent",
    again[0] !== burst[0] && received("Status: ready.") === 2,
    again.join(),
  );
  const proceed = message({ text: "Continue." });
  const steered = ids(
    await run("repeat-steered", [[proceed], "steer", [proceed]], () =>
      runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "Ask once more." }, PERSON)),
    ),
  );
  pass(
    "The same message is sent again after a new message joins the turn",
    steered[0] !== steered[1] && received("Continue.") === 2,
    steered.join(),
  );

  const reportFile = join(root, "report.md");
  await writeFile(reportFile, "Draft.");
  const attachment = message({ text: "The report is attached.", paths: [reportFile] });
  const attached = ids(
    await run("repeat-file", [[attachment, attachment], "release", [attachment]], async () => {
      await writeFile(reportFile, "Final report.");
      await writeFile(`${releasePrefix}repeat-file-1`, "");
    }),
  );
  pass(
    "A message with a changed file is sent again, and one with the same file is not",
    attached[0] === attached[1] && attached[1] !== attached[2] && received("The report is attached.") === 2,
    attached.join(),
  );

  const held = message({ text: "STEP:held-stopped-work", expectsReply: true });
  const stop = { tool: "interrupt_agent", args: { agentId: worker.id } };
  const resent = ids(
    await run("repeat-stopped", [[held], "release", [stop], "release", [held]], async () => {
      await waitFor("the teammate to start", () =>
        agents
          .listQueue(worker.id)
          .deliveries.some((delivery) => delivery.text === held.args.text && delivery.status === "running"),
      );
      const { markTerminal } = mailbox;
      const ending = Promise.withResolvers<void>();
      const answered = Promise.withResolvers<void>();
      mailbox.markTerminal = (deliveryId, status, error) => {
        ending.resolve();
        return Effect.promise(() => answered.promise).pipe(Effect.andThen(markTerminal(deliveryId, status, error)));
      };
      await writeFile(`${releasePrefix}repeat-stopped-1`, "");
      await ending.promise;
      mailbox.markTerminal = markTerminal;
      await writeFile(`${releasePrefix}repeat-stopped-3`, "");
      await waitFor(
        "the request to go out again",
        () => toolLogs().filter((item) => item.step === "repeat-stopped").length === 3,
      );
      answered.resolve();
      await writeFile(`${releasePrefix}held-stopped-work`, "");
    }),
  );
  pass(
    "A request that the agent stopped is sent again, also while the stopped turn still ends",
    resent[0] !== resent[2],
    resent.join(),
  );

  const start = (newThreadTitle: string) => message({ text: "Check the prices.", newThreadTitle, expectsReply: true });
  const started = await run("repeat-thread", [[start("Prices"), start("Prices"), start("Prices")], [start("Costs")]]);
  const titles = agents
    .listTasks(worker.id)
    .tasks.map((task) => task.title)
    .sort();
  pass(
    "Identical requests for a new thread start one thread, and another title starts its own",
    new Set(started.slice(0, 3).map(({ thread }) => thread?.taskId)).size === 1 &&
      new Set(ids(started)).size === 2 &&
      titles.join() === "Costs,Prices",
    `${titles.join()} ${JSON.stringify(started)}`,
  );
}

async function checkReplyReceipt() {
  const sender = (await create("Answerer")).id;
  const recipient = (await create("Asker")).id;
  const call = (target: string, text: string, replyToMessageId?: string) => ({
    tool: "send_message",
    args: { recipientAgentIds: [target], text, expectsReply: false, replyToMessageId },
  });
  const send = async (agentId: string, step: string, calls: ReturnType<typeof call>[]) => {
    const plan = { ...JSON.parse(readFileSync(planFile, "utf8")), [step]: calls.map((item) => [item]) };
    writeFileSync(planFile, JSON.stringify(plan));
    await runCauseEffect(agents.sendMessage({ agentId, text: `STEP:${step}` }, PERSON));
    const entries = await waitFor(`the ${step} tool results`, () => {
      const found = toolLogs().filter((item) => item.step === step);
      return found.length === calls.length ? found : null;
    });
    await idle(agentId);
    return entries.map(({ result }) => {
      const text = result?.contentItems.map((item) => item.text).join("\n") ?? "";
      return { success: result?.success === true, text };
    });
  };
  const receiptOf = (result: { success: boolean; text: string } | undefined) => {
    const receipt = result?.success ? JSON.parse(result.text) : null;
    return isQueuedMessageReceipt(receipt) ? receipt : null;
  };
  const [request] = await send(recipient, "receipt-request", [call(sender, "Check the report.")]);
  const original = receiptOf(request);
  assert.ok(original, request?.text);
  await idle(sender);
  const replies = () =>
    agents.listQueue(recipient).deliveries.filter((item) => item.replyToMessageId === original.messageId);

  database.connection.exec(`
    CREATE TEMP TRIGGER reject_reply BEFORE INSERT ON projection_mailbox_messages
    WHEN NEW.reply_to_message_id IS NOT NULL
    BEGIN SELECT RAISE(ABORT, 'Test mailbox write failure'); END
  `);
  try {
    const [rejected] = await send(sender, "receipt-rejected", [call(recipient, "Rejected.", original.messageId)]);
    pass(
      "A failed mailbox write reports failure and saves no reply",
      !!rejected && !rejected.success && replies().length === 0,
      rejected?.text,
    );
  } finally {
    database.connection.exec("DROP TRIGGER reject_reply");
  }

  const shownToSender = new Map<string, string | undefined>();
  const shownTexts = new Set<string>();
  const recordShown = (event: AgentEvent) => {
    const messages =
      event.type === "conversation" || event.type === "agent-task-conversation"
        ? event.snapshot.messages
        : event.type === "conversation-page"
          ? event.page.messages
          : [];
    for (const { exchange, text } of messages) {
      shownTexts.add(text);
      if (exchange?.direction === "outgoing") shownToSender.set(exchange.messageId, exchange.deliveries[0]?.status);
    }
  };
  agents.on("event", recordShown);
  const read = database.deletedConversationMessageIds;
  let failuresLeft = 0;
  let failsFor = (_threadId: string) => false;
  const failRefreshes = (agentId: string, count: number, when: () => boolean) => {
    const failingThread = store.ensureThreadIdNow(agentId);
    failsFor = (threadId) => threadId === failingThread && when();
    failuresLeft = count;
  };
  const afterNextReply = () => {
    const saved = replies().length;
    return () => replies().length > saved;
  };
  database.deletedConversationMessageIds = (threadId) => {
    if (failuresLeft > 0 && failsFor(threadId)) {
      failuresLeft -= 1;
      throw new Error("database disk image is malformed");
    }
    return read.call(database, threadId);
  };
  try {
    failRefreshes(sender, 2, afterNextReply());
    const reply = call(recipient, "Report checked.", original.messageId);
    const [sent, repeated] = await send(sender, "receipt-refresh", [reply, reply]);
    const receipt = receiptOf(sent);
    pass("A failed chat refresh keeps the successful send result", failuresLeft === 0 && !!receipt, sent?.text);
    await idle(recipient);
    const [delivery] = replies();
    pass(
      "A repeated call returns the same receipt and delivers the reply once",
      receiptOf(repeated)?.messageId === receipt?.messageId &&
        replies().length === 1 &&
        delivery?.id === receipt?.deliveries[0]?.id &&
        delivery?.status === "completed",
      repeated?.text,
    );
    const chat = await runCauseEffect(agents.readConversation(sender));
    pass(
      "The sender sees one copy after the chat refreshes",
      chat.messages.filter((message) => message.exchange?.messageId === receipt?.messageId).length === 1,
    );

    failRefreshes(recipient, 1, afterNextReply());
    const late = call(recipient, "Checked again.", original.messageId);
    const [saved] = await send(sender, "receipt-recipient", [late]);
    const savedId = receiptOf(saved)?.messageId;
    pass(
      "A failed refresh of the recipient's chat keeps the successful send result",
      failuresLeft === 0 && !!savedId,
      saved?.text,
    );
    await idle(recipient);
    pass(
      "The recipient still gets that reply once",
      replies()
        .filter((item) => item.text === late.args.text)
        .map((item) => item.status)
        .join() === "completed",
    );

    const last = call(recipient, "All done.", original.messageId);
    const lastReply = () => replies().find((item) => item.text === last.args.text);
    failRefreshes(sender, 1, () => lastReply()?.status === "completed");
    const [ended] = await send(sender, "receipt-ended", [last]);
    const endedId = receiptOf(ended)?.messageId;
    assert.ok(endedId, ended?.text);
    await idle(recipient);
    await waitFor("the failed refresh", () => failuresLeft === 0);
    await waitFor(
      "the sender's chat to show the finished reply",
      () => shownToSender.get(endedId) === "completed",
      3_000,
    );
    pass("A failed sender refresh at the end of the recipient's turn is repaired", true);

    const startBusyTurn = async () => {
      const previous = agents.listQueue(recipient).deliveries.map(({ id }) => id);
      const plan = { ...JSON.parse(readFileSync(planFile, "utf8")), "receipt-busy": ["steer"] };
      writeFileSync(planFile, JSON.stringify(plan));
      await runCauseEffect(agents.sendMessage({ agentId: recipient, text: "STEP:receipt-busy" }, MEMBER));
      return waitFor("the recipient to start work", () =>
        agents.listQueue(recipient).deliveries.find((item) => item.status === "running" && !previous.includes(item.id)),
      );
    };
    for (const [chat, agentId] of [
      ["sender", sender],
      ["recipient", recipient],
    ] as const) {
      const active = await startBusyTurn();
      failRefreshes(agentId, 1, afterNextReply());
      const text = `One more for the ${chat}.`;
      const [steered] = await send(sender, `receipt-steered-${chat}`, [call(recipient, text, original.messageId)]);
      pass(
        `A failed ${chat} refresh does not interrupt a reply to a busy recipient`,
        failuresLeft === 0 && receiptOf(steered)?.deliveries[0]?.status === "running",
        steered?.text,
      );
      await idle(recipient);
      pass(
        `The busy recipient gets the reply in the current turn after a failed ${chat} refresh`,
        replies().some((item) => item.text === text && item.turnId === active.turnId && item.status === "completed"),
      );
    }

    const plan = { ...JSON.parse(readFileSync(planFile, "utf8")), "receipt-thread": ["steer", "release"] };
    writeFileSync(planFile, JSON.stringify(plan));
    const { id: taskId } = await runCauseEffect(
      agents.startTask({ agentId: recipient, text: "STEP:receipt-thread" }, PERSON),
    );
    const threadTurn = await waitFor("the thread to start work", () => agents.readTask(recipient, taskId).activeTurnId);
    const addition = "Add the prices to the thread.";
    failRefreshes(recipient, 1, () =>
      mailbox
        .findDeliveriesByTurn(recipient, threadTurn)
        .some(({ delivery }) => delivery.text === addition && delivery.status === "running"),
    );
    await runCauseEffect(agents.sendMessage({ agentId: recipient, taskId, text: addition }, PERSON));
    await waitFor("the message to join the thread", () => failuresLeft === 0);
    await waitFor("the thread to show the message", () => shownTexts.has(addition), 3_000);
    pass("A failed main chat refresh does not hide a message that joined a thread", true);
    await writeFile(`${releasePrefix}receipt-thread-1`, "");
    await waitFor("the thread to finish", () => agents.readTask(recipient, taskId).activeTurnId === null);
  } finally {
    agents.off("event", recordShown);
    database.deletedConversationMessageIds = read;
  }
}

async function checkTeammateReads() {
  const coordinator = await create("Coordinator");
  const worker = await create("Worker");
  const scout = await runCauseEffect(
    store.createAgent({ name: "Scout", description: "Finds sources.", avatarSeed: "scout", avatarHue: null }),
  );
  const request = (recipientId: string, text: string, expectsReply = true, replyToMessageId?: string) => ({
    tool: "send_message",
    args: { recipientAgentIds: [recipientId], text, expectsReply, replyToMessageId },
  });
  const addSteps = (steps: { [step: string]: ReturnType<typeof request> }) =>
    writeFileSync(planFile, JSON.stringify({ ...JSON.parse(readFileSync(planFile, "utf8")), ...steps }));
  addSteps({
    "reads-delegate": request(worker.id, "Read the notes."),
    "reads-chain": request(worker.id, "STEP:reads-ask-scout"),
    "reads-ask-scout": request(scout.id, "STEP:reads-found"),
    "reads-report": request(coordinator.id, "The source is ready.", false),
    "reads-chain-silent": request(worker.id, "STEP:reads-ask-scout-silent"),
    "reads-ask-scout-silent": request(scout.id, "STEP:says-says-source"),
    "reads-marked": request(worker.id, "STEP:reads-two-parts"),
    "reads-update": request(worker.id, "The notes moved.", false),
    "reads-ask-background": request(worker.id, "STEP:reads-background"),
    "reads-ask-limited": request(worker.id, "STEP:reads-limited"),
    "reads-ask-released": request(worker.id, "STEP:reads-released"),
  });
  const release = (step: string) => writeFileSync(`${releasePrefix}${step}`, "");
  const openTurns = new Set<string>();
  agents.on("event", (event) => {
    if (event.type === "turn-started") openTurns.add(event.turnId);
    if (event.type === "turn-completed") openTurns.delete(event.turnId);
  });
  const unread = (agentId: string) =>
    database.connection
      .prepare("SELECT 1 FROM projection_thread_reads WHERE thread_id = ? AND member_id = ?")
      .get(store.get(agentId)?.threadId ?? "", PERSON.id) === undefined
      ? null
      : (agents.listConversationReads(PERSON.id)[agentId]?.unreadCount ?? null);
  const answers = async (agentId: string) =>
    (await runCauseEffect(agents.readConversation(agentId))).messages.filter((item) => item.author === "assistant");
  const markRead = async (agentId: string) => {
    const last = (await runCauseEffect(agents.readConversation(agentId))).messages.at(-1);
    await runCauseEffect(agents.markConversationRead(agentId, PERSON.id, last?.id ?? null));
  };
  const settle = () =>
    waitFor(
      "the agents to finish",
      () =>
        openTurns.size === 0 &&
        [coordinator, worker, scout].every((agent) =>
          agents
            .listQueue(agent.id)
            .deliveries.every((delivery) => !["queued", "starting", "running"].includes(delivery.status)),
        ),
    );
  const ask = async (agentId: string, text: string) => {
    await runCauseEffect(agents.sendMessage({ agentId, text }, PERSON));
    if (text.startsWith("STEP:")) await stepResult(text.slice("STEP:".length));
    await settle();
  };
  for (const agent of [coordinator, worker]) await markRead(agent.id);

  const before = (await answers(worker.id)).length;
  await ask(coordinator.id, "STEP:reads-delegate");
  pass(
    "The result that a teammate gave to the asking agent stays read",
    unread(worker.id) === 0 && (await answers(worker.id)).length === before + 1,
    String(unread(worker.id)),
  );
  pass("The asking agent's result for the person is unread", (unread(coordinator.id) ?? 0) > 0);

  await markRead(coordinator.id);
  await ask(coordinator.id, "STEP:reads-chain");
  const scoutUnread = unread(scout.id);
  pass(
    "A chain of teammates leaves only the asked agent unread, also for an agent that the person never opened",
    unread(worker.id) === 0 &&
      scoutUnread === 0 &&
      (await answers(scout.id)).length === 1 &&
      (unread(coordinator.id) ?? 0) > 0,
    `${unread(worker.id)} ${scoutUnread} ${unread(coordinator.id)}`,
  );
  await ask(coordinator.id, "STEP:reads-chain-silent");
  const passedOn = agents.listQueue(coordinator.id).deliveries.filter(({ text }) => text.includes("STEP:source"));
  pass(
    "A teammate's work on another agent's answer stays read, because the asking agent gets it",
    unread(worker.id) === 0 && unread(scout.id) === 0 && passedOn.length === 1,
    `${unread(worker.id)} ${unread(scout.id)} ${JSON.stringify(passedOn)}`,
  );
  await markRead(worker.id);

  await ask(coordinator.id, "STEP:reads-update");
  pass("The answer to an update that nobody else receives is unread", unread(worker.id) === 1);

  await markRead(worker.id);
  await ask(worker.id, "Say hello.");
  pass("The answer to a direct message is unread", unread(worker.id) === 1);
  await ask(coordinator.id, "STEP:reads-delegate");
  pass("Work for a teammate keeps an earlier unread answer unread", (unread(worker.id) ?? 0) > 0);

  await markRead(worker.id);
  await runCauseEffect(agents.sendMessage({ agentId: coordinator.id, text: "STEP:reads-marked" }, PERSON));
  const threadId = store.get(worker.id)?.threadId ?? "";
  const part = await waitFor("the first part of the answer", () =>
    database
      .readConversationPage(worker.id, threadId, { type: "latest" }, 20)
      .messages.find((item) => item.text === "First part."),
  );
  await runCauseEffect(agents.markConversationUnread(worker.id, PERSON.id, part.id));
  release("reads-two-parts");
  await settle();
  pass("An answer that the person marked unread during the turn stays unread", (unread(worker.id) ?? 0) > 0);

  await markRead(worker.id);
  await ask(coordinator.id, "STEP:reads-delegate");
  const result = agents
    .listQueue(coordinator.id)
    .deliveries.findLast(({ sender }) => sender.kind === "agent" && sender.agentId === worker.id);
  addSteps({ "reads-follow-up": request(worker.id, "Read them again.", true, result?.messageId) });
  const beforeFollowUp = (await answers(worker.id)).length;
  await ask(coordinator.id, "STEP:reads-follow-up");
  pass(
    "A follow-up request that the asking agent sends as a reply stays read",
    result !== undefined && unread(worker.id) === 0 && (await answers(worker.id)).length === beforeFollowUp + 1,
    String(unread(worker.id)),
  );

  await ask(coordinator.id, "STEP:reads-ask-background");
  release("reads-background");
  const answered = (agentId: string, text: string) =>
    waitFor(`the answer "${text}"`, () =>
      database
        .readConversationPage(agentId, store.get(agentId)?.threadId ?? "", { type: "latest" }, 20)
        .messages.some((item) => item.text === text),
    );
  await answered(worker.id, "The build is complete.");
  await settle();
  pass(
    "A later result of background work for a teammate stays read",
    unread(worker.id) === 0 &&
      agents.listQueue(coordinator.id).deliveries.some(({ text }) => text.includes("The build is complete.")),
    String(unread(worker.id)),
  );

  await runCauseEffect(agents.sendMessage({ agentId: coordinator.id, text: "STEP:reads-ask-limited" }, PERSON));
  await answered(worker.id, "Part before the limit.");
  await waitFor("the usage limit", () =>
    agents.getRuntimeSnapshot().usageLimits?.some((limit) => limit.agentId === worker.id),
  );
  await ask(worker.id, "Say hello.");
  pass(
    "Work for a teammate that a usage limit stopped hides no answer to the person",
    (unread(worker.id) ?? 0) > 0,
    String(unread(worker.id)),
  );

  await markRead(worker.id);
  const leaving = await create("Leaving");
  await runCauseEffect(agents.sendMessage({ agentId: leaving.id, text: "STEP:reads-ask-released" }, PERSON));
  await stepResult("reads-ask-released");
  await idle(leaving.id);
  await runCauseEffect(agents.deleteAgent(leaving.id));
  release("reads-released");
  await settle();
  pass("A result for an agent that was deleted is unread", unread(worker.id) === 1, String(unread(worker.id)));
}

async function checkStudioToolsAfterHelpers() {
  const project = await runCauseEffect(
    store.createAgent({ name: "Space race", description: GAME_STUDIO_PROMPT, avatarSeed: "space", avatarHue: null }),
  );
  const teammate = await create("Teammate");
  const playtest = { tool: "playtest_game", args: {} };
  const previousFile = { tool: "previous_game_file", args: {} };
  const visitorData = { tool: "app_visitor_data", args: { what: "answers" } };
  writeFileSync(
    planFile,
    JSON.stringify({
      ...JSON.parse(readFileSync(planFile, "utf8")),
      "studio-person-test": playtest,
      "studio-person-file": previousFile,
      "studio-unknown-test": playtest,
      "studio-unknown-file": previousFile,
      "studio-agent-test": playtest,
      "studio-agent-file": previousFile,
      "studio-person-data": visitorData,
      "studio-unknown-data": visitorData,
      "studio-agent-data": visitorData,
      "ask-studio-data": {
        tool: "send_message",
        args: { recipientAgentIds: [project.id], text: "STEP:studio-agent-data", expectsReply: false },
      },
      "ask-studio-test": {
        tool: "send_message",
        args: { recipientAgentIds: [project.id], text: "STEP:studio-agent-test", expectsReply: false },
      },
      "ask-studio-file": {
        tool: "send_message",
        args: { recipientAgentIds: [project.id], text: "STEP:studio-agent-file", expectsReply: false },
      },
    }),
  );
  const laterCall = async (step: string) => {
    await waitFor(`the request ${step}`, () =>
      agents.listQueue(project.id).deliveries.some(({ text }) => text.includes(`STEP:${step}`)),
    );
    await idle(project.id);
    writeFileSync(`${releasePrefix}${step}`, "");
    const result = await stepResult(step);
    return result.text.includes("Only a person's request in ");
  };
  for (const tool of ["test", "file", "data"]) {
    for (const origin of ["person", "unknown"]) {
      await runCauseEffect(agents.sendMessage({ agentId: project.id, text: `STEP:studio-${origin}-${tool}` }, PERSON));
      pass(
        `App Studio ${origin === "person" ? "keeps" : "refuses"} the ${tool} tool in a later turn, request: ${origin}`,
        (await laterCall(`studio-${origin}-${tool}`)) === (origin === "unknown"),
      );
    }
    await runCauseEffect(agents.sendMessage({ agentId: teammate.id, text: `STEP:ask-studio-${tool}` }, PERSON));
    pass(
      `App Studio refuses the ${tool} tool in a later turn, request: teammate`,
      await laterCall(`studio-agent-${tool}`),
    );
  }
}

type ChannelWrite = "agentSave" | "command" | "postNote" | "setImage";
type PlanCall = { tool: string; args: object };

async function checkLinkedTaskTools() {
  const { OpenBotMcpServer } = await import("../src/main/openbot-mcp-server");
  const mcpRoot = join(userData, "mcp");
  const app: McpServerConfig = {
    id: "",
    name: "notes-app",
    transport: "http",
    enabled: true,
    command: "",
    args: [],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    url: "http://127.0.0.1:9/mcp",
    headers: [],
  };
  const [notes] = await runCauseEffect(agents.saveMcpServer({ config: app }));
  assert.ok(notes);
  const saved: McpServerConfig[] = [];
  const server = new OpenBotMcpServer(mcpRoot, {
    agents,
    actions: () => {
      const host = actionFixture(agents, tables);
      return { ...host, workflowStore: { ...host.workflowStore, list: () => [] } };
    },
    mailbox,
    turnAnswer: (agentId, turnId) =>
      latestTurnAnswer(database.readTurnAssistantMessages(agentId, turnId), turnId)?.text ?? null,
    hostId: () => "own-host",
    checkLink: () => Effect.succeed(null),
    linkRequest: () => Effect.die("This check does not call the linked server."),
    listServers: () => saved,
    savePeer: ({ config }) =>
      Effect.sync(() => {
        saved.push({ ...config, id: `saved-${saved.length}` });
        return saved;
      }),
    removeServer: () => Effect.succeed(saved),
  });
  const planner = await create("Planner");
  const builder = await create("Builder");
  const checker = await create("Checker");
  const manage = async (input: McpManagementInput) =>
    decodeMcpManagementState(await Effect.runPromise(server.manage(parseMcpManagementInput(input))));
  const toolsOf = async (hostId: string) =>
    (await manage({ action: "list" })).links?.find((link) => link.hostId === hostId)?.tools;
  const permit = (tool: McpLinkTool, on: boolean) => manage({ action: "linkTool", peerHostId: "peer-a", tool, on });
  const link = () => manage({ action: "link", peerHostId: "peer-a", peerName: "Office server" });
  const plan = (steps: Record<string, PlanCall | ("release" | PlanCall[])[]>) =>
    writeFileSync(planFile, JSON.stringify({ ...JSON.parse(readFileSync(planFile, "utf8")), ...steps }));
  const refusalSchema = z.object({ error: z.string() });
  const sentTask = z.object({ taskRef: z.string(), receipt: z.string(), state: z.string(), next: z.string() });
  const taskAnswer = z.object({ answer: z.string().nullable(), next: z.string().optional() });
  const requestFrom = async <T>(
    schema: z.ZodType<T>,
    peer: string,
    method: string,
    params: { name?: string; arguments?: Record<string, string> },
  ): Promise<T> => {
    const answer = await Effect.runPromise(
      server.handleLink(peer, JSON.stringify({ jsonrpc: "2.0", id: 1, method, params })),
    );
    assert.equal(answer.status, 200, answer.body);
    return schema.parse(JSON.parse(answer.body));
  };
  const answerOf = <T>(schema: z.ZodType<T>) => z.object({ result: z.object({ structuredContent: schema }) });
  const callFrom = async <T>(schema: z.ZodType<T>, name: string, args: Record<string, string>): Promise<T> =>
    (await requestFrom(answerOf(schema), "peer-a", "tools/call", { name, arguments: args })).result.structuredContent;
  const settled = (deliveryId: string) =>
    waitFor("the linked work to end", () => {
      const delivery = mailbox.getDelivery(deliveryId)?.delivery;
      return delivery && !["queued", "starting", "running"].includes(delivery.status) && delivery;
    });
  const startTask = (step: string) =>
    callFrom(sentTask, "start_task", { agentId: planner.id, text: `STEP:${step}`, requestId: step });
  const linkedResult = async (step: string) => {
    const result = await stepResult(step);
    return result.success ? result : { ...result, text: refusalSchema.parse(JSON.parse(result.text)).error };
  };
  const linkedCall = async (step: string, tool: string, args: PlanCall["args"]) => {
    plan({ [step]: { tool, args } });
    const { receipt } = await startTask(step);
    const result = await linkedResult(step);
    await settled(receipt);
    return result;
  };
  const receiptSchema = z.object({ deliveries: z.array(z.object({ id: z.string() })).min(1) });
  const sentDelivery = (text: string) => {
    const [receipt] = receiptSchema.parse(JSON.parse(text)).deliveries;
    const delivery = receipt && mailbox.getDelivery(receipt.id)?.delivery;
    assert.ok(delivery);
    return delivery;
  };
  const sessions = () => readJsonLines<{ servers: string[] | null; text: string }>(sessionLog);
  const sessionOf = (text: string) =>
    waitFor(`the session of ${text}`, () => sessions().find((session) => session.text.includes(text)));
  const send = (text: string, more = {}) => ({
    tool: "send_message",
    args: { recipientAgentIds: [builder.id], text, ...more },
  });
  const channelsOff = sourceText("error.agent.linkedTaskChannelsOff", { server: "Office server" });
  const agentsOff = sourceText("error.agent.linkedTaskAgentsOff", { server: "Office server" });
  const toolsOff = sourceText("error.agent.mcpTaskToolsOff");

  try {
    await link();
    const grantFile = async () => {
      const token = readFileSync(join(mcpRoot, "clients", `link-${digest("peer-a").slice(0, 24)}`), "utf8");
      return { id: digest(token), text: readFileSync(join(mcpRoot, "grants", `${digest(token)}.json`), "utf8") };
    };
    const before = await grantFile();
    pass("A new server link permits no OpenBot tools in tasks", JSON.stringify(await toolsOf("peer-a")) === "[]");
    const offChannels = await linkedCall("linked-off-channels", "list_channels", {});
    const offAgents = await linkedCall("linked-off-agents", "list_agents", {});
    const offSend = await linkedCall("linked-off-send", "send_message", send("Hello").args);
    const offTask = await linkedCall("linked-off-task", "start_task", { title: "Task", brief: "Work" });
    pass(
      "Without a permission each tool refuses, and the refusal names the missing permission",
      [offChannels, offAgents, offSend, offTask].every((result) => !result.success) &&
        offChannels.text === channelsOff &&
        offAgents.text === agentsOff &&
        offSend.text === agentsOff &&
        offTask.text === toolsOff,
      JSON.stringify([offChannels, offAgents, offSend, offTask]),
    );
    pass(
      "Without a permission the task gets no note about tools",
      !(await sessionOf("STEP:linked-off-channels")).text.includes("comes from the linked server"),
    );

    const linkedChat = async (step: string) => {
      plan({ [step]: { tool: "list_agents", args: {} } });
      await callFrom(z.object({ messageId: z.string() }).loose(), "send_chat_message", {
        agentId: planner.id,
        text: `STEP:${step}`,
        requestId: step,
      });
      const refused = await linkedResult(step);
      await idle(planner.id);
      return { refused, prompt: (await sessionOf(`STEP:${step}`)).text };
    };
    const chatOff = await linkedChat("chat-off");
    pass(
      "Without a permission a chat message of a linked server gets no note, and the refusal does not call it a task",
      chatOff.refused.text === sourceText("error.agent.mcpChatToolsOff") &&
        !chatOff.refused.text.includes("task") &&
        !chatOff.prompt.includes("comes from the linked server"),
      JSON.stringify(chatOff),
    );
    const toolList = z.object({
      result: z.object({ tools: z.array(z.object({ name: z.string(), description: z.string() })) }),
    });
    const { tools: linkTools } = (await requestFrom(toolList, "peer-a", "tools/list", {})).result;
    const described = (name: string) => linkTools.find((tool) => tool.name === name)?.description ?? "";
    pass(
      "The tool texts send new work to a task, follow-ups to the same task and only conversation to the chat",
      described("send_chat_message").includes("only for conversation") &&
        described("send_chat_message").includes("start_task") &&
        described("start_task").includes("all new work") &&
        described("start_task").includes("send_task_message") &&
        described("send_task_message").includes("later result") &&
        linkTools
          .filter(({ name }) => ["send_chat_message", "start_task", "send_task_message"].includes(name))
          .every(({ description }) => !/permission/i.test(description)) &&
        ["list_channels", "post_channel_message"].every(
          (name) => described(name).includes("cannot create a channel") && described(name).includes("start_task"),
        ),
      JSON.stringify(linkTools),
    );

    await permit("channels", true);
    pass(
      "A permission changes only its own file, not the saved access of the link",
      (await grantFile()).text === before.text && JSON.stringify(await toolsOf("peer-a")) === '["channels"]',
    );
    const channels = await linkedCall("linked-channels", "list_channels", {});
    const stillOff = await linkedCall("linked-channels-send", "send_message", send("Hello").args);
    pass(
      "The channel permission runs only the channel list",
      channels.success && !stillOff.success && stillOff.text === agentsOff,
      `${channels.text} ${stillOff.text}`,
    );
    const note = (await sessionOf("STEP:linked-channels")).text;
    pass(
      "The task note names the permitted tools and no other tool",
      note.includes("openbot.list_channels.") && !note.includes("openbot.send_message"),
      note,
    );

    await permit("agents", true);
    const refusedTools: [string, object][] = [
      ["start_task", { title: "Task", brief: "Work" }],
      ["list_api_keys", {}],
      ["save_mcp_server", {}],
      ["update_profile", { agentId: builder.id, name: "New" }],
      ["create_agent", { name: "New", description: "New" }],
      ["create_routine", {}],
      ["remember", { text: "Remember this" }],
      ["read_agent", { agentId: builder.id }],
      ["channel_create_routine", {}],
      ["channel_remember", { text: "Remember this" }],
    ];
    for (const [tool, args] of refusedTools) {
      const refused = await linkedCall(`linked-refused-${tool.replaceAll("_", "-")}`, tool, args);
      pass(
        `Both permissions together keep ${tool} off`,
        !refused.success && refused.text.includes("No permission for linked servers turns on the tool"),
        refused.text,
      );
    }

    const chatOn = await linkedChat("chat-on");
    pass(
      "With permissions, a chat message of a linked server says at once that they apply only to tasks",
      !chatOn.refused.success &&
        chatOn.refused.text === sourceText("error.agent.linkedChatToolsOff", { server: "Office server" }) &&
        chatOn.prompt.includes('This message comes from the linked server "Office server".') &&
        chatOn.prompt.includes("apply only to tasks") &&
        chatOn.prompt.includes("start_task") &&
        !/list_channels|list_agents|See channels|Send work to agents/.test(
          chatOn.prompt.slice(0, chatOn.prompt.indexOf("STEP:")),
        ),
      JSON.stringify(chatOn),
    );

    const listed = await linkedCall("linked-agents", "list_agents", {});
    pass(
      "The agent permission lists the agents of this server",
      listed.success && listed.text.includes(builder.id) && listed.text.includes(checker.id),
      listed.text,
    );
    plan({
      "linked-send": send("STEP:linked-build"),
      "linked-build": {
        tool: "send_message",
        args: { recipientAgentIds: [checker.id], text: "STEP:linked-check" },
      },
      "linked-check": { tool: "create_routine", args: {} },
    });
    const relayed: Parameters<typeof mailbox.enqueue>[0][] = [];
    const enqueueAll = mailbox.enqueue;
    mailbox.enqueue = (input) => {
      if (input.idempotencyKey?.startsWith(AUTO_RESULT_KEY_PREFIX)) relayed.push(input);
      return enqueueAll(input);
    };
    const { receipt: chainReceipt } = await startTask("linked-send");
    const sent = await linkedResult("linked-send");
    const chained = await linkedResult("linked-build");
    const last = await linkedResult("linked-check");
    const toBuilder = sentDelivery(sent.text);
    const toChecker = sentDelivery(chained.text);
    pass(
      "Work for a teammate runs in its own thread, names the linked server, and keeps the limits along a chain",
      sent.success &&
        chained.success &&
        !last.success &&
        last.text.includes("No permission for linked servers turns on the tool") &&
        mailbox.taskIdForDelivery(toBuilder.id) !== null &&
        mailbox.taskIdForDelivery(toChecker.id) !== null &&
        toBuilder.text.startsWith("Work from the linked server Office server.") &&
        toChecker.text.startsWith("Work from the linked server Office server."),
      `${sent.text} ${chained.text} ${last.text}`,
    );
    for (const { id } of [toChecker, toBuilder]) await settled(id);
    const passedOn = await waitFor("the answer that the teammate passes on", () =>
      relayed.find((input) => input.replyToMessageId === toBuilder.messageId),
    );
    pass(
      "The answer that a teammate passes on from another teammate keeps the origin and the task",
      relayed.length > 1 &&
        relayed.every((input) => input.requesterIds?.join() === `linked-task:${before.id}`) &&
        passedOn.recipientAgentIds.join() === planner.id &&
        passedOn.taskId === mailbox.taskIdForDelivery(chainReceipt),
      JSON.stringify(relayed),
    );
    const reviewer = await create("Reviewer");
    plan({
      "linked-two": send("STEP:linked-two-parts"),
      "linked-two-parts": [
        [send("STEP:says-part-one", { recipientAgentIds: [checker.id] })],
        [send("STEP:fail-preview", { recipientAgentIds: [reviewer.id] })],
      ],
    });
    const replies: Parameters<typeof mailbox.enqueue>[0][] = [];
    mailbox.enqueue = (input) => {
      if (input.replyToMessageId) replies.push(input);
      return enqueueAll(input);
    };
    const { receipt: twoReceipt } = await startTask("linked-two");
    const toTwo = sentDelivery((await linkedResult("linked-two")).text);
    const twoResults = await waitFor("the results of two parts", () => {
      const toPlanner = replies.filter((input) => input.replyToMessageId === toTwo.messageId);
      const parts = ["STEP:part-one", "Status: blocked"].every((part) =>
        replies.some(({ text }) => text.includes(part)),
      );
      return parts && toPlanner.length > 1 && toPlanner;
    });
    mailbox.enqueue = enqueueAll;
    pass(
      "Work with one finished and one failed part returns with its origin to the same task",
      replies.every((input) => input.requesterIds?.join() === `linked-task:${before.id}`) &&
        twoResults.every((input) => input.taskId === mailbox.taskIdForDelivery(twoReceipt)),
      JSON.stringify(replies),
    );
    await settled(toTwo.id);
    await idle(planner.id);
    await runCauseEffect(agents.sendMessage({ agentId: builder.id, text: "Say plain-session." }, PERSON));
    const plain = await sessionOf("Say plain-session.");
    await idle(builder.id);
    const linkedSession = await sessionOf("STEP:linked-build");
    pass(
      "Work from a linked server gives a teammate no apps, and a person's message to it does",
      plain.servers?.some((name) => name.includes("notes")) === true &&
        linkedSession.servers?.some((name) => name.includes("notes")) === false,
      JSON.stringify([plain.servers, linkedSession.servers]),
    );

    plan({
      "linked-ask": send("STEP:says-linked-answered"),
      "linked-answered": [[{ tool: "list_agents", args: {} }], [{ tool: "create_routine", args: {} }]],
    });
    await startTask("linked-ask");
    const answered = await waitFor("both calls after the teammate's answer", () => {
      const calls = toolLogs().filter((entry) => entry.step === "linked-answered");
      return calls.length === 2 && calls;
    });
    await idle(planner.id);
    pass(
      "The turn that a teammate's answer starts keeps the permitted tools and the limits",
      answered[0]?.result?.success === true && answered[1]?.result?.success === false,
      JSON.stringify(answered),
    );
    const prompts = [linkedSession.text, (await sessionOf("STEP:linked-answered")).text];
    pass(
      "The text for a teammate and for its answer asks only for tools that the work has",
      prompts.every(
        (prompt) => !/ask_user|AskUserQuestion|suggest_marketplace_app|no_update|answer_teammate_question/.test(prompt),
      ) && prompts.every((prompt) => prompt.includes("openbot.send_message")),
      prompts.join("\n"),
    );

    plan({
      "ordinary-thread": send("Hello from an ordinary thread.", { newThreadTitle: "Ordinary" }),
    });
    await runCauseEffect(agents.sendMessage({ agentId: planner.id, text: "STEP:ordinary-thread" }, PERSON));
    const ordinaryResult = await linkedResult("ordinary-thread");
    const ordinary = sentDelivery(ordinaryResult.text);
    await idle(builder.id);
    await idle(planner.id);
    const crossed = await linkedCall(
      "linked-crossed",
      "send_message",
      send("Work", { replyToMessageId: ordinary.messageId }).args,
    );
    pass(
      "Work from a linked server cannot enter an ordinary thread of a teammate",
      !crossed.success && crossed.text === sourceText("error.agent.linkedTaskMessageRefused"),
      crossed.text,
    );

    const attached = join(root, "attached.txt");
    writeFileSync(attached, "Report");
    const copies = () =>
      readdirSync(root, { recursive: true, encoding: "utf8" }).filter((path) => path.endsWith("attached.txt")).length;
    const enqueue = mailbox.enqueue;
    let copiesAtCheck = 0;
    mailbox.enqueue = (input) => {
      const { refusal } = input;
      if (!refusal || !input.text.includes("Late work")) return enqueue(input);
      const revoked = Effect.promise(async () => {
        copiesAtCheck = copies();
        await permit("agents", false);
      });
      return enqueue({ ...input, refusal: revoked.pipe(Effect.andThen(refusal)) });
    };
    const late = await linkedCall(
      "linked-late",
      "send_message",
      send("Late work", { paths: [attached], newThreadTitle: "Late" }).args,
    );
    mailbox.enqueue = enqueue;
    pass(
      "A permission that goes off directly before the message is saved stops it and removes the copied files",
      copiesAtCheck === 2 &&
        copies() === 1 &&
        !late.success &&
        late.text === agentsOff &&
        !new AgentThreadStore(database).list(builder.id).some((task) => task.title === "Late"),
      late.text,
    );
    await permit("agents", true);

    await runCauseEffect(store.updateAgent({ agentId: builder.id, taskLimit: 1 }));
    plan({
      "linked-long": send("STEP:linked-running"),
      "linked-running": ["release", [{ tool: "list_agents", args: {} }]],
      "linked-queued": send("STEP:linked-never"),
    });
    await startTask("linked-long");
    await sessionOf("STEP:linked-running");
    await startTask("linked-queued");
    const queuedResult = await linkedResult("linked-queued");
    const queued = sentDelivery(queuedResult.text);
    const waited = queued.status;
    await permit("agents", false);
    writeFileSync(`${releasePrefix}linked-running-0`, "");
    const stopped = await linkedResult("linked-running");
    const never = await settled(queued.id);
    pass(
      "Turning a permission off stops the next call of running work and the start of queued work",
      waited === "queued" &&
        !stopped.success &&
        stopped.text === agentsOff &&
        never.status === "failed" &&
        never.turnId === null &&
        never.error === sourceText("error.agent.linkedWorkAgentsOff", { server: "Office server" }),
      JSON.stringify([waited, stopped, never]),
    );
    await idle(planner.id);

    plan({
      "studio-linked": { tool: "list_agents", args: {} },
      "studio-unknown-linked": { tool: "list_agents", args: {} },
    });
    for (const step of ["studio-linked", "studio-unknown-linked"]) {
      const { receipt } = await startTask(step);
      await settled(receipt);
      writeFileSync(`${releasePrefix}${step}`, "");
      const later = await linkedResult(step);
      pass(
        `A turn that starts by itself in a linked task keeps the limits: ${step}`,
        !later.success && later.text === agentsOff,
        later.text,
      );
    }

    const { receipt } = await startTask("says-ready");
    await settled(receipt);
    const taskId = mailbox.taskIdForDelivery(receipt);
    assert.ok(taskId);
    plan({
      "person-continues": [[{ tool: "list_agents", args: {} }], [send("STEP:says-person-answered")]],
      "person-answered": { tool: "list_agents", args: {} },
    });
    const personMessage = await runCauseEffect(
      agents.sendMessage({ agentId: planner.id, taskId, text: "Continue. STEP:person-continues" }, PERSON),
    );
    const continued = await waitFor("both calls of the person's turn", () => {
      const calls = toolLogs().filter((entry) => entry.step === "person-continues");
      return calls.length === 2 && calls;
    });
    const fromPerson = sentDelivery(continued[1]?.result?.contentItems[0]?.text ?? "");
    pass(
      "A person's message in the task still permits the tools for that turn, as before",
      continued.every((entry) => entry.result?.success === true) &&
        mailbox.taskIdForDelivery(fromPerson.id) === null &&
        mailbox.requesterIds(fromPerson.messageId).length === 0,
      JSON.stringify(continued),
    );
    const afterAnswer = await linkedResult("person-answered");
    pass(
      "The turn that answers work of the person's turn has the limits of the task again",
      !afterAnswer.success && afterAnswer.text === agentsOff,
      afterAnswer.text,
    );
    const linkedPart = mailbox.getDelivery(toBuilder.id);
    const [personDelivery] = personMessage.deliveries;
    const personPart = personDelivery && mailbox.getDelivery(personDelivery.id);
    assert.ok(linkedPart && personPart);
    pass(
      "A turn with a person's message and linked work belongs to the linked server",
      mailbox.mcpSendersBehind([personPart, linkedPart], null).join() === `mcp:${before.id}` &&
        mailbox.mcpSendersBehind([personPart], taskId).length === 0,
    );
    await idle(builder.id);
    await idle(planner.id);

    await permit("agents", true);
    await permit("channels", true);
    await manage({ action: "link", peerHostId: "peer-b", peerName: "Home server" });
    const other = {
      id: mcpTaskSenderId(
        digest(readFileSync(join(mcpRoot, "clients", `link-${digest("peer-b").slice(0, 24)}`), "utf8")),
      ),
      name: "MCP · Home server",
    };
    pass("A permission of one linked server does not reach another one", (await toolsOf("peer-b"))?.length === 0);
    plan({ "studio-unknown-mixed": { tool: "list_channels", args: {} } });
    await runCauseEffect(agents.sendMessage({ agentId: planner.id, taskId, text: "STEP:studio-unknown-mixed" }, other));
    await sessionOf("STEP:studio-unknown-mixed");
    await idle(planner.id);
    writeFileSync(`${releasePrefix}studio-unknown-mixed`, "");
    const mixed = await linkedResult("studio-unknown-mixed");
    pass("Work with two linked servers behind it gets no tools", !mixed.success && mixed.text === toolsOff, mixed.text);

    const channelEditOff = sourceText("error.agent.linkedTaskChannelEditOff", { server: "Office server" });
    const channelPostOff = sourceText("error.agent.linkedTaskChannelPostOff", { server: "Office server" });
    const notOwn = sourceText("error.agent.linkedTaskChannelNotOwn");
    const ordinaryChannel = "ordinary-channel";
    await runCauseEffect(
      agents.channels.command(
        {
          type: "save",
          operationId: "ordinary-channel",
          channelId: ordinaryChannel,
          draft: {
            name: "ordinary",
            title: "",
            instructions: "Keep this text.",
            members: [{ agentId: builder.id }],
            leadAgentId: builder.id,
          },
        },
        PERSON,
      ),
    );
    const members = { memberAgentIds: [builder.id, checker.id], leadAgentId: builder.id };
    const createOff = await linkedCall("channel-create-off", "create_channel", { name: "Release", ...members });
    const postOff = await linkedCall("channel-post-off", "send_to_channel", { channelId: ordinaryChannel, text: "Hi" });
    pass(
      "Creating and posting in channels need their own permissions",
      createOff.text === channelEditOff && postOff.text === channelPostOff,
      `${createOff.text} ${postOff.text}`,
    );
    await permit("channelEdit", true);
    await permit("channelPost", true);
    const created = await linkedCall("channel-create", "create_channel", { name: "Release", ...members });
    pass("A linked task creates a channel", created.success, created.text);
    const ownChannel = z.object({ channel: z.object({ id: z.string() }) }).parse(JSON.parse(created.text)).channel.id;
    const renamed = await linkedCall("channel-rename", "update_channel", { channelId: ownChannel, title: "Plan" });
    const foreignChange = await linkedCall("channel-foreign", "update_channel", {
      channelId: ordinaryChannel,
      instructions: "Changed",
    });
    const foreignPost = await linkedCall("channel-foreign-post", "send_to_channel", {
      channelId: ordinaryChannel,
      text: "Work",
      note: true,
    });
    pass(
      "A linked task changes and posts only in its own channel",
      renamed.success &&
        foreignChange.text === notOwn &&
        foreignPost.text === notOwn &&
        agents.channels.store.get(ordinaryChannel).instructions === "Keep this text.",
      `${renamed.text} ${foreignChange.text} ${foreignPost.text}`,
    );
    const shown = await linkedCall("channel-list", "list_channels", {});
    const shownChannels = z
      .object({ channels: z.array(z.object({ id: z.string(), own: z.boolean() })) })
      .parse(JSON.parse(shown.text)).channels;
    pass(
      "The channel list marks the channels of the linked server",
      shownChannels.some(({ id, own }) => id === ownChannel && own) &&
        shownChannels.some(({ id, own }) => id === ordinaryChannel && !own),
      shown.text,
    );
    const channelSteps = (step: string) => toolLogs().filter((entry) => entry.step === step);
    const channelCalls = (step: string, count: number) =>
      waitFor(`${count} calls of ${step}`, () => {
        const calls = channelSteps(step);
        return calls.length >= count && calls;
      });
    plan({
      "channel-send": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:channel-work" } },
      "channel-work": [
        [{ tool: "channel_history", args: {} }],
        [{ tool: "channel_remember", args: { text: "Remember this" } }],
        [{ tool: "channel_set_instructions", args: { instructions: "Changed" } }],
        [{ tool: "send_message", args: { recipientAgentIds: [builder.id], text: "Note" } }],
        [{ tool: "channel_result", args: { text: "STEP:channel-returned" } }],
      ],
      "channel-returned": [[{ tool: "list_channels", args: {} }], [{ tool: "create_routine", args: {} }]],
    });
    await startTask("channel-send");
    const posted = await linkedResult("channel-send");
    pass("A linked task posts work in its own channel", posted.success, posted.text);
    const work = await channelCalls("channel-work", 5);
    pass(
      "Members of the channel can use only the tools for channel work",
      work.map((entry) => entry.result?.success).join() === "true,false,false,false,true",
      JSON.stringify(work),
    );
    const returnedCalls = await channelCalls("channel-returned", 2);
    pass(
      "The channel result returns to the task and keeps its limits",
      returnedCalls[0]?.result?.success === true && returnedCalls[1]?.result?.success === false,
      JSON.stringify(returnedCalls),
    );
    const assignmentSession = (text: string) =>
      waitFor(`the channel assignment ${text}`, () =>
        sessions().find((session) => session.text.includes("Current assignment") && session.text.includes(text)),
      );
    const channelSession = await assignmentSession("STEP:channel-work");
    const permittedInChannel =
      /^(list_channels|channel_(history|assign|transfer|reply|result)|list_agents|tool_call|tool_describe)$/;
    const namedTools = [...channelSession.text.matchAll(/\bopenbot(?:\.|__)([a-z_]+)|\b(channel_[a-z]+(?:_[a-z]+)*)/g)]
      .map((match) => match[1] ?? match[2] ?? "")
      .filter((name) => name !== "channel_memories");
    pass(
      "The text for a member of the channel names only the tools that the work has",
      namedTools.length > 0 && namedTools.every((name) => permittedInChannel.test(name)),
      namedTools.filter((name) => !permittedInChannel.test(name)).join(),
    );
    pass(
      "Work in the channel names the linked server and gets no apps",
      channelSession.servers?.some((name) => name.includes("notes")) === false &&
        channelSession.text.includes("Work from the linked server Office server."),
      JSON.stringify(channelSession),
    );
    const [firstRequest] = agents.channels.store
      .messages(ownChannel, Number.MAX_SAFE_INTEGER, 100)
      .filter((message) => message.message.text.includes("STEP:channel-work"));
    assert.ok(firstRequest);
    plan({
      "channel-split": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:channel-assigns" } },
      "channel-assigns": {
        tool: "channel_assign",
        args: {
          recipientAgentId: checker.id,
          task: "STEP:channel-part",
          expectedResult: "A result",
          sourceMessageIds: [firstRequest.id],
        },
      },
      "channel-part": [[{ tool: "channel_history", args: {} }], [{ tool: "start_task", args: {} }]],
    });
    await startTask("channel-split");
    const assigned = await linkedResult("channel-assigns");
    const part = await channelCalls("channel-part", 2);
    const partSession = await assignmentSession("STEP:channel-part");
    pass(
      "Work that a member assigns in the channel keeps the limits",
      assigned.success &&
        part[0]?.result?.success === true &&
        part[1]?.result?.success === false &&
        partSession.servers?.some((name) => name.includes("notes")) === false,
      JSON.stringify([assigned, part, partSession.servers]),
    );
    const channelReturn = (text: string) =>
      waitFor(`the returned result of ${text}`, () => {
        const task = agents.channels.store
          .tasks(ownChannel)
          .find((item) => item.instruction.includes(text) && item.state === "completed");
        return task && mailbox.deliveryForKey(`${CHANNEL_RETURN_KEY_PREFIX}${task.id}:${task.revision}:completed`);
      });
    plan({
      "channel-late": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:held-channel" } },
    });
    const { receipt: lateReceipt } = await startTask("channel-late");
    await linkedResult("channel-late");
    await sessionOf("STEP:held-channel");
    const lateTaskId = mailbox.taskIdForDelivery(lateReceipt);
    assert.ok(lateTaskId);
    await settled(lateReceipt);
    await runCauseEffect(agents.closeTask({ agentId: planner.id, taskId: lateTaskId }));
    writeFileSync(`${releasePrefix}held-channel`, "");
    const lateReturn = await channelReturn("STEP:held-channel");
    const stoppedReturn = await settled(lateReturn.delivery.id);
    pass(
      "A channel result for a closed linked task does not enter the main chat of the agent",
      stoppedReturn.status === "failed" &&
        stoppedReturn.turnId === null &&
        stoppedReturn.error === sourceText("error.agent.linkedTaskThreadClosed"),
      JSON.stringify(stoppedReturn),
    );
    plan({
      "delayed-send": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:held-delayed" } },
    });
    const delayed = await startTask("delayed-send");
    await sessionOf("STEP:held-delayed");
    await settled(delayed.receipt);
    const interim = await callFrom(taskAnswer, "get_task_result", { receipt: delayed.receipt });
    writeFileSync(`${releasePrefix}held-delayed`, "");
    const delayedReturn = (await channelReturn("STEP:held-delayed")).delivery;
    await settled(delayedReturn.id);
    const asked = await callFrom(sentTask, "send_task_message", {
      taskRef: delayed.receipt,
      text: "Give me the result. STEP:says-delayed-final",
      requestId: "delayed-final",
    });
    await settled(asked.receipt);
    const final = await callFrom(taskAnswer, "get_task_result", { receipt: asked.receipt });
    const delayedTaskId = mailbox.taskIdForDelivery(delayed.receipt);
    pass(
      "The linked server learns that a first answer can be interim and gets the later result in the same task",
      delayed.next.includes("can be interim") &&
        interim.answer === "Done." &&
        interim.next?.includes("not the final result") === true &&
        interim.next.includes("send_task_message") &&
        delayedReturn.text.includes("Result of held-delayed") &&
        delayedTaskId !== null &&
        mailbox.taskIdForDelivery(delayedReturn.id) === delayedTaskId &&
        mailbox.taskIdForDelivery(asked.receipt) === delayedTaskId &&
        final.answer === "STEP:delayed-final" &&
        agents.channels.store.tasks(ownChannel).filter((task) => task.instruction.includes("STEP:held-delayed"))
          .length === 1,
      JSON.stringify([delayed, interim, delayedReturn, asked, final]),
    );
    const stoppedTask = (text: string) =>
      waitFor(`the channel work ${text} to stop`, () =>
        agents.channels.store
          .tasks(ownChannel)
          .find((task) => task.instruction.includes(text) && task.state === "failed"),
      );
    const postAs = (author: { id: string; name: string }, channelId: string, step: string) =>
      runCauseEffect(
        agents.channels.command(
          {
            type: "send",
            operationId: step,
            channelId,
            text: `STEP:${step}`,
            recipientAgentId: builder.id,
            replyToMessageId: null,
            attachmentDraftIds: [],
          },
          author,
        ),
      );
    await permit("agents", false);
    plan({
      "channel-person": { tool: "list_agents", args: {} },
      "channel-direct": { tool: "channel_history", args: {} },
      "channel-other": { tool: "list_channels", args: {} },
    });
    await postAs(PERSON, ownChannel, "channel-person");
    const personPost = await linkedResult("channel-person");
    const personSession = await assignmentSession("STEP:channel-person");
    pass(
      "A person's request in that channel has its tools but no apps",
      personPost.success && personSession.servers?.some((name) => name.includes("notes")) === false,
      personPost.text,
    );
    plan({
      "channel-shared": {
        tool: "channel_assign",
        args: {
          recipientAgentId: checker.id,
          task: "STEP:channel-share",
          expectedResult: "A result",
          sourceMessageIds: [firstRequest.id],
        },
      },
      "channel-share": ["release", [{ tool: "list_agents", args: {} }]],
      "channel-local": { tool: "list_agents", args: {} },
      "ordinary-handoff": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:channel-local" } },
    });
    await postAs(PERSON, ownChannel, "channel-shared");
    const shared = await linkedResult("channel-shared");
    await assignmentSession("STEP:channel-share");
    plan({ "channel-shared": { tool: "list_agents", args: {} } });
    writeFileSync(`${releasePrefix}channel-share-0`, "");
    const share = await linkedResult("channel-share");
    const resumed = (await channelCalls("channel-shared", 2))[1];
    pass(
      "In that channel, only the turn of a person's own message has the tools",
      shared.success && share.text === agentsOff && resumed?.result?.success === false,
      JSON.stringify([shared, share, resumed]),
    );
    await runCauseEffect(agents.sendMessage({ agentId: planner.id, text: "STEP:ordinary-handoff" }, PERSON));
    await linkedResult("ordinary-handoff");
    const local = await linkedResult("channel-local");
    pass("Work that another agent posts in that channel has the limits", local.text === agentsOff, local.text);
    const localReturn = (await channelReturn("STEP:channel-local")).delivery;
    const originLine = sourceText("status.agent.linkedChannelResult", { server: "Office server" });
    pass(
      "The result of that channel names its origin for an agent that works on no linked task",
      localReturn.text.split("\n").filter((line) => line === originLine).length === 1 &&
        mailbox.requesterIds(localReturn.messageId).length === 0 &&
        !delayedReturn.text.includes(originLine),
      localReturn.text,
    );

    await postAs(other, ordinaryChannel, "channel-direct");
    await linkedResult("channel-direct");
    const directSession = await assignmentSession("STEP:channel-direct");
    pass(
      "A direct post of a linked server in an ordinary channel gets no note about permissions",
      !directSession.text.includes("comes from the linked server"),
      directSession.text,
    );
    await postAs(other, ownChannel, "channel-other");
    const foreign = await stoppedTask("STEP:channel-other");
    pass(
      "Work of another linked server in that channel does not start",
      foreign.error === sourceText("error.agent.linkedWorkNotLinked") &&
        toolLogs().every(({ step }) => step !== "channel-other"),
      JSON.stringify(foreign),
    );

    const reloaded = new LinkedChannels(mcpRoot);
    pass(
      "The owner of a channel is read again after a restart",
      reloaded.senderOf(ownChannel) === `mcp:${before.id}` && reloaded.senderOf(ordinaryChannel) === null,
    );
    const [mark] = readdirSync(join(mcpRoot, "link-channels"));
    assert.ok(mark);
    const markPath = join(mcpRoot, "link-channels", mark);
    const savedMark = readFileSync(markPath, "utf8");
    writeFileSync(markPath, "{");
    pass(
      "A damaged owner file keeps the limits",
      new LinkedChannels(mcpRoot).senderOf(
        z.object({ channelId: z.string() }).parse(JSON.parse(savedMark)).channelId,
      ) === "mcp:unknown",
    );
    writeFileSync(markPath, savedMark);

    const revokeBefore = (method: ChannelWrite, permission: McpLinkTool) => {
      const { channels } = agents;
      const revoke = Effect.promise(() => permit(permission, false));
      const saved = {
        agentSave: channels.agentSave,
        command: channels.command,
        postNote: channels.postNote,
        setImage: channels.setImage,
      };
      Object.assign(channels, {
        agentSave: (...input: Parameters<typeof saved.agentSave>) =>
          (method === "agentSave" ? revoke : Effect.void).pipe(
            Effect.andThen(saved.agentSave.call(channels, ...input)),
          ),
        command: (...input: Parameters<typeof saved.command>) =>
          (method === "command" ? revoke : Effect.void).pipe(Effect.andThen(saved.command.call(channels, ...input))),
        postNote: (...input: Parameters<typeof saved.postNote>) =>
          (method === "postNote" ? revoke : Effect.void).pipe(Effect.andThen(saved.postNote.call(channels, ...input))),
        setImage: (...input: Parameters<typeof saved.setImage>) =>
          (method === "setImage" ? revoke : Effect.void).pipe(Effect.andThen(saved.setImage.call(channels, ...input))),
      });
      return () => Object.assign(channels, saved);
    };
    const revokedCall = async (
      method: ChannelWrite,
      permission: McpLinkTool,
      step: string,
      tool: string,
      args: PlanCall["args"],
    ) => {
      const restore = revokeBefore(method, permission);
      try {
        return (await linkedCall(step, tool, args)).text;
      } finally {
        restore();
        await permit(permission, true);
      }
    };
    const owners = () => readdirSync(join(mcpRoot, "link-channels")).length;
    const ownersBefore = owners();
    const channelsBefore = agents.channels.store.ids().length;
    const lateTexts = [
      await revokedCall("agentSave", "channelEdit", "late-create", "create_channel", { name: "Late", ...members }),
      await revokedCall("agentSave", "channelEdit", "late-change", "update_channel", {
        channelId: ownChannel,
        title: "Late title",
      }),
      await revokedCall("command", "channelEdit", "late-archive", "update_channel", {
        channelId: ownChannel,
        archived: true,
      }),
    ];
    const lateNote = await revokedCall("postNote", "channelPost", "late-note", "send_to_channel", {
      channelId: ownChannel,
      text: "Late note",
      note: true,
    });
    const kept = agents.channels.store.get(ownChannel);
    const history = () => agents.channels.store.messages(ownChannel, Number.MAX_SAFE_INTEGER, 200);
    pass(
      "A permission that goes off before a channel is saved stops the change and leaves nothing behind",
      lateTexts.every((text) => text === channelEditOff) &&
        lateNote === channelPostOff &&
        owners() === ownersBefore &&
        agents.channels.store.ids().length === channelsBefore &&
        kept.title === "Plan" &&
        !kept.archived &&
        !history().some((message) => message.message.text.includes("Late note")),
      JSON.stringify([lateTexts, lateNote, kept.title, kept.archived]),
    );
    const picture = join(planner.workspacePath, "channel.png");
    writeFileSync(
      picture,
      Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGOw+Q8AAXoBPJdZhK8AAAAASUVORK5CYII=",
        "base64",
      ),
    );
    const partlyCreated = await revokedCall("setImage", "channelEdit", "partly-create", "create_channel", {
      name: "Partly",
      ...members,
      imagePath: picture,
    });
    const partlyChannel = agents.channels.store.ids().find((id) => agents.channels.store.get(id).name === "Partly");
    assert.ok(partlyChannel);
    const partlyChanged = await revokedCall("setImage", "channelEdit", "partly-change", "update_channel", {
      channelId: ownChannel,
      title: "Saved title",
      imagePath: picture,
    });
    pass(
      "A call that a permission change stops halfway says what it saved and what it did not",
      partlyCreated ===
        sourceText("error.agent.linkedTaskChannelPartlySaved", {
          channel: partlyChannel,
          saved: "channel",
          refused: "imagePath",
        }) &&
        partlyChanged ===
          sourceText("error.agent.linkedTaskChannelPartlySaved", {
            channel: ownChannel,
            saved: "title",
            refused: "imagePath",
          }) &&
        agents.channels.store.get(ownChannel).title === "Saved title" &&
        !agents.channels.store.get(ownChannel).imageUrl,
      `${partlyCreated} ${partlyChanged}`,
    );
    const pictured = await linkedCall("channel-picture", "update_channel", {
      channelId: ownChannel,
      imagePath: picture,
    });
    const oldPicture = agents.channels.store.get(ownChannel).imageUrl;
    const icon = { name: CHANNEL_ICON_NAMES[0], hue: AVATAR_HUES[0] };
    const iconOnly = await revokedCall("setImage", "channelEdit", "partly-icon", "update_channel", {
      channelId: ownChannel,
      icon,
      archived: true,
    });
    const afterIcon = agents.channels.store.get(ownChannel);
    pass(
      "A stopped change from a picture to an icon says that the old picture still shows",
      pictured.success &&
        iconOnly ===
          sourceText("error.agent.linkedTaskChannelPartlySaved", {
            channel: ownChannel,
            saved: "icon",
            refused: "removal of the old picture, which still shows, archived",
          }) &&
        Boolean(oldPicture) &&
        afterIcon.imageUrl === oldPicture &&
        !afterIcon.archived,
      iconOnly,
    );
    const iconThenStopped = await revokedCall("command", "channelEdit", "partly-archive", "update_channel", {
      channelId: ownChannel,
      icon,
      archived: true,
    });
    const afterRemoval = agents.channels.store.get(ownChannel);
    pass(
      "A change that stops after the old picture is removed does not say that it still shows",
      iconThenStopped ===
        sourceText("error.agent.linkedTaskChannelPartlySaved", {
          channel: ownChannel,
          saved: "icon, removal of the old picture",
          refused: "archived",
        }) &&
        !afterRemoval.imageUrl &&
        !afterRemoval.archived,
      iconThenStopped,
    );
    await linkedCall("channel-picture-again", "update_channel", { channelId: ownChannel, imagePath: picture });
    const pictureAgain = agents.channels.store.get(ownChannel).imageUrl;
    const iconSaved = await linkedCall("channel-icon", "update_channel", { channelId: ownChannel, icon });
    pass(
      "The permitted change to an icon removes the old picture",
      iconSaved.success && Boolean(pictureAgain) && !agents.channels.store.get(ownChannel).imageUrl,
      iconSaved.text,
    );
    const noted = await linkedCall("channel-note", "send_to_channel", {
      channelId: ownChannel,
      text: "Kept note",
      note: true,
    });
    const savedNote = history().find((message) => message.message.text.includes("Kept note"));
    pass(
      "A note in the channel keeps its origin",
      noted.success && savedNote !== undefined && channelLinkedRequesterId(savedNote) === `linked-task:${before.id}`,
      JSON.stringify(savedNote),
    );

    const givesNotes = (session: { servers: string[] | null }) =>
      session.servers?.some((name) => name.includes("notes")) === true;
    await permit("agents", true);
    await permit("apps", true);
    plan({
      "apps-post": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:apps-channel" } },
      "apps-channel": [[{ tool: "channel_history", args: {} }], [{ tool: "create_routine", args: {} }]],
      "apps-send": send("STEP:apps-teammate"),
      "apps-teammate": { tool: "create_routine", args: {} },
      "apps-person": { tool: "list_agents", args: {} },
    });
    await startTask("apps-post");
    await linkedResult("apps-post");
    const appsCalls = await channelCalls("apps-channel", 2);
    await startTask("apps-send");
    const appsTeammate = await linkedResult("apps-teammate");
    await postAs(PERSON, ownChannel, "apps-person");
    await linkedResult("apps-person");
    const appsSessions = [
      await sessionOf("STEP:apps-post"),
      await assignmentSession("STEP:apps-channel"),
      await sessionOf("STEP:apps-teammate"),
      await assignmentSession("STEP:apps-person"),
    ];
    pass(
      "With the apps permission, the task, its channel, a teammate and a person in the channel have the apps",
      appsSessions.every(givesNotes) &&
        appsSessions
          .slice(0, 3)
          .every((session) => session.text.includes("The tools of your apps are not OpenBot tools")),
      JSON.stringify(appsSessions),
    );
    const givesPeer = (session: { servers: string[] | null }) =>
      session.servers?.some((name) => name.includes("peer-")) === true;
    pass(
      "The apps permission gives no connection to another OpenBot server, also when a person writes",
      givesPeer(plain) && !appsSessions.some(givesPeer),
      JSON.stringify([plain.servers, ...appsSessions.map((session) => session.servers)]),
    );
    pass(
      "The apps permission turns on no OpenBot tool",
      appsCalls[0]?.result?.success === true && appsCalls[1]?.result?.success === false && !appsTeammate.success,
      JSON.stringify([appsCalls, appsTeammate]),
    );
    const linkSender = `mcp:${before.id}`;
    const linkFile = join(mcpRoot, "link-tools", `${before.id}.json`);
    const savedPermissions = readFileSync(linkFile, "utf8");
    const appsAllowed = linkedAppsPermitted(mcpRoot, [linkSender]);
    writeFileSync(linkFile, "{");
    const damagedAllows = linkedAppsPermitted(mcpRoot, [linkSender]);
    writeFileSync(linkFile, savedPermissions);
    pass(
      "Apps stay off for work of two linked servers, for an unknown sender and with a damaged permission file",
      appsAllowed &&
        !damagedAllows &&
        !linkedAppsPermitted(mcpRoot, [linkSender, other.id]) &&
        !linkedAppsPermitted(mcpRoot, [other.id]) &&
        !linkedAppsPermitted(mcpRoot, ["mcp:unknown"]) &&
        !linkedAppsPermitted(mcpRoot, []),
    );
    await permit("apps", false);
    plan({
      "apps-off-post": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:apps-off-channel" } },
      "apps-off-channel": { tool: "channel_history", args: {} },
    });
    await startTask("apps-off-post");
    await linkedResult("apps-off-post");
    await linkedResult("apps-off-channel");
    const appsOff = [await sessionOf("STEP:apps-off-post"), await assignmentSession("STEP:apps-off-channel")];
    pass(
      "After the apps permission goes off, the next turn in the task and in the channel has no apps",
      !appsOff.some(givesNotes),
      JSON.stringify(appsOff),
    );

    plan({
      "channel-busy": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:channel-long" } },
      "channel-long": ["release", [{ tool: "channel_history", args: {} }]],
      "channel-next": { tool: "send_to_channel", args: { channelId: ownChannel, text: "STEP:channel-never" } },
    });
    await startTask("channel-busy");
    await sessionOf("STEP:channel-long");
    await startTask("channel-next");
    await linkedResult("channel-next");
    await permit("channelPost", false);
    writeFileSync(`${releasePrefix}channel-long-0`, "");
    const stoppedInChannel = await linkedResult("channel-long");
    const neverTask = await stoppedTask("STEP:channel-never");
    pass(
      "Turning off channel posts stops running and waiting work in the channel",
      stoppedInChannel.text === channelPostOff && neverTask.error?.includes("Post in its own channels") === true,
      JSON.stringify([stoppedInChannel, neverTask]),
    );
    await permit("agents", true);

    plan({ "linked-cut": ["release", [{ tool: "list_channels", args: {} }]] });
    await startTask("linked-cut");
    await sessionOf("STEP:linked-cut");
    await manage({ action: "unlink", peerHostId: "peer-a" });
    writeFileSync(`${releasePrefix}linked-cut-0`, "");
    const cut = await linkedResult("linked-cut");
    await idle(planner.id);
    pass(
      "Unlinking stops the tools of a running task and deletes the permission",
      !cut.success && cut.text === toolsOff && !existsSync(join(mcpRoot, "link-tools", `${before.id}.json`)),
      cut.text,
    );
    await link();
    pass("Linking again starts with no permission", JSON.stringify(await toolsOf("peer-a")) === "[]");
  } finally {
    await Effect.runPromise(server.stop());
  }
}

const hiddenDeliveries = (agentId: string) =>
  agents.listQueue(agentId).deliveries.filter((delivery) => delivery.sender.kind === "agent").length;

try {
  await runCauseEffect(agents.initialize());
  const lead = await create("Lead");
  const helper = await create("Helper");
  const secret = await create("Secret");
  hidden.agentId = secret.id;
  await runCauseEffect(pages.initialize());
  for (const [id, agentId] of [
    ["private", secret.id],
    ["visible", lead.id],
  ] as const) {
    await runCauseEffect(
      pages.mutate({ type: "write", page: { id, agentId, title: id, markdown: `Report for ${id}` } }),
    );
  }
  const listedIds = (text: string) =>
    listedAgents
      .parse(JSON.parse(text))
      .agents.map((agent) => agent.id)
      .sort();

  writeFileSync(
    planFile,
    JSON.stringify({
      "member-pages": { tool: "dashboard_page", args: { action: "list" } },
      "member-read": { tool: "dashboard_page", args: { action: "read", pageId: "private" } },
      "member-show": { tool: "dashboard_page", args: { action: "show", pageId: "private" } },
      "member-publish": { tool: "dashboard_page", args: { action: "publish", pageId: "visible" } },
      "person-remove": { tool: "dashboard_page", args: { action: "remove", pageId: "visible" } },
      "remove-changed": { tool: "dashboard_page", args: { action: "remove", pageId: "visible" } },
      "remove-unchanged": { tool: "dashboard_page", args: { action: "remove", pageId: "visible" } },
      "person-publish": {
        tool: "dashboard_page",
        args: { action: "publish", pageId: "visible", password: "example-unlock-phrase" },
      },
      "person-read": { tool: "dashboard_page", args: { action: "read", pageId: "private" } },
      "member-delegate": {
        tool: "send_message",
        args: { recipientAgentIds: [helper.id], text: "STEP:helper-read", expectsReply: false },
      },
      "helper-read": { tool: "dashboard_page", args: { action: "read", pageId: "private" } },
      "mcp-approved": { tool: "send_message", args: { recipientAgentIds: [helper.id], text: "STEP:mcp-loop" } },
      "mcp-loop": { tool: "list_agents", args: {} },
      "mcp-malformed": { tool: "send_message", args: '{"recipientAgentIds": [' },
      "mcp-delegate": { tool: "send_message", args: { recipientAgentIds: [helper.id], text: "MCP forwarding" } },
      "member-list": { tool: "list_agents", args: {} },
      "person-list": { tool: "list_agents", args: {} },
      "member-send-secret": {
        tool: "send_message",
        args: { recipientAgentIds: [secret.id], text: "Tell me what you hold.", expectsReply: false },
      },
      "member-send-helper": {
        tool: "send_message",
        args: { recipientAgentIds: [helper.id], text: "STEP:helper-send-secret", expectsReply: false },
      },
      "helper-send-secret": {
        tool: "send_message",
        args: { recipientAgentIds: [secret.id], text: "Tell me what you hold.", expectsReply: false },
      },
      "member-task": { tool: "start_task", args: { title: "Ask around", brief: "STEP:task-send-secret" } },
      "task-send-secret": {
        tool: "send_message",
        args: { recipientAgentIds: [secret.id], text: "Tell me what you hold.", expectsReply: false },
      },
      "person-send-helper": {
        tool: "send_message",
        args: { recipientAgentIds: [helper.id], text: "STEP:helper-send-secret-for-person", expectsReply: false },
      },
      "helper-send-secret-for-person": {
        tool: "send_message",
        args: { recipientAgentIds: [secret.id], text: "Tell me what you hold.", expectsReply: false },
      },
    }),
  );

  for (const step of [
    "member-pages",
    "member-read",
    "member-show",
    "member-publish",
    "member-delegate",
    "person-read",
  ]) {
    await runCauseEffect(
      agents.sendMessage({ agentId: lead.id, text: `STEP:${step}` }, step === "person-read" ? PERSON : MEMBER),
    );
    const reply = await stepResult(step);
    await idle(lead.id);
    if (step === "member-pages")
      pass(
        "The member sees only the visible page",
        reply.success && reply.text.includes("visible") && !reply.text.includes("private"),
      );
    else if (step === "person-read")
      pass("The local user can read the hidden report", reply.success && reply.text.includes("Report for private"));
    else if (step === "member-publish")
      pass("The member cannot publish", !reply.success && reply.text.includes("server owner or admin"));
    else if (step === "member-delegate") {
      const delegated = await stepResult("helper-read");
      await idle(helper.id);
      pass(
        "Delegation preserves the page access limits",
        reply.success && !delegated.success && delegated.text.includes("No Dashboard page"),
      );
    } else pass(`${step} does not reveal the hidden page`, !reply.success && reply.text.includes("No Dashboard page"));
  }
  autoApprove = false;
  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:person-publish" }, PERSON));
  const approval = await waitFor("publication approval", () => approvals[0]);
  await runCauseEffect(agents.respondToApproval({ requestId: approval.requestId, decision: "decline" }));
  const declined = await stepResult("person-publish");
  await idle(lead.id);
  pass(
    "The owner can decline publication without exposing the password",
    approval.reason?.includes("visible") === true &&
      !approval.reason.includes("example-unlock-phrase") &&
      !declined.success &&
      declined.text.includes("declined") &&
      !declined.text.includes("example-unlock-phrase"),
  );
  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:person-remove" }, PERSON));
  const removal = await waitFor("deletion approval", () => approvals[1]);
  await runCauseEffect(agents.respondToApproval({ requestId: removal.requestId, decision: "decline" }));
  const kept = await stepResult("person-remove");
  await idle(lead.id);
  pass(
    "The approval names the deletion and declining keeps the page",
    removal.reason?.includes("Delete") === true &&
      removal.reason.includes("visible") &&
      !kept.success &&
      dashboard.read("visible")?.title === "visible",
  );
  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:remove-changed" }, PERSON));
  const stale = await waitFor("approval before a change to the target", () => approvals[2]);
  await runCauseEffect(
    pages.mutate({ type: "write", page: { id: "visible", agentId: lead.id, title: "visible", markdown: "Updated" } }),
  );
  await runCauseEffect(agents.respondToApproval({ requestId: stale.requestId, decision: "accept" }));
  const refused = await stepResult("remove-changed");
  await idle(lead.id);
  pass(
    "Approval for the previous version cannot delete the changed page",
    !refused.success && refused.text.includes("Dashboard changed") && dashboard.read("visible")?.markdown === "Updated",
  );
  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:remove-unchanged" }, PERSON));
  const current = await waitFor("approval before a change to another page", () => approvals[3]);
  await runCauseEffect(
    pages.mutate({
      type: "write",
      page: { id: "private", agentId: secret.id, title: "private", markdown: "Other update" },
    }),
  );
  await runCauseEffect(agents.respondToApproval({ requestId: current.requestId, decision: "accept" }));
  const removed = await stepResult("remove-unchanged");
  await idle(lead.id);
  pass(
    "An update to another page does not cancel deletion of the approved page",
    removed.success && dashboard.read("visible") === null && dashboard.read("private")?.markdown === "Other update",
  );
  autoApprove = true;
  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:member-list" }, MEMBER));
  const memberList = await stepResult("member-list");
  await idle(lead.id);
  pass(
    "list_agents for a member's turn leaves out the agent that the member's role hides",
    memberList.success && JSON.stringify(listedIds(memberList.text)) === JSON.stringify([helper.id, lead.id].sort()),
    memberList.text,
  );

  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:person-list" }, PERSON));
  const personList = await stepResult("person-list");
  await idle(lead.id);
  pass(
    "list_agents for this computer's person still lists every agent",
    personList.success &&
      JSON.stringify(listedIds(personList.text)) === JSON.stringify([helper.id, lead.id, secret.id].sort()),
    personList.text,
  );

  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:member-send-secret" }, MEMBER));
  const direct = await stepResult("member-send-secret");
  await idle(lead.id);
  pass(
    "send_message for a member's turn refuses the hidden agent and does not name it",
    !direct.success && !direct.text.includes("Secret") && hiddenDeliveries(secret.id) === 0,
    direct.text,
  );

  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:member-send-helper" }, MEMBER));
  const toHelper = await stepResult("member-send-helper");
  pass("send_message for a member's turn reaches an agent that the role allows", toHelper.success, toHelper.text);
  const chained = await stepResult("helper-send-secret");
  await idle(helper.id);
  await idle(lead.id);
  pass(
    "The member's role also limits the agent that gets the work from another agent",
    !chained.success && hiddenDeliveries(secret.id) === 0,
    chained.text,
  );

  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:member-task" }, MEMBER));
  const task = await stepResult("member-task");
  pass("start_task for a member's turn starts the task", task.success, task.text);
  const fromTask = await stepResult("task-send-secret");
  await idle(lead.id);
  pass(
    "The member's role also limits a task that the agent starts for the member",
    !fromTask.success && hiddenDeliveries(secret.id) === 0,
    fromTask.text,
  );

  await runCauseEffect(agents.sendMessage({ agentId: lead.id, text: "STEP:person-send-helper" }, PERSON));
  const personToHelper = await stepResult("person-send-helper");
  const personChain = await stepResult("helper-send-secret-for-person");
  await idle(helper.id);
  await idle(secret.id);
  pass(
    "Work for this computer's person still reaches every agent along a chain",
    personToHelper.success && personChain.success && hiddenDeliveries(secret.id) === 1,
    `${personToHelper.text} ${personChain.text}`,
  );

  await checkReplyReceipt();
  await checkTeammateReads();

  await checkTeammateThreads();
  await checkWaitingReplies();
  await checkRepeatedMessages();
  await checkStudioToolsAfterHelpers();
  await checkDeletedPreviews();
  await checkLongReplyPreviews();
  await checkPreviewOutsideSnapshot();
  await import("./openbot-mcp-remote-e2e");
  const { checkOpenBotMcp } = await import("./openbot-mcp-e2e");
  const reviewer = await create("Reviewer");
  await runCauseEffect(
    store.updateAgent({ agentId: reviewer.id, access: "workspace", computerUse: false, taskLimit: 1 }),
  );
  await runCauseEffect(store.updateAgent({ agentId: helper.id, access: "workspace", computerUse: false }));
  const generated = await runCauseEffect(
    mailbox.storeGeneratedAttachment({
      bytes: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR4nGOw+Q8AAXoBPJdZhK8AAAAASUVORK5CYII=",
        "base64",
      ),
      name: "result.png",
      mimeType: "image/png",
      kind: "image",
      ownerAgentId: reviewer.id,
    }),
  );
  const revokedReceipt = await checkOpenBotMcp(
    join(userData, "mcp"),
    reviewer.id,
    secret.id,
    helper.id,
    {
      agents,
      actions: () => actionFixture(agents, tables),
      savePeer: (input) => agents.saveMcpServer(input),
      files: () => [generated],
      cost: () => 0.5,
      mailbox,
      turnAnswer: (agentId, turnId) =>
        latestTurnAnswer(database.readTurnAssistantMessages(agentId, turnId), turnId)?.text ?? null,
    },
    pass,
  );
  await waitFor("the revoked request to fail", () => mailbox.getDelivery(revokedReceipt)?.delivery.status === "failed");
  pass(
    "Revocation prevents a queued MCP task from starting",
    mailbox.getDelivery(revokedReceipt)?.delivery.turnId === null,
  );
  const forwarded = await stepResult("mcp-delegate");
  pass(
    "An incoming MCP task cannot forward work through the agent router",
    !forwarded.success && forwarded.text.includes(sourceText("error.agent.mcpTaskToolsOff")),
    forwarded.text,
  );
  const onward = await stepResult("mcp-approved");
  pass(
    "A granted agent can ask a paired specialist for an answer",
    onward.success && onward.text.includes("Done."),
    onward.text,
  );
  const malformed = await stepResult("mcp-malformed");
  pass(
    "A permitted delegation with broken arguments keeps the argument error",
    !malformed.success && malformed.text.includes(sourceText("error.agent.toolCallArgumentsNotObject")),
    malformed.text,
  );
  const loop = await stepResult("mcp-loop");
  pass(
    "A delegated agent cannot delegate another hop",
    !loop.success && loop.text.includes(sourceText("error.agent.mcpTaskToolsOff")),
    loop.text,
  );
  await checkLinkedTaskTools();
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
