import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { ConversationRuntime } from "../src/backend/agent/conversation-runtime";
import { AgentStore } from "../src/backend/agent-store";
import { ConversationReadStore } from "../src/backend/conversation-read-store";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MailboxStore } from "../src/backend/mailbox-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { startTestMailboxSync } from "./routine-scheduler-fixture";

const OUT = resolve(import.meta.dirname, "../.openbot-build/clock-correction-order-e2e");
const HOUR_MS = 3_600_000;
const READER = "reader";
const NativeDate = Date;
let clockOffsetMs = 0;

class MovableDate extends NativeDate {
  constructor(value: number | string | Date = MovableDate.now()) {
    super(value);
  }

  static override now(): number {
    return NativeDate.now() + clockOffsetMs;
  }
}
Object.defineProperty(globalThis, "Date", { configurable: true, writable: true, value: MovableDate });

async function clockTick(): Promise<void> {
  const now = Date.now();
  while (Date.now() <= now) await new Promise((done) => setImmediate(done));
}

async function openHost(root: string) {
  const database = new OpenBotDatabase(join(root, "state"));
  const store = new AgentStore(join(root, "state"), join(root, "home"), database);
  const mailbox = new MailboxStore(join(root, "state"), store.sharedRoot, database);
  const conversation = new ConversationRuntime(
    store,
    () => {},
    () => store.list(),
  );
  const { sync, stop } = startTestMailboxSync({ store, mailbox, conversation });
  await runCauseEffect(store.initialize());
  await runCauseEffect(mailbox.initialize());
  return {
    database,
    store,
    mailbox,
    conversation,
    sync,
    close: async () => {
      await stop();
      database.close();
    },
  };
}

class Chat {
  private constructor(
    readonly root: string,
    readonly agentId: string,
    readonly threadId: string,
    private host: Awaited<ReturnType<typeof openHost>>,
  ) {}

  static async open(): Promise<Chat> {
    const root = await mkdtemp(join(tmpdir(), "openbot-clock-correction-"));
    const host = await openHost(root);
    const agent = await runCauseEffect(
      host.store.createAgent({ name: "Clock", description: "Keeps order", avatarSeed: "clock", avatarHue: null }),
    );
    return new Chat(root, agent.id, host.store.ensureThreadIdNow(agent.id), host);
  }

  async close(): Promise<void> {
    await this.host.close();
    await rm(this.root, { recursive: true, force: true });
  }

  async restart(): Promise<void> {
    await this.host.close();
    this.host = await openHost(this.root);
  }

  async send(text: string): Promise<string> {
    const { mailbox, sync, conversation } = this.host;
    const receipt = await runCauseEffect(
      mailbox.enqueue({ sender: { kind: "user" }, recipientAgentIds: [this.agentId], text }),
    );
    const id = receipt.deliveries[0]?.id;
    assert.ok(id);
    conversation.ensureSnapshot(this.agentId, this.threadId);
    sync.emitQueue(this.agentId);
    await clockTick();
    return id;
  }

  async start(id: string, turnId: string): Promise<void> {
    await runCauseEffect(this.host.mailbox.markStarting(id));
    await runCauseEffect(this.host.mailbox.markRunning(id, turnId));
    this.host.sync.emitQueue(this.agentId);
  }

  async steer(id: string, turnId: string): Promise<void> {
    await runCauseEffect(this.host.mailbox.markSteering(id, turnId));
    this.host.sync.emitQueue(this.agentId);
    await clockTick();
  }

  async returnToQueue(id: string, turnId: string): Promise<void> {
    await runCauseEffect(this.host.mailbox.restoreUnsteered(id, turnId));
    this.host.sync.emitQueue(this.agentId);
  }

  async pauseForUsageLimit(id: string, turnId: string): Promise<void> {
    await runCauseEffect(this.host.mailbox.requeueRefused(id, { turnId, previousTurnIds: [turnId], workSteps: "" }));
    this.host.sync.emitQueue(this.agentId);
  }

  async refuseTurn(ids: readonly string[], startsTogether = true): Promise<void> {
    for (const id of ids) await runCauseEffect(this.host.mailbox.requeueRefused(id, undefined, false, startsTogether));
    this.host.sync.emitQueue(this.agentId);
    await clockTick();
  }

