import type { TeammateThreads } from "../../awaiting-replies";
import type { AgentTasks } from "../agent-tasks/agent-tasks-state";
import { type ThreadWaits, taskWaitsFor } from "./conversation-threads";

export function teammateThreads(
  tasks: AgentTasks,
  waits: ThreadWaits,
  canChat: (agentId: string) => boolean,
): TeammateThreads {
  return {
    task: (agentId, taskId) => tasks.snapshot(agentId)?.tasks.find((task) => task.id === taskId),
    waitsFor: (task) => taskWaitsFor(task, waits),
    canStop: canChat,
    stop: (agentId, taskId) => void tasks.stopTask(agentId, taskId),
  };
}
