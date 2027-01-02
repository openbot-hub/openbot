import { agentSteersTurns } from "@openbot/contracts/agent-providers";
import { type AgentTask, routineRunsTurn } from "@openbot/contracts/ipc";
import type { AgentMessage } from "@openbot/ui/data";
import {
  type AgentTaskCardData,
  type AgentTaskRow,
  type ChatAgentTasks,
  createAgentTaskCards,
} from "@openbot/ui/features/conversation/AgentTaskCards";
import { rowMessageIds } from "@openbot/ui/features/conversation/chat-grouping";
import { type Accessor, createMemo } from "solid-js";
import { type AgentTaskCardsSource, agentTaskCards } from "../../agent-task-cards";
import { ACTIVITY_GROUP_ENTRY_SUFFIX } from "./activity-group-timeline";
import type { ConversationProps } from "./conversation-types";

const CARDLESS_KINDS: ReadonlySet<AgentMessage["kind"]> = new Set<AgentMessage["kind"]>([
  "thinking",
  "plan",
  "subagents",
  "memory-changes",
  "near-payment",
]);

interface ConversationAgentTasksDeps {
  props: ConversationProps;
  messages: Accessor<readonly AgentMessage[]>;
  rows: Accessor<readonly AgentMessage[]>;
  thread?: Accessor<AgentTask | undefined>;
  openWaitingAgent: (agentId: string) => void;
  toggleTeammateThread: (agentId: string, taskId: string) => void;
  shownTeammateThread: Accessor<{ taskId: string } | null>;
}

function taskAnchorIds(row: AgentMessage | undefined): readonly string[] {
  if (!row) return [];
  if (row.actionMarker) {
    if (row.actionMarker.kind === "activity-group" && row.actionMarker.expanded) return [];
    return rowMessageIds(row).map((id) => id.replace(ACTIVITY_GROUP_ENTRY_SUFFIX, ""));
  }
  return CARDLESS_KINDS.has(row.kind) || row.meetTranscript || row.questionPrompt || row.uiBlock ? [] : [row.id];
}

export function createConversationAgentTasks(deps: ConversationAgentTasksDeps): ChatAgentTasks {
  const { props } = deps;
  const drawn = createMemo((): ReadonlySet<string> => new Set(deps.rows().flatMap(taskAnchorIds)), {
    equals: (left, right) => left.size === right.size && [...left].every((id) => right.has(id)),
  });
  const agents = () => props.namedAgents ?? props.agents;
  const rowHomes: AgentTaskCardsSource["rowHomes"] = new Map();
  const answersOnTheWay: AgentTaskCardsSource["answersOnTheWay"] = new Map();
  const followUps: AgentTaskCardsSource["followUps"] = new Map();
  const askedAfter: AgentTaskCardsSource["askedAfter"] = new Map();
  const cards = createMemo((previous: readonly AgentTaskCardData[] | undefined) =>
    agentTaskCards({
      messages: deps.messages(),
      drawn: drawn(),
      queue: deps.thread || props.queue?.agentId === props.agent?.id ? props.queue : undefined,
      agents: agents(),
      waits: props.agentWaits,
      teammateThreads: props.teammateThreads,
      thread: deps.thread?.(),
      previous: previous ?? [],
      rowHomes,
      answersOnTheWay,
      followUps,
      askedAfter,
    }),
  );
  const tasks = createAgentTaskCards({
    cards,
    agents,
    selected: (row) => row.thread !== undefined && deps.shownTeammateThread()?.taskId === row.thread.taskId,
    onOpen: (row) => openAgentTask(row, deps),
    onSteer: () => {
      if (deps.thread || !props.activeTurnId || (props.agent && !agentSteersTurns(props.agent, props.modelOptions)))
        return undefined;
      return routineRunsTurn(props.queue?.deliveries, props.activeTurnId) ? undefined : props.onSteerQueuedMessage;
    },
  });
  return { ...tasks, rowCardIds: (row) => taskAnchorIds(row).filter((messageId) => tasks.cardIds().has(messageId)) };
}

function openAgentTask(
  { agentId, channel, thread, wait }: AgentTaskRow,
  deps: Pick<ConversationAgentTasksDeps, "props" | "openWaitingAgent" | "toggleTeammateThread">,
): (() => void) | undefined {
  const { props } = deps;
  if (channel) {
    const open = props.onOpenChannel;
    return open && (() => open(channel.id));
  }
  if (!agentId || props.canOpenAgent?.(agentId) === false) return undefined;
  if (!thread) return () => deps.openWaitingAgent(agentId);
  return props.teammateThreads && !wait
    ? () => deps.toggleTeammateThread(agentId, thread.taskId)
    : () => props.onSelectAgent(agentId, thread.taskId);
}
