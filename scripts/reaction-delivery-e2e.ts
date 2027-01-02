import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { chmodSync, mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  AGENT_PROVIDERS,
  AGENT_WELCOME_ITEM_TYPE,
  type ConversationMessage,
  NO_ANSWER_NOTICE_ITEM_TYPE,
  TURN_FAILURE_NOTICE_ITEM_TYPE,
} from "@openbot/contracts/ipc";
import { Deferred, Effect } from "effect";
import { ROUTINE_NO_UPDATE_MARKER, ROUTINE_NO_UPDATE_TOOL } from "../src/backend/agent/routine-quiet-runs";
import type { AgentClient, DiagnosticOrigin } from "../src/backend/agent-client";
import {
  type AppServerNotification,
  type AppServerRequest,
  getString,
  isRecord,
  type RequestId,
  type ResponseDecoder,
} from "../src/backend/protocol";
import { providerSync } from "../src/backend/provider-client-effects";
import { StoredStateFailure } from "../src/backend/stored-state-effects";
import { idleAgentBrowser } from "./provider-fakes/host";
import { waitFor } from "./wait-for";

const OUT = resolve(import.meta.dirname, "../.openbot-build/reaction-delivery-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-reaction-delivery-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });
writeFileSync(fakeCodex, '#!/bin/sh\necho "codex-cli 0.200.0"\n');
chmodSync(fakeCodex, 0o755);

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { importProviderHistory } = await import("../src/backend/provider-history-import");

type FakeTurnAction =
  | { kind: "reply"; text: string }
  | { kind: "empty" }
  | { kind: "tool-only" }
  | { kind: "no-update-tool"; textAfter?: string }
  | { kind: "hold"; text: string; onHeld: (release: () => void) => void };

interface RecordedTurnStart {
  threadId: string;
  turnId: string;
  text: string;
  answerOptional: boolean;
}

interface FakeClientEvents {
  notification: [notification: AppServerNotification];
  request: [request: AppServerRequest];
  exit: [error: Error];
  diagnostic: [message: string, origin?: DiagnosticOrigin];
}

class FakeCodexClient extends EventEmitter<FakeClientEvents> implements AgentClient {
  readonly provider = "codex" as const;
  readonly turnContext = true;
  readonly startedTurns: RecordedTurnStart[] = [];
  readonly steeredTexts: string[] = [];
  readonly toolResponses: Array<{ id: RequestId; result: unknown }> = [];
  #running = false;
  #threads = 0;
  #turns = 0;
  readonly #actions: FakeTurnAction[] = [];
  readonly #pendingToolCalls = new Map<RequestId, { threadId: string; turnId: string; textAfter?: string }>();

  queueAction(...actions: FakeTurnAction[]): void {
    this.#actions.push(...actions);
  }

  get running(): boolean {
    return this.#running;
  }

  start(): void {
    this.#running = true;
  }

  stop() {
    this.#running = false;
    return Effect.void;
  }

  request<T>(method: string, params: unknown, decoder: ResponseDecoder<T>) {
    const record = isRecord(params) ? params : {};
    switch (method) {
      case "initialize":
        return providerSync(() => decoder({}));
      case "account/read":
        return providerSync(() => decoder({ account: { type: "chatgpt", email: "codex@example.com" } }));
      case "account/rateLimits/read":
        return providerSync(() =>
          decoder({
            rateLimits: { limitId: "codex", primary: null, secondary: null },
            rateLimitsByLimitId: null,
          }),
        );
      case "model/list":
        return providerSync(() => decoder({ data: [{ model: "gpt-5.4", displayName: "GPT-5.4" }] }));
      case "plugin/list":
        return providerSync(() => decoder({ marketplaces: [] }));
      case "config/read":
        return providerSync(() =>
          decoder({
            config: { mcp_servers: {} },
            layers: [
              {
                name: { type: "user", file: "/fake/.codex/config.toml", profile: null },
                version: "1",
                config: { mcp_servers: {} },
              },
            ],
          }),
        );
      case "config/batchWrite":
        return providerSync(() => decoder({}));
      case "thread/start": {
        const threadId = `thread-${++this.#threads}`;
        return providerSync(() => decoder({ thread: { id: threadId, turns: [] } }));
      }
      case "thread/resume":
      case "thread/read":
        return providerSync(() => decoder({ thread: { id: getString(record, "threadId") ?? "thread-1", turns: [] } }));
      case "thread/unsubscribe":
        return providerSync(() => decoder({ status: "Unsubscribed" }));
      case "thread/turns/list":
      case "thread/items/list":
        return providerSync(() => decoder({ data: [], nextCursor: null }));
      case "turn/steer": {
        const input = Array.isArray(record.input) ? record.input : [];
        const text = input.map((item) => (isRecord(item) && typeof item.text === "string" ? item.text : "")).join("\n");
        this.steeredTexts.push(text);
        return providerSync(() => decoder({}));
      }
      case "turn/interrupt": {
        const threadId = getString(record, "threadId") ?? "thread-1";
        const turnId = getString(record, "turnId") ?? "turn-1";
        queueMicrotask(() => {
          this.emit("notification", {
            method: "turn/completed",
            params: { threadId, turn: { id: turnId, status: "interrupted" } },
          });
        });
        return providerSync(() => decoder({}));
      }
      case "turn/start": {
        const threadId = getString(record, "threadId") ?? "thread-1";
        const turnId = `turn-${++this.#turns}`;
        const input = Array.isArray(record.input) ? record.input : [];
        const text = input.map((item) => (isRecord(item) && typeof item.text === "string" ? item.text : "")).join("\n");
        this.startedTurns.push({ threadId, turnId, text, answerOptional: record.answerOptional === true });
        const action = this.#actions.shift() ?? { kind: "reply", text: "Done." };
        queueMicrotask(() => {
          this.emit("notification", { method: "turn/started", params: { threadId, turn: { id: turnId } } });
          this.#runAction(threadId, turnId, action);
        });
        return providerSync(() => decoder({ turn: { id: turnId, status: "inProgress", items: [] } }));
      }
      default:
        return providerSync(() => decoder({}));
    }
  }

  #runAction(threadId: string, turnId: string, action: FakeTurnAction): void {
    if (action.kind === "reply") {
      this.#finishWithText(threadId, turnId, action.text);
      return;
    }
    if (action.kind === "empty") {
      this.emit("notification", {
        method: "turn/completed",
        params: { threadId, turn: { id: turnId, status: "completed" } },
      });
      return;
    }
    if (action.kind === "tool-only") {
      const itemId = `cmd-${turnId}`;
      this.emit("notification", {
        method: "item/started",
        params: {
          threadId,
          turnId,
          item: { type: "commandExecution", id: itemId, command: "true", status: "inProgress" },
        },
      });
      this.emit("notification", {
        method: "item/completed",
        params: {
          threadId,
          turnId,
          item: { type: "commandExecution", id: itemId, command: "true", status: "completed" },
        },
      });
      this.emit("notification", {
        method: "turn/completed",
        params: { threadId, turn: { id: turnId, status: "completed" } },
      });
      return;
    }
    if (action.kind === "hold") {
      action.onHeld(() => this.#finishWithText(threadId, turnId, action.text));
      return;
    }
    const requestId = `tool-${turnId}`;
    this.#pendingToolCalls.set(requestId, {
      threadId,
      turnId,
      ...(action.textAfter !== undefined ? { textAfter: action.textAfter } : {}),
    });
    this.emit("request", {
      id: requestId,
      method: "item/tool/call",
      params: {
        threadId,
        turnId,
        callId: `call-${turnId}`,
        namespace: "openbot",
        tool: ROUTINE_NO_UPDATE_TOOL,
        arguments: {},
      },
    });
  }

  #finishWithText(threadId: string, turnId: string, text: string): void {
    this.emit("notification", {
      method: "item/completed",
      params: {
        threadId,
        turnId,
        item: { type: "agentMessage", id: `message-${turnId}`, text, phase: "final_answer" },
      },
    });
    this.emit("notification", {
      method: "turn/completed",
      params: { threadId, turn: { id: turnId, status: "completed" } },
    });
  }

  notify(): void {}

  respond(id: RequestId, result: unknown): void {
    this.toolResponses.push({ id, result });
    const pending = this.#pendingToolCalls.get(id);
    if (!pending) return;
    this.#pendingToolCalls.delete(id);
    queueMicrotask(() => {
      if (pending.textAfter !== undefined) {
        this.#finishWithText(pending.threadId, pending.turnId, pending.textAfter);
      } else {
        this.emit("notification", {
          method: "turn/completed",
          params: { threadId: pending.threadId, turn: { id: pending.turnId, status: "completed" } },
        });
      }
    });
  }

  respondError(): void {}
}