  async startRefusedAgain(opening: string, joined: string, turnId: string): Promise<void> {
    const { mailbox, sync } = this.host;
    await runCauseEffect(mailbox.markStarting(opening));
    const joinsRetriedTurnAt = mailbox.getDelivery(opening)?.shownAt;
    assert.ok(joinsRetriedTurnAt, "a message that starts has a shown time");
    await runCauseEffect(mailbox.markStarting(joined, { joinsRetriedTurnAt }));
    const startedAt = new Date().toISOString();
    for (const id of [opening, joined]) await runCauseEffect(mailbox.markRunning(id, turnId, startedAt));
    sync.emitQueue(this.agentId);
    await clockTick();
  }

  async pauseForPlan(id: string, turnId: string): Promise<void> {
    await runCauseEffect(this.host.mailbox.requeueForPlan(id, turnId));
    this.host.sync.emitQueue(this.agentId);
  }

  async pauseForRestart(id: string): Promise<void> {
    assert.equal(await runCauseEffect(this.host.mailbox.requeueAfterRestart(id, false, true)), true);
    this.host.sync.emitQueue(this.agentId);
  }

  readThrough(messageId: string): string | undefined {
    const state = new ConversationReadStore(this.host.database).markReadForThread(READER, this.threadId, messageId);
    const { messages } = this.host.database.readLatestConversation(this.agentId, this.threadId);
    return messages.find((message) => message.id === state.throughMessageId)?.text;
  }

  keepOldReadMark(messageId: string): void {
    this.host.database.connection
      .prepare("INSERT OR REPLACE INTO projection_thread_reads VALUES (?, ?, ?, ?)")
      .run(this.threadId, READER, messageId, new Date().toISOString());
  }

  unread(): { count: number; first: string | undefined } {
    const state = new ConversationReadStore(this.host.database).readStateForThread(READER, this.threadId);
    const { messages } = this.host.database.readLatestConversation(this.agentId, this.threadId);
    return {
      count: state.unreadCount,
      first: messages.find((message) => message.id === state.firstUnreadMessageId)?.text,
    };
  }

  async say(turnId: string, text: string): Promise<void> {
    const snapshot = this.host.conversation.ensureSnapshot(this.agentId, this.threadId);
    snapshot.messages.push({
      id: `${turnId}:${text}`,
      turnId,
      author: "assistant",
      text,
      createdAt: new Date().toISOString(),
      status: "completed",
      reactions: [],
      reaction: null,
    });
    this.host.conversation.emitConversation(snapshot, "e2e.answer", {});
    await clockTick();
  }

  async finish(...ids: string[]): Promise<void> {
    for (const id of ids) await runCauseEffect(this.host.mailbox.markTerminal(id, "completed"));
    this.host.sync.emitQueue(this.agentId);
    await clockTick();
  }

  async turn(name: string): Promise<void> {
    const id = await this.send(`${name} prompt`);
    await this.start(id, `turn-${name}`);
    await this.say(`turn-${name}`, `${name} answer`);
    await this.finish(id);
  }

  shownTimes(): Map<string, string>[] {
    this.read();
    const stored = this.host.database.readLatestConversation(this.agentId, this.threadId).messages;
    const live = this.host.conversation.ensureSnapshot(this.agentId, this.threadId).messages;
    return [stored, live].map(
      (messages) => new Map(messages.map((message) => [message.text, message.sentAt ?? message.createdAt])),
    );
  }

  expectShownNear(names: readonly string[], time: number, when: string): void {
    for (const shown of this.shownTimes())
      for (const text of turns(...names)) {
        const at = Date.parse(shown.get(text) ?? "");
        assert.ok(Math.abs(at - time) < 60_000, `${text} shows ${shown.get(text)} ${when}`);
      }
  }

  read(): { stored: string[]; live: string[]; times: Map<string, string> } {
    const agent = this.host.store.list().find((candidate) => candidate.id === this.agentId);
    assert.ok(agent);
    this.host.sync.reconcilePersistedMailboxMessages(agent);
    const { messages } = this.host.database.readLatestConversation(this.agentId, this.threadId);
    const live = this.host.conversation.ensureSnapshot(this.agentId, this.threadId).messages;
    return {
      stored: messages.map((message) => message.text),
      live: live.map((message) => message.text),
      times: new Map(messages.map((message) => [message.text, message.createdAt])),
    };
  }

  replayEvents(): void {
    this.host.database.rebuildThreadProjection(this.threadId);
  }

