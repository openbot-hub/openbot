import { EventEmitter } from "node:events";
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  AGENT_PROVIDERS,
  AGENT_WELCOME_ITEM_TYPE,
  type ConversationMessage,
  NO_ANSWER_NOTICE_ITEM_TYPE,
  TURN_FAILURE_NOTICE_ITEM_TYPE,
} from "@openbot/contracts/ipc";
import { Deferred, Effect } from "effect";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentClient, DiagnosticOrigin } from "../agent-client";
import { AgentService } from "../agent-service";
import { AgentStore } from "../agent-store";
import { promptMessage } from "../conversation-snapshots";
import { runCauseEffect } from "../effect-boundary";
import { MailboxStore } from "../mailbox-store";
import { OpenBotDatabase } from "../openbot-database";
import {
  type AppServerNotification,
  type AppServerRequest,
  getString,
  isRecord,
  type RequestId,
  type ResponseDecoder,
} from "../protocol";
import { providerSync } from "../provider-client-effects";
import { StoredStateFailure } from "../stored-state-effects";
import { deliveryPromptInput, reactionTurn } from "./delivery-content";
import { ROUTINE_NO_UPDATE_MARKER, ROUTINE_NO_UPDATE_TOOL } from "./routine-quiet-runs";
import type { AgentBrowserHost } from "./turn-lifecycle";

const unusedBrowser = () => Effect.die(new Error("Unused in reaction-delivery test."));

const idleBrowser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unusedBrowser,
  endTakeover: () => {},
  userControlTabFor: () => null,
  awaitUserControlRelease: unusedBrowser,
  resolveUploadTarget: unusedBrowser,
  handleDynamicTool: unusedBrowser,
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
        const answerOptional = record.answerOptional === true;
        this.startedTurns.push({ threadId, turnId, text, answerOptional });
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

async function waitFor<T>(
  description: string,
  check: () => Promise<T | false | null | undefined> | T | false | null | undefined,
): Promise<T> {
  return vi.waitFor(
    async () => {
      const value = await check();
      if (!value) throw new Error(`Timed out waiting for ${description}.`);
      return value;
    },
    { interval: 15 },
  );
}

function visibleMessages(messages: readonly ConversationMessage[]): ConversationMessage[] {
  return messages.filter((message) => message.itemType !== AGENT_WELCOME_ITEM_TYPE);
}

const tempRoots: string[] = [];

function createTempDir(prefix: string): string {
  const directory = mkdtempSync(join(tmpdir(), prefix));
  tempRoots.push(directory);
  return directory;
}

afterEach(() => {
  while (tempRoots.length > 0) {
    const directory = tempRoots.pop();
    if (directory) rmSync(directory, { recursive: true, force: true });
  }
});