const visibleMessages = (messages: readonly ConversationMessage[]) =>
  messages.filter((message) => message.itemType !== AGENT_WELCOME_ITEM_TYPE);

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const client = new FakeCodexClient();
const agents = new AgentService({
  store,
  mailbox,
  browser: idleAgentBrowser,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  clientFactory: () => client,
  cacheExpiryCompaction: () => false,
});

const readConversation = (agentId: string) => runCauseEffect(agents.readConversation(agentId));
const isIdle = async (agentId: string) => {
  const snapshot = await readConversation(agentId);
  const queue = agents.listQueue(agentId).deliveries;
  return (
    snapshot.activeTurnId === null &&
    queue.every((item) => item.status !== "queued" && item.status !== "running") &&
    !mailbox.hasStartedDelivery(agentId) &&
    mailbox.nextQueued(agentId, null) === null
  );
};
const previewOf = (agentId: string) => store.list().find((item) => item.id === agentId)?.preview;
const startBusyTurn = async (agentId: string, prompt: string, nextAction?: FakeTurnAction) => {
  let release: (() => void) | undefined;
  client.queueAction(
    {
      kind: "hold",
      text: `Done: ${prompt}`,
      onHeld: (done) => {
        release = done;
      },
    },
    ...(nextAction ? [nextAction] : []),
  );
  await runCauseEffect(agents.sendMessage({ agentId, text: prompt }));
  await waitFor(`busy turn "${prompt}" to hold`, () => release !== undefined);
  return () => release?.();
};