  expectOrder(expected: readonly string[], when: string): void {
    const { stored, live } = this.read();
    assert.deepEqual(stored, expected, `stored order ${when}`);
    assert.deepEqual(live, expected, `live order ${when}`);
  }
}

const turns = (...names: string[]) => names.flatMap((name) => [`${name} prompt`, `${name} answer`]);

async function chatAfterCorrection(chat: Chat): Promise<void> {
  clockOffsetMs = -HOUR_MS;
  await chat.turn("before");
  clockOffsetMs = 3 * HOUR_MS;
  await chat.turn("fast clock");
  clockOffsetMs = 0;
  await chat.turn("corrected");
}

async function joinedTurnContinues(chat: Chat, pause: (id: string, turnId: string) => Promise<void>): Promise<void> {
  const task = await chat.send("task");
  await chat.start(task, "turn-task");
  await chat.say("turn-task", "working");
  await chat.turn("update");
  const joined = await chat.send("joined");
  await chat.steer(joined, "turn-task");
  await chat.start(joined, "turn-task");
  await chat.say("turn-task", "partial answer");
  const expected = ["task", "working", ...turns("update"), "joined", "partial answer"];
  chat.expectOrder(expected, "before the pause");
  for (const id of [task, joined]) await pause(id, "turn-task");
  chat.expectOrder(expected, "after the pause");
  for (const id of [task, joined]) await chat.start(id, "turn-rest");
  await chat.say("turn-rest", "rest");
  await chat.finish(task, joined);
  chat.expectOrder([...expected, "rest"], "after the rest of the work");
  await chat.restart();
  chat.expectOrder([...expected, "rest"], "after the restart");
}