describe("hidden reaction delivery", () => {
  it("persists reaction deliveries as hidden triggers and tracks queued reactions by reacted message", async () => {
    const root = createTempDir("openbot-reaction-mailbox-");
    const database = new OpenBotDatabase(join(root, "user-data"));
    const mailbox = new MailboxStore(join(root, "user-data"), join(root, "shared"), database);
    await runCauseEffect(mailbox.initialize());

    const normalResult = await runCauseEffect(
      mailbox.enqueue({
        sender: { kind: "user" },
        recipientAgentIds: ["agent-1"],
        text: "Hello",
        replyToMessageId: "msg-1",
      }),
    );
    const reactionResult = await runCauseEffect(
      mailbox.enqueue({
        sender: { kind: "user" },
        recipientAgentIds: ["agent-1"],
        text: "👍",
        replyToMessageId: "msg-1",
        reaction: true,
      }),
    );
    const normal = normalResult.deliveries[0];
    const reaction = reactionResult.deliveries[0];
    expect(normal).toBeDefined();
    expect(reaction).toBeDefined();
    if (!normal || !reaction) return;

    expect(mailbox.isReactionDelivery(normal.id)).toBe(false);
    expect(mailbox.isReactionDelivery(reaction.id)).toBe(true);
    expect(mailbox.isHiddenTriggerDelivery(reaction.id)).toBe(true);
    expect(mailbox.queuedReactionDeliveryIds("agent-1", "msg-1")).toEqual([reaction.id]);
    expect(mailbox.listQueue("agent-1").deliveries.map((item) => item.id)).toEqual([normal.id]);
    const reactionContext = mailbox.getDelivery(reaction.id);
    expect(reactionContext).toBeDefined();
    if (!reactionContext) return;
    expect(
      promptMessage(reactionContext, {
        id: reaction.id,
        turnId: "turn-1",
        text: reactionContext.delivery.text,
        createdAt: reactionContext.delivery.createdAt,
      }).itemType,
    ).toBe(AGENT_WELCOME_ITEM_TYPE);

    const reloaded = new MailboxStore(join(root, "user-data"), join(root, "shared"), database);
    await runCauseEffect(reloaded.initialize());
    expect(reloaded.isReactionDelivery(reaction.id)).toBe(true);
    expect(reloaded.isHiddenTriggerDelivery(reaction.id)).toBe(true);
    expect(reloaded.queuedReactionDeliveryIds("agent-1", "msg-1")).toEqual([reaction.id]);

    database.close();
  });

  it("formats reaction prompts with silent-exit guidance without changing normal reply prompts", async () => {
    const root = createTempDir("openbot-reaction-prompt-");
    const database = new OpenBotDatabase(join(root, "user-data"));
    const mailbox = new MailboxStore(join(root, "user-data"), join(root, "shared"), database);
    await runCauseEffect(mailbox.initialize());

    const reactionResult = await runCauseEffect(
      mailbox.enqueue({
        sender: { kind: "user" },
        recipientAgentIds: ["agent-1"],
        text: "👍",
        replyToMessageId: "assistant-1",
        reaction: true,
      }),
    );
    const replyResult = await runCauseEffect(
      mailbox.enqueue({
        sender: { kind: "user" },
        recipientAgentIds: ["agent-1"],
        text: "👍",
        replyToMessageId: "assistant-1",
      }),
    );
    const reaction = reactionResult.deliveries[0];
    const reply = replyResult.deliveries[0];
    expect(reaction).toBeDefined();
    expect(reply).toBeDefined();
    if (!reaction || !reply) return;

    const reactionContext = mailbox.getDelivery(reaction.id);
    const replyContext = mailbox.getDelivery(reply.id);
    expect(reactionContext).toBeDefined();
    expect(replyContext).toBeDefined();
    if (!reactionContext || !replyContext) return;

    expect(reactionTurn([reactionContext])).toBe(true);
    expect(reactionTurn([reactionContext, replyContext])).toBe(false);

    const referenced: ConversationMessage = {
      id: "assistant-1",
      author: "assistant",
      text: "Want me to run the migration now?",
      createdAt: new Date().toISOString(),
      status: "completed",
    };
    const snapshot = {
      agentId: "agent-1",
      threadId: "thread-1",
      activeTurnId: null,
      messages: [referenced],
      traces: [],
      unreadCount: 0,
      revision: 1,
    };
    const agentNames = new Map([["agent-1", "Helper"]]);
    const reactionPrompt = deliveryPromptInput(reactionContext, {
      agentNames,
      snapshot,
      referencedMessage: referenced,
      routineRun: null,
    });
    const replyPrompt = deliveryPromptInput(replyContext, {
      agentNames,
      snapshot,
      referencedMessage: referenced,
      routineRun: null,
    });

    const reactionText = reactionPrompt.find((part) => part.type === "text")?.text ?? "";
    const replyText = replyPrompt.find((part) => part.type === "text")?.text ?? "";

    expect(reactionText).toContain("The user reacted 👍 to your message assistant-1.");
    expect(reactionText).toContain("Want me to run the migration now?");
    expect(reactionText).toContain(ROUTINE_NO_UPDATE_MARKER);
    expect(reactionText).toContain(`openbot.${ROUTINE_NO_UPDATE_TOOL}`);
    expect(replyText).toContain("The user is replying to message assistant-1.");
    expect(replyText).not.toContain(ROUTINE_NO_UPDATE_MARKER);

    database.close();
  });

  it("delivers reactions invisibly, supports silent exit across marker/tool/empty paths, keeps actionable replies, and cancels stale queued reactions", async () => {
    const root = createTempDir("openbot-reaction-service-");
    const userData = join(root, "user-data");
    const home = join(root, "home");
    mkdirSync(home, { recursive: true });
    const fakeCodex = join(root, "fake-codex");
    writeFileSync(fakeCodex, '#!/bin/sh\necho "codex-cli 0.200.0"\n');
    chmodSync(fakeCodex, 0o755);
    const previousCodexPath = process.env.OPENBOT_CODEX_PATH;
    process.env.OPENBOT_CODEX_PATH = fakeCodex;
    const database = new OpenBotDatabase(userData);
    const store = new AgentStore(userData, home, database);
    const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
    const client = new FakeCodexClient();
    const agents = new AgentService({
      store,
      mailbox,
      browser: idleBrowser,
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

    try {
      await runCauseEffect(agents.initialize());
      client.queueAction({ kind: "reply", text: "All done with the summary." });
      const agent = await runCauseEffect(
        agents.createAgent({
          name: "Reaction Tester",
          description: "Tests hidden reaction delivery.",
          avatarSeed: "reaction",
          avatarHue: null,
          initialMessage: "Summarize the changes.",
          provider: "codex",
          model: "gpt-5.4",
        }),
      );
      await waitFor(
        "initial turn to complete",
        async () => client.startedTurns.length >= 1 && (await isIdle(agent.id)),
      );
      const summaryMessage = visibleMessages((await readConversation(agent.id)).messages).findLast(
        (message) => message.author === "assistant",
      );
      expect(summaryMessage?.text).toBe("All done with the summary.");
      if (!summaryMessage) return;

      const previewBeforeReaction = store.list().find((item) => item.id === agent.id)?.preview;
      expect(previewBeforeReaction).toBe("All done with the summary.");

      // 1. Silent reaction via [[no-update]] marker: badge saved, no user emoji bubble, no reply, preview unchanged.
      client.queueAction({ kind: "reply", text: ROUTINE_NO_UPDATE_MARKER });
      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: summaryMessage.id, emoji: "👍" }));
      await waitFor(
        "marker silent reaction turn to complete",
        async () => client.startedTurns.length >= 2 && (await isIdle(agent.id)),
      );

      expect(client.startedTurns[1]?.text).toContain(`The user reacted 👍 to your message ${summaryMessage.id}.`);
      expect(client.startedTurns[1]?.answerOptional).toBe(true);
      let shown = visibleMessages((await readConversation(agent.id)).messages);
      expect(shown.filter((message) => message.author === "user").map((message) => message.text)).toEqual([
        "Summarize the changes.",
      ]);
      expect(shown.filter((message) => message.author === "assistant").map((message) => message.text)).toEqual([
        "All done with the summary.",
      ]);
      expect(shown.some((message) => message.itemType === TURN_FAILURE_NOTICE_ITEM_TYPE)).toBe(false);
      expect(shown.find((message) => message.id === summaryMessage.id)?.reactions).toEqual([
        { emoji: "👍", actor: { kind: "user" } },
      ]);
      expect(store.list().find((item) => item.id === agent.id)?.preview).toBe(previewBeforeReaction);

      // 2. Silent reaction via openbot.routine_no_update tool call (including trailing provider text).
      client.queueAction({ kind: "no-update-tool", textAfter: "Noted, no reply needed." });
      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: summaryMessage.id, emoji: "❤️" }));
      await waitFor(
        "tool silent reaction turn to complete",
        async () => client.startedTurns.length >= 3 && (await isIdle(agent.id)),
      );

      expect(client.toolResponses).toHaveLength(1);
      shown = visibleMessages((await readConversation(agent.id)).messages);
      expect(shown.filter((message) => message.author === "assistant").map((message) => message.text)).toEqual([
        "All done with the summary.",
      ]);
      expect(shown.some((message) => message.itemType === TURN_FAILURE_NOTICE_ITEM_TYPE)).toBe(false);
      expect(shown.some((message) => message.itemType === NO_ANSWER_NOTICE_ITEM_TYPE)).toBe(false);
      expect(store.list().find((item) => item.id === agent.id)?.preview).toBe(previewBeforeReaction);

      // 3. Silent reaction via completely empty response (no no-answer notice).
      client.queueAction({ kind: "empty" });
      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: summaryMessage.id, emoji: "🎉" }));
      await waitFor(
        "empty silent reaction turn to complete",
        async () => client.startedTurns.length >= 4 && (await isIdle(agent.id)),
      );

      shown = visibleMessages((await readConversation(agent.id)).messages);
      expect(shown.filter((message) => message.author === "assistant").map((message) => message.text)).toEqual([
        "All done with the summary.",
      ]);
      expect(shown.some((message) => message.itemType === TURN_FAILURE_NOTICE_ITEM_TYPE)).toBe(false);
      expect(shown.some((message) => message.itemType === NO_ANSWER_NOTICE_ITEM_TYPE)).toBe(false);

      // 3b. Tool-only silent reaction turn (running.acted === true, no text output): exits quietly with no empty_answer warning.
      client.queueAction({ kind: "tool-only" });
      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: summaryMessage.id, emoji: "👀" }));
      await waitFor(
        "tool-only silent reaction turn to complete",
        async () => client.startedTurns.length >= 5 && (await isIdle(agent.id)),
      );

      shown = visibleMessages((await readConversation(agent.id)).messages);
      expect(shown.filter((message) => message.author === "assistant").map((message) => message.text)).toEqual([
        "All done with the summary.",
      ]);
      expect(shown.some((message) => message.itemType === TURN_FAILURE_NOTICE_ITEM_TYPE)).toBe(false);
      expect(shown.some((message) => message.itemType === NO_ANSWER_NOTICE_ITEM_TYPE)).toBe(false);
      expect(store.list().find((item) => item.id === agent.id)?.preview).toBe(previewBeforeReaction);

      // 4. Actionable reaction: agent asks confirmation, user reacts 👍, agent replies without any visible 👍 bubble.
      client.queueAction({ kind: "reply", text: "Should I deploy now?" });
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Ready to ship?" }));
      await waitFor(
        "confirmation prompt turn to complete",
        async () => client.startedTurns.length >= 6 && (await isIdle(agent.id)),
      );
      const confirmMessage = visibleMessages((await readConversation(agent.id)).messages).findLast(
        (message) => message.author === "assistant",
      );
      expect(confirmMessage?.text).toBe("Should I deploy now?");
      if (!confirmMessage) return;

      client.queueAction({ kind: "reply", text: "Deploying now." });
      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "👍" }));
      await waitFor(
        "actionable reaction turn to complete",
        async () => client.startedTurns.length >= 7 && (await isIdle(agent.id)),
      );

      shown = visibleMessages((await readConversation(agent.id)).messages);
      expect(shown.filter((message) => message.author === "user").map((message) => message.text)).toEqual([
        "Summarize the changes.",
        "Ready to ship?",
      ]);
      expect(shown.filter((message) => message.author === "assistant").map((message) => message.text)).toEqual([
        "All done with the summary.",
        "Should I deploy now?",
        "Deploying now.",
      ]);
      expect(store.list().find((item) => item.id === agent.id)?.preview).toBe("Deploying now.");

      // 5. While busy: reacting queues without steering or showing in listQueue, and changing/removing cancels stale queued reactions.
      let releaseBusyTurn: (() => void) | undefined;
      client.queueAction(
        {
          kind: "hold",
          text: "Finished long task.",
          onHeld: (release) => {
            releaseBusyTurn = release;
          },
        },
        { kind: "reply", text: ROUTINE_NO_UPDATE_MARKER },
      );
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Run long task." }));
      await waitFor("long task turn to be held", () => releaseBusyTurn !== undefined);

      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "❤️" }));
      expect(client.steeredTexts).toEqual([]);
      expect(agents.listQueue(agent.id).deliveries.filter((item) => item.status === "queued")).toEqual([]);
      const queuedAfterHeart = mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id);
      expect(queuedAfterHeart).toHaveLength(1);

      // Change reaction while still queued -> old ❤️ delivery cancelled, new 🎉 delivery queued.
      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🎉" }));
      const queuedAfterParty = mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id);
      expect(queuedAfterParty).toHaveLength(1);
      expect(queuedAfterParty[0]).not.toBe(queuedAfterHeart[0]);

      // Release busy turn -> agent only receives 🎉, never the cancelled ❤️.
      releaseBusyTurn?.();
      await waitFor(
        "queued reaction after busy turn to complete",
        async () => client.startedTurns.length >= 9 && (await isIdle(agent.id)),
      );
      expect(client.startedTurns[8]?.text).toContain(`The user reacted 🎉 to your message ${confirmMessage.id}.`);
      expect(
        client.startedTurns.some((turn) =>
          turn.text.includes(`The user reacted ❤️ to your message ${confirmMessage.id}.`),
        ),
      ).toBe(false);

      // Removing a queued reaction before the busy turn finishes cancels it completely (no extra turn).
      let releaseSecondBusyTurn: (() => void) | undefined;
      client.queueAction({
        kind: "hold",
        text: "Finished second task.",
        onHeld: (release) => {
          releaseSecondBusyTurn = release;
        },
      });
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Run second task." }));
      await waitFor("second busy turn to be held", () => releaseSecondBusyTurn !== undefined);

      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "😂" }));
      expect(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id)).toHaveLength(1);
      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: null }));
      expect(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id)).toEqual([]);

      const turnsBeforeRelease = client.startedTurns.length;
      client.queueAction({ kind: "reply", text: "Follow-up answered." });
      releaseSecondBusyTurn?.();
      await waitFor("second busy turn to finish", () => isIdle(agent.id));
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "After cancelled reaction." }));
      await waitFor(
        "follow-up turn after cancelled reaction to complete",
        async () => client.startedTurns.length >= turnsBeforeRelease + 1 && (await isIdle(agent.id)),
      );
      expect(client.startedTurns.length).toBe(turnsBeforeRelease + 1);
      expect(
        client.startedTurns.some((turn) =>
          turn.text.includes(`The user reacted 😂 to your message ${confirmMessage.id}.`),
        ),
      ).toBe(false);

      // 6. Concurrent add + remove while busy: per-(agentId, messageId) lock ensures removal cancels the newly queued reaction.
      let releaseRaceTurn: (() => void) | undefined;
      client.queueAction({
        kind: "hold",
        text: "Finished race task.",
        onHeld: (release) => {
          releaseRaceTurn = release;
        },
      });
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Run race task." }));
      await waitFor("race busy turn to be held", () => releaseRaceTurn !== undefined);

      const originalEnqueue = mailbox.enqueue;
      const pauseAdd = Deferred.makeUnsafe<void>();
      const addPaused = Deferred.makeUnsafe<void>();
      const enqueueSpy = vi.spyOn(mailbox, "enqueue").mockImplementation((input) => {
        if (input.reaction && input.text === "🔥") {
          return Effect.gen(function* () {
            yield* Deferred.succeed(addPaused, undefined);
            yield* Deferred.await(pauseAdd);
            return yield* originalEnqueue(input);
          });
        }
        return originalEnqueue(input);
      });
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
        enqueueSpy.mockRestore();
      }
      expect(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id)).toEqual([]);
      expect(mailbox.reactionFor(agent.id, confirmMessage.id)).toBeNull();

      const turnsBeforeRaceRelease = client.startedTurns.length;
      releaseRaceTurn?.();
      await waitFor("race busy turn to finish", () => isIdle(agent.id));
      expect(client.startedTurns.length).toBe(turnsBeforeRaceRelease);
      expect(
        client.startedTurns.some((turn) =>
          turn.text.includes(`The user reacted 🔥 to your message ${confirmMessage.id}.`),
        ),
      ).toBe(false);

      // 7. Replacing a queued reaction holds the stale delivery so drain cannot start it if the active turn ends mid-send.
      let releaseReplaceTurn: (() => void) | undefined;
      client.queueAction(
        {
          kind: "hold",
          text: "Finished replace task.",
          onHeld: (release) => {
            releaseReplaceTurn = release;
          },
        },
        { kind: "reply", text: ROUTINE_NO_UPDATE_MARKER },
      );
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Run replace task." }));
      await waitFor("replace busy turn to be held", () => releaseReplaceTurn !== undefined);

      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🙏" }));
      expect(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id)).toHaveLength(1);

      const pauseReplace = Deferred.makeUnsafe<void>();
      const replacePaused = Deferred.makeUnsafe<void>();
      const replaceSpy = vi.spyOn(mailbox, "enqueue").mockImplementation((input) => {
        if (input.reaction && input.text === "🚀") {
          return Effect.gen(function* () {
            yield* Deferred.succeed(replacePaused, undefined);
            yield* Deferred.await(pauseReplace);
            return yield* originalEnqueue(input);
          });
        }
        return originalEnqueue(input);
      });
      const turnsBeforeReplaceRelease = client.startedTurns.length;
      try {
        const replacePromise = runCauseEffect(
          agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "🚀" }),
        );
        await runCauseEffect(Deferred.await(replacePaused));
        // End the active turn while the replacement is paused: held 🙏 must NOT start!
        releaseReplaceTurn?.();
        await waitFor(
          "replace busy turn to complete while stale reaction stays held",
          async () => (await readConversation(agent.id)).activeTurnId === null,
        );
        expect(client.startedTurns.length).toBe(turnsBeforeReplaceRelease);
        await runCauseEffect(Deferred.succeed(pauseReplace, undefined));
        await replacePromise;
      } finally {
        replaceSpy.mockRestore();
      }
      await waitFor(
        "replacement reaction turn to complete",
        async () => client.startedTurns.length >= turnsBeforeReplaceRelease + 1 && (await isIdle(agent.id)),
      );
      expect(client.startedTurns.at(-1)?.text).toContain(`The user reacted 🚀 to your message ${confirmMessage.id}.`);
      expect(
        client.startedTurns.some((turn) =>
          turn.text.includes(`The user reacted 🙏 to your message ${confirmMessage.id}.`),
        ),
      ).toBe(false);

      // 8. If replacement enqueue fails, the previous reaction badge and held queued delivery both roll back cleanly.
      let releaseRollbackTurn: (() => void) | undefined;
      client.queueAction(
        {
          kind: "hold",
          text: "Finished rollback task.",
          onHeld: (release) => {
            releaseRollbackTurn = release;
          },
        },
        { kind: "reply", text: ROUTINE_NO_UPDATE_MARKER },
      );
      await runCauseEffect(agents.sendMessage({ agentId: agent.id, text: "Run rollback task." }));
      await waitFor("rollback busy turn to be held", () => releaseRollbackTurn !== undefined);

      await runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "👍" }));
      const failSpy = vi.spyOn(mailbox, "enqueue").mockImplementation((input) => {
        if (input.reaction && input.text === "👎") {
          return Effect.fail(new StoredStateFailure({ cause: new Error("simulated failure") }));
        }
        return originalEnqueue(input);
      });
      try {
        await expect(
          runCauseEffect(agents.setMessageReaction({ agentId: agent.id, messageId: confirmMessage.id, emoji: "👎" })),
        ).rejects.toThrow();
      } finally {
        failSpy.mockRestore();
      }
      expect(mailbox.reactionFor(agent.id, confirmMessage.id)).toBe("👍");
      expect(mailbox.queuedReactionDeliveryIds(agent.id, confirmMessage.id)).toHaveLength(1);

      const turnsBeforeRollbackRelease = client.startedTurns.length;
      releaseRollbackTurn?.();
      await waitFor(
        "rolled-back queued reaction to run after busy turn ends",
        async () => client.startedTurns.length >= turnsBeforeRollbackRelease + 1 && (await isIdle(agent.id)),
      );
      expect(client.startedTurns.at(-1)?.text).toContain(`The user reacted 👍 to your message ${confirmMessage.id}.`);
      expect(
        client.startedTurns.some((turn) =>
          turn.text.includes(`The user reacted 👎 to your message ${confirmMessage.id}.`),
        ),
      ).toBe(false);
    } finally {
      await runCauseEffect(agents.stop());
      database.close();
      if (previousCodexPath === undefined) delete process.env.OPENBOT_CODEX_PATH;
      else process.env.OPENBOT_CODEX_PATH = previousCodexPath;
    }
  });
});
