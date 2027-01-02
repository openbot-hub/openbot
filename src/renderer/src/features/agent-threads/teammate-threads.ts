import type { AgentMessage } from "@openbot/ui/data";
import type { TeammateThreads } from "../../teammate-thread-results";
import type { AgentTasks } from "../agent-tasks/agent-tasks-state";
import { createMissingThreadListLoading } from "../agents/agent-thread-attention";
import type { ConversationThreads } from "../conversation/conversation-types";
import type { AgentThreadTabsState } from "./agent-thread-tabs";
import { type ThreadWaits, taskWaitsFor } from "./conversation-threads";

export function teammateThreads(input: {
  tasks: AgentTasks;
  tabs: AgentThreadTabsState;
  waits: ThreadWaits;
  threads: (agentId: string) => ConversationThreads | undefined;
}): TeammateThreads {
  const { tasks, tabs, waits, threads } = input;
  return {
    task: (agentId, taskId) => tasks.snapshot(agentId)?.tasks.find((task) => task.id === taskId),
    waitsFor: (task) => taskWaitsFor(task, waits),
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
  createMissingThreadListLoading({
    tasks: input.tasks,
    agentIds: () =>
      input.messages().flatMap(({ exchange }) => {
        if (exchange?.direction !== "outgoing" || !exchange.recipientThread) return [];
        return exchange.deliveries
          .filter(({ status }) => OPEN_REQUEST_STATUSES.has(status))
          .map(({ recipientAgentId }) => recipientAgentId);
      }),
  });
}
