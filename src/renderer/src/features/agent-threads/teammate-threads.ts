import type { AgentMessage } from "@openbot/ui/data";
import { createEffect } from "solid-js";
import type { TeammateThreads } from "../../awaiting-replies";
import type { AgentTasks } from "../agent-tasks/agent-tasks-state";
import type { ConversationThreads } from "../conversation/conversation-types";
import type { AgentThreadTabsState } from "./agent-thread-tabs";
import { type ThreadWaits, taskWaitsFor } from "./conversation-threads";

export function teammateThreads(input: {
  tasks: AgentTasks;
  tabs: AgentThreadTabsState;
  waits: ThreadWaits;
  canChat: (agentId: string) => boolean;
  threads: (agentId: string) => ConversationThreads | undefined;
}): TeammateThreads {
  const { tasks, tabs, waits, canChat, threads } = input;
  return {
    task: (agentId, taskId) => tasks.snapshot(agentId)?.tasks.find((task) => task.id === taskId),
    waitsFor: (task) => taskWaitsFor(task, waits),
    canStop: canChat,
    stop: (agentId, taskId) => void tasks.stopTask(agentId, taskId),
    threads,
    loaded: (agentId) => tasks.snapshot(agentId) !== undefined,
    hold: tabs.hold,
  };
}

const OPEN_REQUEST_STATUSES: ReadonlySet<string> = new Set(["queued", "starting", "running"]);

export function createTeammateThreadLoading(input: {
  tasks: () => AgentTasks | undefined;
  messages: () => readonly AgentMessage[];
}): void {
  const requested = new Set<string>();
  createEffect(
    () => {
      const tasks = input.tasks();
      if (!tasks?.available()) return;
      const agentIds = new Set<string>();
      for (const { exchange } of input.messages()) {
        if (exchange?.direction !== "outgoing" || !exchange.recipientThread) continue;
        for (const { recipientAgentId, status } of exchange.deliveries)
          if (OPEN_REQUEST_STATUSES.has(status) && !tasks.snapshot(recipientAgentId)) agentIds.add(recipientAgentId);
      }
      return { tasks, agentIds };
    },
    (pending) => {
      if (!pending) return;
      for (const agentId of pending.agentIds) {
        if (requested.has(agentId)) continue;
        requested.add(agentId);
        void pending.tasks.loadTasks(agentId).finally(() => requested.delete(agentId));
      }
    },
  );
}