const CASES: Record<string, (chat: Chat) => Promise<void>> = {
  "next message after the clock catches up": async (chat) => {
    await chatAfterCorrection(chat);
    clockOffsetMs = 4 * HOUR_MS;
    await chat.turn("later");
    chat.expectOrder(turns("before", "fast clock", "corrected", "later"), "after the next message");
  },
  "chat read after the clock catches up": async (chat) => {
    await chatAfterCorrection(chat);
    chat.expectOrder(turns("before", "fast clock", "corrected"), "before the clock catches up");
    clockOffsetMs = 4 * HOUR_MS;
    chat.expectOrder(turns("before", "fast clock", "corrected"), "after the clock catches up");
  },
  "restart after the clock catches up": async (chat) => {
    await chatAfterCorrection(chat);
    clockOffsetMs = 4 * HOUR_MS;
    await chat.restart();
    chat.expectOrder(turns("before", "fast clock", "corrected"), "after the restart");
    await chat.turn("later");
    chat.expectOrder(turns("before", "fast clock", "corrected", "later"), "after the next message");
  },
  "steered message, restart after the clock catches up": async (chat) => {
    await chatAfterCorrection(chat);
    const first = await chat.send("task");
    await chat.start(first, "turn-task");
    await chat.say("turn-task", "working");
    const steer = await chat.send("steer");
    await chat.steer(steer, "turn-task");
    await chat.start(steer, "turn-task");
    await chat.say("turn-task", "done");
    await chat.finish(first, steer);
    const expected = [...turns("before", "fast clock", "corrected"), "task", "working", "steer", "done"];
    chat.expectOrder(expected, "before the clock catches up");
    clockOffsetMs = 4 * HOUR_MS;
    await chat.restart();
    chat.expectOrder(expected, "after the restart");
  },
  "steered message returns to the queue, restart after the clock catches up": async (chat) => {
    await chatAfterCorrection(chat);
    const first = await chat.send("task");
    await chat.start(first, "turn-task");
    await chat.say("turn-task", "working");
    const steer = await chat.send("steer");
    await chat.steer(steer, "turn-task");
    await chat.returnToQueue(steer, "turn-task");
    await chat.say("turn-task", "done");
    await chat.finish(first);
    await chat.start(steer, "turn-steer");
    await chat.say("turn-steer", "steer answer");
    await chat.finish(steer);
    const expected = [
      ...turns("before", "fast clock", "corrected"),
      ...["task", "working", "done", "steer", "steer answer"],
    ];
    chat.expectOrder(expected, "before the clock catches up");
    clockOffsetMs = 4 * HOUR_MS;
    await chat.restart();
    chat.expectOrder(expected, "after the restart");
    chat.expectOrder(expected, "after the second read");
    chat.replayEvents();
    await chat.restart();
    chat.expectOrder(expected, "after a replay of the events");
  },
  "normal clock, steered message returns to the queue": async (chat) => {
    const first = await chat.send("task");
    await chat.start(first, "turn-task");
    const steer = await chat.send("steer");
    const queuedAt = chat.read().times.get("steer");
    await chat.say("turn-task", "working");
    await chat.steer(steer, "turn-task");
    const steeredAt = chat.read().times.get("steer");
    assert.ok(queuedAt && steeredAt && steeredAt > queuedAt, "a steered message moves to the time of the steer");
    await chat.returnToQueue(steer, "turn-task");
    assert.equal(chat.read().times.get("steer"), queuedAt, "a returned message gets its queued time again");
  },
  "a reply stays unread when the waiting messages that were read last start later": async (chat) => {
    const running = await chat.send("running");
    await chat.start(running, "turn-running");
    const waiting = [await chat.send("waiting 1"), await chat.send("waiting 2")];
    assert.equal(chat.readThrough(waiting[1] ?? ""), "running", "the read mark stays before the waiting messages");
    chat.keepOldReadMark(waiting[1] ?? "");
    await chat.finish(running);
    const first = await chat.send("runs first");
    await chat.start(first, "turn-first");
    await chat.say("turn-first", "new answer");
    await chat.finish(first);
    assert.deepEqual(chat.unread(), { count: 1, first: "new answer" }, "before the waiting messages start");
    for (const id of waiting) await chat.start(id, "turn-waiting");
    assert.deepEqual(chat.unread(), { count: 1, first: "new answer" }, "after the waiting messages start");
    chat.expectOrder(["running", "runs first", "new answer", "waiting 1", "waiting 2"], "after the start");
  },
  "a refused turn starts again with its joined message below the first message": async (chat) => {
    const task = await chat.send("task");
    await chat.start(task, "turn-refused");
    const joined = await chat.send("joined");
    await chat.steer(joined, "turn-refused");
    await chat.start(joined, "turn-refused");
    await chat.refuseTurn([task, joined]);
    await chat.startRefusedAgain(task, joined, "turn-again");
    await chat.say("turn-again", "answer");
    await chat.finish(task, joined);
    await chat.turn("later");
    const expected = ["task", "joined", "answer", ...turns("later")];
    chat.expectOrder(expected, "after the second start");
    await chat.restart();
    chat.expectOrder(expected, "after the restart");
  },
  "a joined message that was refused two times starts alone and its reply is last and unread": async (chat) => {
    const task = await chat.send("task");
    await chat.start(task, "turn-refused");
    const joined = await chat.send("joined");
    await chat.steer(joined, "turn-refused");
    await chat.start(joined, "turn-refused");
    await chat.refuseTurn([task, joined]);
    await chat.startRefusedAgain(task, joined, "turn-again");
    await chat.refuseTurn([task, joined], false);
    await chat.start(task, "turn-task");
    await chat.say("turn-task", "task answer");
    await chat.finish(task);
    await chat.turn("update");
    chat.readThrough("turn-update:update answer");
    await chat.start(joined, "turn-joined");
    await chat.say("turn-joined", "joined answer");
    await chat.finish(joined);
    const expected = ["task", "task answer", ...turns("update"), "joined", "joined answer"];
    chat.expectOrder(expected, "after the message ran alone");
    assert.deepEqual(chat.unread(), { count: 1, first: "joined answer" }, "the reply is unread");
    await chat.restart();
    chat.expectOrder(expected, "after the restart");
  },
  "a turn that pauses for a usage limit keeps its place after the clock catches up": async (chat) => {
    await chatAfterCorrection(chat);
    const task = await chat.send("task");
    await chat.start(task, "turn-task");
    await chat.say("turn-task", "working");
    clockOffsetMs = 4 * HOUR_MS;
    await chat.pauseForUsageLimit(task, "turn-task");
    chat.expectOrder([...turns("before", "fast clock", "corrected"), "task", "working"], "after the pause");
  },
  "a joined message keeps its place when its turn continues after a usage limit": (chat) =>
    joinedTurnContinues(chat, (id, turnId) => chat.pauseForUsageLimit(id, turnId)),
  "a joined message keeps its place when its turn continues its plan": (chat) =>
    joinedTurnContinues(chat, (id, turnId) => chat.pauseForPlan(id, turnId)),
  "a joined message keeps its place when its turn continues after an app restart": (chat) =>
    joinedTurnContinues(chat, (id) => chat.pauseForRestart(id)),
  "new messages show the correct time after a clock that was years ahead": async (chat) => {
    await chat.turn("before");
    const wrong = NativeDate.UTC(2043, 0, 1, 16, 29);
    clockOffsetMs = wrong - NativeDate.now();
    await chat.turn("wrong clock");
    clockOffsetMs = 0;
    const corrected = Date.now();
    await chat.turn("corrected");
    clockOffsetMs = 7 * HOUR_MS;
    const later = Date.now();
    await chat.turn("later");
    const check = (when: string) => {
      chat.expectOrder(turns("before", "wrong clock", "corrected", "later"), when);
      chat.expectShownNear(["wrong clock"], wrong, when);
      chat.expectShownNear(["before", "corrected"], corrected, when);
      chat.expectShownNear(["later"], later, when);
    };
    check("before the restart");
    await chat.restart();
    check("after the restart");
    chat.replayEvents();
    await chat.restart();
    check("after a replay of the events");
  },
  "a message that waited after the correction shows the time when it started": async (chat) => {
    clockOffsetMs = NativeDate.UTC(2043, 0, 1) - NativeDate.now();
    await chat.turn("wrong clock");
    clockOffsetMs = 0;
    const running = await chat.send("running prompt");
    await chat.start(running, "turn-running");
    const waiting = await chat.send("waiting prompt");
    await chat.say("turn-running", "running answer");
    await chat.finish(running);
    clockOffsetMs = 2 * HOUR_MS;
    const started = Date.now();
    await chat.start(waiting, "turn-waiting");
    await chat.say("turn-waiting", "waiting answer");
    await chat.finish(waiting);
    chat.expectShownNear(["waiting"], started, "after the start");
    await chat.restart();
    chat.expectShownNear(["waiting"], started, "after the restart");
  },
  "new messages show the correct time when the first start had a clock that was years ahead": async () => {
    clockOffsetMs = NativeDate.UTC(2043, 0, 1) - NativeDate.now();
    const installed = await Chat.open();
    try {
      await installed.turn("wrong clock");
      clockOffsetMs = 0;
      await installed.turn("corrected");
      installed.expectShownNear(["corrected"], Date.now(), "after the correction");
    } finally {
      await installed.close();
    }
  },
  "a clock that is years behind does not change the shown times": async (chat) => {
    const now = Date.now();
    await chat.turn("before");
    clockOffsetMs = NativeDate.UTC(2020, 0, 1) - NativeDate.now();
    await chat.turn("clock behind");
    chat.expectOrder(turns("before", "clock behind"), "while the clock is behind");
    chat.expectShownNear(["before", "clock behind"], now, "while the clock is behind");
  },
  "normal clock keeps the real times": async (chat) => {
    const startedAt = new Date().toISOString();
    await chat.turn("first");
    await chat.turn("second");
    await chat.restart();
    chat.expectOrder(turns("first", "second"), "after the restart");
    const now = new Date().toISOString();
    for (const [text, time] of chat.read().times) assert.ok(time >= startedAt && time <= now, `${text} keeps its time`);
    for (const message of chat.shownTimes()) for (const time of message.values()) assert.ok(time <= now);
  },
};

const report: { cases: Array<{ name: string; passed: boolean; error?: string }>; passed: boolean } = {
  cases: [],
  passed: false,
};
try {
  for (const [name, run] of Object.entries(CASES)) {
    clockOffsetMs = 0;
    const chat = await Chat.open();
    try {
      await run(chat);
      report.cases.push({ name, passed: true });
    } catch (error) {
      report.cases.push({ name, passed: false, error: error instanceof Error ? error.message : String(error) });
    } finally {
      await chat.close();
    }
    const result = report.cases.at(-1);
    process.stdout.write(`${name}: ${result?.passed ? "passed" : `FAILED: ${result?.error}`}\n`);
  }
  report.passed = report.cases.every((result) => result.passed);
} finally {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}
process.stdout.write(`passed: ${report.passed}, report: ${join(OUT, "report.json")}\n`);
if (!report.passed) process.exitCode = 1;