const report: { checks: string[]; passed: boolean; error?: string } = { checks: [], passed: false };

try {
  await runCauseEffect(agents.initialize());
  client.queueAction({ kind: "reply", text: "All done with the summary." });
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Reaction Tester",
      description: "Checks hidden reaction delivery.",
      avatarSeed: "reaction",
      avatarHue: null,
      initialMessage: "Summarize the changes.",
      provider: "codex",
      model: "gpt-5.4",
    }),
  );
  await waitFor("initial turn", async () => client.startedTurns.length >= 1 && (await isIdle(agent.id)));
  const summaryMessage = visibleMessages((await readConversation(agent.id)).messages).findLast(
    (message) => message.author === "assistant",
  );
  assert.ok(summaryMessage, "expected assistant summary message");
  assert.equal(summaryMessage.text, "All done with the summary.");
  const previewBeforeReaction = previewOf(agent.id);
  assert.equal(previewBeforeReaction, "All done with the summary.");

  const assertQuietState = async (expectedEmoji: string) => {
    const shown = visibleMessages((await readConversation(agent.id)).messages);
    assert.deepEqual(
      shown.filter((message) => message.author === "user").map((message) => message.text),
      ["Summarize the changes."],
    );
    assert.deepEqual(
      shown.filter((message) => message.author === "assistant").map((message) => message.text),
      ["All done with the summary."],
    );
    assert.equal(
      shown.some((message) => message.itemType === TURN_FAILURE_NOTICE_ITEM_TYPE),
      false,
    );
    assert.equal(
      shown.some((message) => message.itemType === NO_ANSWER_NOTICE_ITEM_TYPE),
      false,
    );
    assert.deepEqual(shown.find((message) => message.id === summaryMessage.id)?.reactions, [
      { emoji: expectedEmoji, actor: { kind: "user" } },
    ]);
    assert.equal(previewOf(agent.id), previewBeforeReaction);
  };

  // 1. Silent reaction via [[no-update]] marker.
  client.queueAction({ kind: "reply", text: ROUTINE_NO_UPDATE_MARKER });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: summaryMessage.id, emoji: "👍" }));
  await waitFor("marker silent reaction", async () => client.startedTurns.length >= 2 && (await isIdle(agent.id)));
  const markerPrompt = client.startedTurns[1]?.text ?? "";
  assert.ok(markerPrompt.includes(`The user reacted 👍 to your message ${summaryMessage.id}.`));
  assert.ok(markerPrompt.includes(ROUTINE_NO_UPDATE_MARKER));
  assert.ok(markerPrompt.includes(`openbot.${ROUTINE_NO_UPDATE_TOOL}`));
  assert.equal(client.startedTurns[1]?.answerOptional, true);
  await assertQuietState("👍");
  report.checks.push("silent-marker");

  // 2. Silent reaction via openbot.routine_no_update tool with trailing provider text.
  client.queueAction({ kind: "no-update-tool", textAfter: "Noted, no reply needed." });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: summaryMessage.id, emoji: "❤️" }));
  await waitFor("tool silent reaction", async () => client.startedTurns.length >= 3 && (await isIdle(agent.id)));
  assert.equal(client.toolResponses.length, 1);
  await assertQuietState("❤️");
  report.checks.push("silent-tool-with-trailing-text");

  // 3. Silent reaction via empty output and via tool-only execution without text.
  client.queueAction({ kind: "empty" });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: summaryMessage.id, emoji: "🎉" }));
  await waitFor("empty silent reaction", async () => client.startedTurns.length >= 4 && (await isIdle(agent.id)));
  await assertQuietState("🎉");

  client.queueAction({ kind: "tool-only" });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: summaryMessage.id, emoji: "👀" }));
  await waitFor("tool-only silent reaction", async () => client.startedTurns.length >= 5 && (await isIdle(agent.id)));
  await assertQuietState("👀");
  report.checks.push("silent-empty-and-tool-only");

  // 4. Actionable reaction: agent asks confirmation, user reacts 👍, agent replies without any visible 👍 bubble.
  client.queueAction({ kind: "reply", text: "Should I deploy now?" });
  await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Ready to ship?" }));
  await waitFor("confirmation prompt", async () => client.startedTurns.length >= 6 && (await isIdle(agent.id)));
  const confirmMessage = visibleMessages((await readConversation(agent.id)).messages).findLast(
    (message) => message.author === "assistant",
  );
  assert.ok(confirmMessage, "expected confirmation message");

  client.queueAction({ kind: "reply", text: "Deploying now." });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "👍" }));
  await waitFor("actionable reaction", async () => client.startedTurns.length >= 7 && (await isIdle(agent.id)));
  const afterAction = visibleMessages((await readConversation(agent.id)).messages);
  assert.deepEqual(
    afterAction.filter((message) => message.author === "user").map((message) => message.text),
    ["Summarize the changes.", "Ready to ship?"],
  );
  assert.deepEqual(
    afterAction.filter((message) => message.author === "assistant").map((message) => message.text),
    ["All done with the summary.", "Should I deploy now?", "Deploying now."],
  );
  assert.equal(previewOf(agent.id), "Deploying now.");
  report.checks.push("actionable-reply");

  // 5. While busy: queues invisibly without steering, persists hidden flag across reload, replaces and removes cleanly.
  const releaseReplace = await startBusyTurn(agent.id, "Long task 1.", {
    kind: "reply",
    text: ROUTINE_NO_UPDATE_MARKER,
  });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "❤️" }));
  assert.deepEqual(client.steeredTexts, []);
  assert.deepEqual(
    agents.listQueue(agent.id).deliveries.filter((item) => item.status === "queued"),
    [],
  );
  const queuedHeart = mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id);
  assert.equal(queuedHeart.length, 1);
  const reloadedMailbox = new MailboxStore(userData, store.sharedRoot, store.database);
  await runCauseEffect(reloadedMailbox.initialize());
  assert.equal(reloadedMailbox.isReactionDelivery(queuedHeart[0] ?? ""), true);
  assert.equal(reloadedMailbox.isHiddenTriggerDelivery(queuedHeart[0] ?? ""), true);
  assert.deepEqual(reloadedMailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id), queuedHeart);

  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🎉" }));
  const queuedParty = mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id);
  assert.equal(queuedParty.length, 1);
  assert.notEqual(queuedParty[0], queuedHeart[0]);
  releaseReplace();
  await waitFor("queued replacement turn", async () => client.startedTurns.length >= 9 && (await isIdle(agent.id)));
  assert.ok(client.startedTurns[8]?.text.includes(`The user reacted 🎉 to your message ${confirmMessage.id}.`));
  assert.equal(
    client.startedTurns.some((turn) => turn.text.includes(`The user reacted ❤️ to your message ${confirmMessage.id}.`)),
    false,
  );
  report.checks.push("busy-queue-replace-and-reload");

  // 6. Removing a queued reaction cancels it before the busy turn ends.
  const releaseRemove = await startBusyTurn(agent.id, "Long task 2.");
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "😂" }));
  assert.equal(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id).length, 1);
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: null }));
  assert.deepEqual(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id), []);
  const turnsBeforeRemoveRelease = client.startedTurns.length;
  releaseRemove();
  await waitFor("busy turn after removed reaction", () => isIdle(agent.id));
  assert.equal(client.startedTurns.length, turnsBeforeRemoveRelease);
  report.checks.push("busy-queue-remove");

  // 7. Concurrent add + remove is serialized per (agentId, messageId) so removed reaction never runs.
  const releaseRace = await startBusyTurn(agent.id, "Long task 3.");
  const originalEnqueue = mailbox.enqueue;
  const pauseAdd = Deferred.makeUnsafe<void>();
  const addPaused = Deferred.makeUnsafe<void>();
  mailbox.enqueue = (input) =>
    input.reaction && input.text === "🔥"
      ? Effect.gen(function* () {
          yield* Deferred.succeed(addPaused, undefined);
          yield* Deferred.await(pauseAdd);
          return yield* originalEnqueue(input);
        })
      : originalEnqueue(input);
  try {
    const addPromise = runCauseEffect(
      agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🔥" }),
    );
    await runCauseEffect(Deferred.await(addPaused));
    const removePromise = runCauseEffect(
      agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: null }),
    );
    await runCauseEffect(Deferred.succeed(pauseAdd, undefined));
    await Promise.all([addPromise, removePromise]);
  } finally {
    mailbox.enqueue = originalEnqueue;
  }
  assert.deepEqual(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id), []);
  assert.equal(mailbox.reactionFor(agent.id, confirmMessage.id), null);
  const turnsBeforeRaceRelease = client.startedTurns.length;
  releaseRace();
  await waitFor("busy turn after concurrent add+remove", () => isIdle(agent.id));
  assert.equal(client.startedTurns.length, turnsBeforeRaceRelease);
  report.checks.push("concurrent-add-remove-lock");

  // 8. Replacing a queued reaction holds the stale delivery so drain cannot start it if the active turn ends mid-send.
  const releaseHold = await startBusyTurn(agent.id, "Long task 4.", {
    kind: "reply",
    text: ROUTINE_NO_UPDATE_MARKER,
  });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🙏" }));
  const pauseReplace = Deferred.makeUnsafe<void>();
  const replacePaused = Deferred.makeUnsafe<void>();
  mailbox.enqueue = (input) =>
    input.reaction && input.text === "🚀"
      ? Effect.gen(function* () {
          yield* Deferred.succeed(replacePaused, undefined);
          yield* Deferred.await(pauseReplace);
          return yield* originalEnqueue(input);
        })
      : originalEnqueue(input);
  const turnsBeforeHoldRelease = client.startedTurns.length;
  try {
    const replacePromise = runCauseEffect(
      agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🚀" }),
    );
    await runCauseEffect(Deferred.await(replacePaused));
    releaseHold();
    await waitFor(
      "active turn end while stale reaction stays held",
      async () => (await readConversation(agent.id)).activeTurnId === null,
    );
    assert.equal(client.startedTurns.length, turnsBeforeHoldRelease);
    await runCauseEffect(Deferred.succeed(pauseReplace, undefined));
    await replacePromise;
  } finally {
    mailbox.enqueue = originalEnqueue;
  }
  await waitFor(
    "held replacement reaction turn",
    async () => client.startedTurns.length >= turnsBeforeHoldRelease + 1 && (await isIdle(agent.id)),
  );
  assert.ok(client.startedTurns.at(-1)?.text.includes(`The user reacted 🚀 to your message ${confirmMessage.id}.`));
  assert.equal(
    client.startedTurns.some((turn) => turn.text.includes(`The user reacted 🙏 to your message ${confirmMessage.id}.`)),
    false,
  );
  report.checks.push("replace-holds-stale-delivery");

  // 9. Replacement enqueue failure rolls back both the previous badge and the held queued delivery.
  const releaseRollback = await startBusyTurn(agent.id, "Long task 5.", {
    kind: "reply",
    text: ROUTINE_NO_UPDATE_MARKER,
  });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "👍" }));
  mailbox.enqueue = (input) =>
    input.reaction && input.text === "👎"
      ? Effect.fail(new StoredStateFailure({ cause: new Error("simulated enqueue failure") }))
      : originalEnqueue(input);
  try {
    await assert.rejects(() =>
      runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "👎" })),
    );
  } finally {
    mailbox.enqueue = originalEnqueue;
  }
  assert.equal(mailbox.reactionFor(agent.id, confirmMessage.id), "👍");
  assert.equal(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id).length, 1);
  const turnsBeforeRollbackRelease = client.startedTurns.length;
  releaseRollback();
  await waitFor(
    "rolled-back queued reaction turn",
    async () => client.startedTurns.length >= turnsBeforeRollbackRelease + 1 && (await isIdle(agent.id)),
  );
  assert.ok(client.startedTurns.at(-1)?.text.includes(`The user reacted 👍 to your message ${confirmMessage.id}.`));
  assert.equal(
    client.startedTurns.some((turn) => turn.text.includes(`The user reacted 👎 to your message ${confirmMessage.id}.`)),
    false,
  );
  report.checks.push("replace-failure-rollback");

  // 10. Database write failures during removal or replacement surface the error and preserve badge + stale queued delivery atomically.
  const releaseDbFail = await startBusyTurn(agent.id, "Long task 6.", {
    kind: "reply",
    text: ROUTINE_NO_UPDATE_MARKER,
  });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🎉" }));
  const queuedBeforeDbFail = mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id);
  assert.equal(queuedBeforeDbFail.length, 1);
  const originalApplyMailboxChanges = database.applyMailboxChanges.bind(database);
  database.applyMailboxChanges = () => {
    throw new Error("simulated sqlite write failure");
  };
  try {
    await assert.rejects(() =>
      runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: null })),
    );
    assert.equal(mailbox.reactionFor(agent.id, confirmMessage.id), "🎉");
    assert.deepEqual(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id), queuedBeforeDbFail);

    await assert.rejects(() =>
      runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🔥" })),
    );
    assert.equal(mailbox.reactionFor(agent.id, confirmMessage.id), "🎉");
    assert.deepEqual(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id), queuedBeforeDbFail);
  } finally {
    database.applyMailboxChanges = originalApplyMailboxChanges;
  }
  const turnsBeforeDbFailRelease = client.startedTurns.length;
  releaseDbFail();
  await waitFor(
    "queued reaction turn after db failure rollback",
    async () => client.startedTurns.length >= turnsBeforeDbFailRelease + 1 && (await isIdle(agent.id)),
  );
  assert.ok(client.startedTurns.at(-1)?.text.includes(`The user reacted 🎉 to your message ${confirmMessage.id}.`));
  assert.equal(
    client.startedTurns
      .slice(turnsBeforeDbFailRelease)
      .some((turn) => turn.text.includes(`The user reacted 🔥 to your message ${confirmMessage.id}.`)),
    false,
  );
  report.checks.push("cancel-db-failure-rollback");

  // 11. Quiet reaction trailing text stays hidden across DB reload and provider history import.
  const turnsBeforeQuietImport = client.startedTurns.length;
  const trailingText = "Noted after reload, no reply needed.";
  client.queueAction({ kind: "no-update-tool", textAfter: trailingText });
  await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "❤️" }));
  await waitFor(
    "quiet reaction turn before history import",
    async () => client.startedTurns.length >= turnsBeforeQuietImport + 1 && (await isIdle(agent.id)),
  );
  const quietTurn = client.startedTurns.at(-1);
  assert.ok(quietTurn);
  const threadId = (await readConversation(agent.id)).threadId;
  assert.ok(threadId);
  const liveAfterQuiet = database.readLatestConversation(agent.id, threadId);
  assert.equal(
    liveAfterQuiet.messages.some((message) => message.text.includes(trailingText)),
    false,
  );
  const quietDelivery = mailbox.findDeliveryByTurn(quietTurn.turnId)?.delivery;
  assert.ok(quietDelivery, "expected completed reaction delivery for quiet turn");
  const deletedRow = database.connection
    .prepare("SELECT 1 AS found FROM projection_deleted_thread_messages WHERE thread_id = ? AND message_id = ?")
    .get(threadId, `message-${quietTurn.turnId}`);
  assert.ok(deletedRow, "expected durable deletion record for removed quiet reaction trailing text");

  const session = database.activeProviderSession(threadId, "codex");
  assert.ok(session, "expected active codex provider session");
  await runCauseEffect(
    importProviderHistory({
      database,
      readHistory: (_request, consume) =>
        Effect.gen(function* () {
          // Turn A: replays the exact live message ID without a tool call (guarded by durable deletion).
          yield* consume({
            turnId: quietTurn.turnId,
            status: "completed",
            complete: true,
            items: [
              {
                type: "userMessage",
                id: `${quietTurn.turnId}:prompt`,
                clientId: quietDelivery.id,
                content: [{ type: "text", text: quietTurn.text }],
              },
              {
                type: "agentMessage",
                id: `message-${quietTurn.turnId}`,
                text: trailingText,
                phase: "final_answer",
              },
            ],
          });
          // Turn B: fresh provider IDs with routine_no_update + commentary + trailing text (guarded by routineTurnAnswers).
          yield* consume({
            turnId: "imported-quiet-reaction-turn",
            status: "completed",
            complete: true,
            items: [
              {
                type: "userMessage",
                id: "imported-quiet-reaction-prompt",
                clientId: quietDelivery.id,
                content: [{ type: "text", text: quietTurn.text }],
              },
              {
                type: "agentMessage",
                id: "imported-quiet-reaction-commentary",
                text: "Checking reaction before silencing...",
                phase: "commentary",
              },
              {
                type: "dynamicToolCall",
                id: "imported-quiet-reaction-no-update",
                tool: ROUTINE_NO_UPDATE_TOOL,
                status: "completed",
              },
              {
                type: "agentMessage",
                id: "imported-quiet-reaction-trailing",
                text: "Trailing text after no-update on import.",
                phase: "final_answer",
              },
            ],
          });
          // Turn C: actionable reaction reply without routine_no_update remains visible after import.
          yield* consume({
            turnId: "imported-actionable-reaction-turn",
            status: "completed",
            complete: true,
            items: [
              {
                type: "userMessage",
                id: "imported-actionable-reaction-prompt",
                clientId: quietDelivery.id,
                content: [{ type: "text", text: quietTurn.text }],
              },
              {
                type: "agentMessage",
                id: "imported-actionable-reaction-reply",
                text: "Actionable reply preserved on import.",
                phase: "final_answer",
              },
            ],
          });
          // Turn D: visible reply written BEFORE routine_no_update remains visible after import.
          yield* consume({
            turnId: "imported-answered-before-no-update-turn",
            status: "completed",
            complete: true,
            items: [
              {
                type: "userMessage",
                id: "imported-answered-before-prompt",
                clientId: quietDelivery.id,
                content: [{ type: "text", text: quietTurn.text }],
              },
              {
                type: "agentMessage",
                id: "imported-answered-before-reply",
                text: "Visible reply before no-update.",
                phase: "final_answer",
              },
              {
                type: "dynamicToolCall",
                id: "imported-answered-before-no-update",
                tool: ROUTINE_NO_UPDATE_TOOL,
                status: "completed",
              },
            ],
          });
        }),
      sessionId: session.id,
      provider: "codex",
      externalSessionId: session.externalSessionId,
      agentId: agent.id,
      publicThreadId: threadId,
      cwd: home,
      findDelivery: (deliveryId) => mailbox.deliveryForProviderMessage(agent.id, deliveryId),
      findMessageDelivery: (messageId) => mailbox.deliveryForMessage(messageId, agent.id),
      redactModelText: (text) => text,
      quietRoutineDelivery: () => false,
    }),
  );

  const reloaded = database.readLatestConversation(agent.id, threadId);
  const reloadedTexts = visibleMessages(reloaded.messages).map((message) => message.text);
  assert.equal(reloadedTexts.includes(trailingText), false);
  assert.equal(reloadedTexts.includes("Checking reaction before silencing..."), false);
  assert.equal(reloadedTexts.includes("Trailing text after no-update on import."), false);
  assert.ok(reloadedTexts.includes("Actionable reply preserved on import."));
  assert.ok(reloadedTexts.includes("Visible reply before no-update."));
  report.checks.push("quiet-reaction-history-import-reload");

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
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
