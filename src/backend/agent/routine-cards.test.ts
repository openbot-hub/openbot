import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  parseRoutineRunConversationEventItemType,
  routineCardMessageId,
  routineReportMessageId,
} from "@openbot/contracts/ipc";
import { afterEach, describe, expect, it } from "vitest";
import { AgentRoutineStore } from "../agent-routine-store";
import { AgentStore } from "../agent-store";
import { AgentThreadStore } from "../agent-threads/agent-thread-store";
import { runCauseEffect } from "../effect-boundary";
import { MailboxStore } from "../mailbox-store";
import { OpenBotDatabase } from "../openbot-database";
import { ConversationRuntime } from "./conversation-runtime";
import { RoutineCards } from "./routine-cards";

const roots: string[] = [];
const databases: OpenBotDatabase[] = [];

afterEach(async () => {
  for (const database of databases.splice(0)) database.close();
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

async function createHarness() {
  const root = await mkdtemp(join(tmpdir(), "openbot-routine-cards-"));
  roots.push(root);
  const userData = join(root, "user-data");
  const home = join(root, "home");
  const database = new OpenBotDatabase(userData);
  databases.push(database);
  await runCauseEffect(database.initialize());
  const store = new AgentStore(userData, home, database);
  await runCauseEffect(store.initialize());
  const agent = await runCauseEffect(
    store.createAgent({
      name: "Watcher",
      description: "Checks status on schedule.",
      avatarSeed: "watcher-seed",
      avatarHue: null,
    }),
  );
  const mailbox = new MailboxStore(userData, join(home, "OpenBot", "Shared"), database);
  await runCauseEffect(mailbox.initialize());
  const conversation = new ConversationRuntime(
    store,
    () => {},
    () => store.list(),
  );
  const routines = new AgentRoutineStore(database);
  const threads = new AgentThreadStore(database);
  const cards = new RoutineCards(store, mailbox, conversation, routines);
  return { database, store, agent, mailbox, conversation, routines, threads, cards };
}

describe("RoutineCards.reconcileTerminalCards", () => {
  it("updates stuck queued and running cards whose runs are already terminal while keeping active cards", async () => {
    const { database, agent, routines, threads, cards } = await createHarness();
    const routine = routines.create({
      agentId: agent.id,
      name: "Active check",
      instruction: "Check status.",
      active: true,
      timezone: "UTC",
      schedule: { kind: "daily", time: "09:00" },
    });
    const worker = threads.create({
      agentId: agent.id,
      origin: "agent",
      title: routine.name,
      titleSource: "auto",
      routineId: routine.id,
    });
    const side = threads.create({
      agentId: agent.id,
      origin: "user",
      title: "Side chat",
      titleSource: "auto",
    });

    const succeededRun = routines.createRun(routine, null, "test", "2026-12-24T09:00:00.000Z");
    const failedRun = routines.createRun(routine, null, "test", "2026-12-24T10:00:00.000Z");
    const sideRun = routines.createRun(routine, null, "test", "2026-12-24T11:00:00.000Z");
    const activeRun = routines.createRun(routine, null, "test", "2026-12-24T12:00:00.000Z");

    cards.start(succeededRun, worker.taskId, true, null);
    cards.start(failedRun, worker.taskId, true, null);
    cards.start(sideRun, worker.taskId, true, side.threadId);
    cards.start(activeRun, worker.taskId, true, null);

    const failedRoute = cards.route(failedRun);
    expect(failedRoute).not.toBeNull();
    if (failedRoute) cards.transition(failedRun, failedRoute, "running", null);

    const mainThreadId = database.listAgents().find((entry) => entry.id === agent.id)?.threadId;
    expect(mainThreadId).toBeTruthy();
    if (mainThreadId) {
      database.persistConversationChanges({
        agentId: agent.id,
        threadId: mainThreadId,
        activeTurnId: null,
        changedMessages: [
          {
            id: routineReportMessageId(succeededRun.id),
            author: "assistant",
            source: "assistant",
            text: "All checks passed.",
            createdAt: "2026-12-24T09:01:00.000Z",
            status: "completed",
            replyToMessageId: routineCardMessageId(succeededRun.id),
          },
        ],
        eventType: "routine.report",
      });
    }

    routines.updateRunStatus(succeededRun.id, "succeeded", null);
    routines.updateRunStatus(failedRun.id, "failed", "Provider error");
    routines.updateRunStatus(sideRun.id, "cancelled", null);

    expect(cards.reconcileTerminalCards()).toBe(3);
    expect(cards.reconcileTerminalCards()).toBe(0);

    const mainMessages = database.readConversation(agent.id, mainThreadId ?? null).messages;
    const succeededCard = mainMessages.find((message) => message.id === routineCardMessageId(succeededRun.id));
    const failedCard = mainMessages.find((message) => message.id === routineCardMessageId(failedRun.id));
    const activeCard = mainMessages.find((message) => message.id === routineCardMessageId(activeRun.id));
    expect(parseRoutineRunConversationEventItemType(succeededCard?.itemType)?.status).toBe("succeeded");
    expect(parseRoutineRunConversationEventItemType(failedCard?.itemType)?.status).toBe("failed");
    expect(activeCard?.itemType).toBe("routine");

    const sideMessages = database.readConversation(agent.id, side.threadId).messages;
    const sideCard = sideMessages.find((message) => message.id === routineCardMessageId(sideRun.id));
    expect(parseRoutineRunConversationEventItemType(sideCard?.itemType)?.status).toBe("cancelled");
  });
});
