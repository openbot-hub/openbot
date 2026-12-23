import { withCurrentAgentNames } from "@openbot/contracts/chat-tag-references";
import {
  type AgentTask,
  type ChannelTask,
  isQueuedAgentReply,
  type QueueDelivery,
  type QueueSnapshot,
} from "@openbot/contracts/ipc";
import { markdownPreviewSource, markdownPreviewText } from "@openbot/contracts/markdown-preview-text";
import type { AgentMessage, AgentProfile } from "@openbot/ui/data";
import {
  type AwaitingReplyItem,
  type AwaitingReplyState,
  awaitingReplyEnded,
} from "@openbot/ui/features/conversation/AwaitingReplies";
import { localizeTeammateReply } from "@openbot/ui/features/conversation/teammate-reply-labels";
import type { SidebarAgentWait } from "@openbot/ui/features/sidebar/sidebar-agent-states";
import type { SidebarWaitReason } from "@openbot/ui/features/sidebar/sidebar-types";
import { currentText } from "@openbot/ui/text";

const PREVIEW_LIMIT = 160;

export interface AgentAwaitingInput {
  messages: readonly AgentMessage[];
  queue: QueueSnapshot | undefined;
  agents: readonly AgentProfile[];
  self: AgentProfile | undefined;
  waits?: Record<string, SidebarAgentWait> | undefined;
  teammateThreads?: TeammateThreads | undefined;
}

export interface TeammateThreads {
  task: (agentId: string, taskId: string) => AgentTask | undefined;
  waitsFor: (task: AgentTask) => SidebarWaitReason | undefined;
  canStop: (agentId: string) => boolean;
  stop: (agentId: string, taskId: string) => void;
}

export function agentAwaitingReplies(input: AgentAwaitingInput): AwaitingReplyItem[] {
  const { t } = currentText();
  const replies = (input.queue?.deliveries ?? []).filter(isQueuedAgentReply);
  const readsNext = input.self ? t("chat.awaiting.readsNext", { name: input.self.name }) : undefined;
  const rowFor = (agentId: string, state: AwaitingReplyState, id: string, reply?: QueueDelivery): AwaitingReplyItem => {
    const agent = input.agents.find((candidate) => candidate.id === agentId);
    return {
      id,
      agent,
      name: agent?.name ?? t("chat.activity.agentFallback"),
      state,
      ...(reply
        ? {
            preview: previewText(replyResult(reply.text), input.agents),
            result: localizeTeammateReply(reply.text, t),
            detail: readsNext,
            deliveryId: reply.id,
          }
        : {}),
    };
  };
  const lastUserIndex = input.messages.findLastIndex((message) => message.author === "you");
  const lastRequestIndex = lastRequestIndexByRecipient(input.messages);
  const lastThreadIndex = lastRequestIndexByThread(input.messages);
  const threadRow = (row: AwaitingReplyItem, agentId: string, thread: { taskId: string; title: string }) => {
    const task = input.teammateThreads?.task(agentId, thread.taskId);
    const reason = task && !awaitingReplyEnded(row.state) ? input.teammateThreads?.waitsFor(task) : undefined;
    const running = row.state === "working" && task !== undefined && input.teammateThreads?.canStop(agentId) === true;
    return {
      ...row,
      thread: { taskId: thread.taskId, title: task?.title ?? thread.title },
      ...(row.state === "working" && task?.progress ? { preview: task.progress } : {}),
      ...(reason ? { wait: { kind: "waiting" as const, reason, detail: null } } : {}),
      ...(running ? { stoppable: true } : {}),
    };
  };
  const threadResult = (exchangeId: string, agentId: string) =>
    input.messages.findLast(
      ({ exchange }) =>
        exchange?.direction === "incoming" &&
        exchange.senderAgentId === agentId &&
        exchange.replyToMessageId === exchangeId,
    );
  const rows: AwaitingReplyItem[] = [];
  const waitHolders = new Map<string, AwaitingReplyItem>();
  const shownReplies = new Set<string>();
  input.messages.forEach((message, index) => {
    const exchange = message.exchange;
    if (exchange?.direction !== "outgoing" || exchange.expectsReply === false) return;
    const firstRow = rows.length;
    for (const delivery of exchange.deliveries) {
      const reply = replies.find(
        (candidate) =>
          candidate.replyToMessageId === exchange.messageId &&
          candidate.sender.kind === "agent" &&
          candidate.sender.agentId === delivery.recipientAgentId,
      );
      const id = `${exchange.messageId}:${delivery.recipientAgentId}`;
      const thread = exchange.recipientThread;
      if (reply) {
        shownReplies.add(reply.id);
        if (!thread || !stoppedDelivery(delivery.status)) {
          const row = rowFor(delivery.recipientAgentId, "replied", id, reply);
          rows.push(thread ? threadRow(row, delivery.recipientAgentId, thread) : row);
          continue;
        }
      }
      if (thread) {
        const stopped = stoppedDelivery(delivery.status);
        const result = stopped ? undefined : threadResult(exchange.messageId, delivery.recipientAgentId);
        const threadState = result ? "replied" : stopped ? "stopped" : deliveryState(delivery.status);
        const replaced = index < lastUserIndex || index < (lastThreadIndex.get(thread.taskId) ?? index);
        if (!threadState || (awaitingReplyEnded(threadState) && replaced)) continue;
        const row = rowFor(delivery.recipientAgentId, threadState, id);
        rows.push(
          threadRow(
            {
              ...row,
              ...(result
                ? {
                    preview: previewText(replyResult(result.body), input.agents),
                    result: localizeTeammateReply(result.body, t),
                  }
                : {}),
              ...(threadState === "asked" && row.agent ? { deliveryId: delivery.id } : { stoppable: false }),
            },
            delivery.recipientAgentId,
            thread,
          ),
        );
        continue;
      }
      const state = deliveryState(delivery.status);
      const superseded = index < lastUserIndex || index < (lastRequestIndex.get(delivery.recipientAgentId) ?? index);
      if (!state || (awaitingReplyEnded(state) && superseded)) continue;
      const row = rowFor(delivery.recipientAgentId, state, id);
      const stoppable = state === "asked" && row.agent !== undefined;
      const openRow: AwaitingReplyItem = {
        ...row,
        ...(stoppable ? { deliveryId: delivery.id } : { stoppable: false }),
      };
      rows.push(openRow);
      if (!awaitingReplyEnded(state)) claimWait(waitHolders, delivery.recipientAgentId, openRow);
    }
    const exchangeRows = rows.slice(firstRow);
    if (exchangeRows.some((row) => row.state === "asked" || row.state === "working")) {
      for (const row of exchangeRows) delete row.detail;
    }
  });
  attachWaits(waitHolders, input.waits);
  rows.push(...channelRequestRows(input.queue, null, input.agents));
  for (const reply of replies) {
    if (shownReplies.has(reply.id) || reply.sender.kind !== "agent") continue;
    rows.push(rowFor(reply.sender.agentId, "replied", reply.id, reply));
  }
  return rows;
}

function channelRequestRows(
  queue: QueueSnapshot | undefined,
  taskId: string | null,
  agents: readonly AgentProfile[],
): AwaitingReplyItem[] {
  return (queue?.channelRequests ?? []).flatMap((request) => {
    if (request.taskId !== taskId) return [];
    const workers = request.agentIds.flatMap((id) => agents.find((agent) => agent.id === id)?.name ?? []);
    return [
      {
        id: request.id,
        name: request.channelName,
        state: request.state,
        channelId: request.channelId,
        stoppable: false,
        ...(workers.length ? { preview: workers.join(", ") } : {}),
      },
    ];
  });
}

export function threadAwaitingReplies(
  task: AgentTask | null | undefined,
  agents: readonly AgentProfile[],
  waits: Record<string, SidebarAgentWait> | undefined,
  queue: QueueSnapshot | undefined,
): AwaitingReplyItem[] {
  const { t } = currentText();
  const waitHolders = new Map<string, AwaitingReplyItem>();
  const rows = (task?.awaitedReplies ?? []).map(({ messageId, recipientAgentId, status }) => {
    const agent = agents.find((candidate) => candidate.id === recipientAgentId);
    const row: AwaitingReplyItem = {
      id: `${messageId}:${recipientAgentId}`,
      agent,
      name: agent?.name ?? t("chat.activity.agentFallback"),
      state: deliveryState(status) ?? "working",
    };
    claimWait(waitHolders, recipientAgentId, row);
    return row;
  });
  attachWaits(waitHolders, waits);
  if (task && queue?.agentId === task.agentId) rows.push(...channelRequestRows(queue, task.id, agents));
  return rows;
}

function claimWait(holders: Map<string, AwaitingReplyItem>, agentId: string, row: AwaitingReplyItem): void {
  const held = holders.get(agentId);
  if (!held || row.state === "working" || held.state !== "working") holders.set(agentId, row);
}

function attachWaits(
  holders: ReadonlyMap<string, AwaitingReplyItem>,
  waits: Record<string, SidebarAgentWait> | undefined,
): void {
  for (const [agentId, row] of holders) {
    const wait = waits?.[agentId];
    if (wait) row.wait = wait;
  }
}

function lastRequestIndexByRecipient(messages: readonly AgentMessage[]): Map<string, number> {
  const last = new Map<string, number>();
  messages.forEach((message, index) => {
    const exchange = message.exchange;
    if (exchange?.direction !== "outgoing" || exchange.expectsReply === false) return;
    for (const delivery of exchange.deliveries) last.set(delivery.recipientAgentId, index);
  });
  return last;
}

function lastRequestIndexByThread(messages: readonly AgentMessage[]): Map<string, number> {
  const last = new Map<string, number>();
  messages.forEach(({ exchange }, index) => {
    if (exchange?.direction === "outgoing" && exchange.recipientThread)
      last.set(exchange.recipientThread.taskId, index);
  });
  return last;
}

function stoppedDelivery(status: QueueDelivery["status"]): boolean {
  return status === "interrupted" || status === "cancelled";
}

function deliveryState(status: QueueDelivery["status"]): Exclude<AwaitingReplyState, "replied"> | null {
  if (status === "queued") return "asked";
  if (status === "starting" || status === "running") return "working";
  if (status === "cancelled") return "stopped";
  if (status === "failed" || status === "interrupted") return "failed";
  return null;
}

export interface ChannelAwaitingInput {
  tasks: readonly ChannelTask[];
  agents: readonly AgentProfile[];
  name: (agentId: string | null) => string;
}

export function channelAwaitingReplies(input: ChannelAwaitingInput): AwaitingReplyItem[] {
  const { t } = currentText();
  const waiting = new Map(input.tasks.filter((task) => task.state === "waiting").map((task) => [task.id, task]));
  return input.tasks.flatMap((task) => {
    const parent = task.parentTaskId ? waiting.get(task.parentTaskId) : undefined;
    if (!parent) return [];
    const state = channelTaskState(task.state);
    const finished = state === "replied" || state === "failed";
    if (!state || (finished && parent.seenDependencies?.includes(task.id))) return [];
    return [
      {
        id: task.id,
        agent: input.agents.find((candidate) => candidate.id === task.ownerAgentId),
        name: input.name(task.ownerAgentId),
        state,
        preview: previewText(task.instruction, input.agents),
        ...(state === "replied" && parent.ownerAgentId
          ? { detail: t("chat.awaiting.readsNext", { name: input.name(parent.ownerAgentId) }) }
          : {}),
      },
    ];
  });
}

function channelTaskState(state: ChannelTask["state"]): Exclude<AwaitingReplyState, "stopped"> | null {
  if (state === "paused") return null;
  if (state === "queued") return "asked";
  if (state === "running" || state === "waiting") return "working";
  if (state === "completed") return "replied";
  return "failed";
}

function replyResult(text: string): string {
  const result = /^\s*Result:[ \t]*(.*?)(?=^\s*Evidence:|(?![\s\S]))/imsu.exec(text)?.[1]?.trim();
  return result || text;
}

function previewText(text: string, agents: readonly AgentProfile[]): string {
  const current = withCurrentAgentNames(text, (agentId) => agents.find((agent) => agent.id === agentId)?.name);
  return markdownPreviewText(markdownPreviewSource(current)).slice(0, PREVIEW_LIMIT);
}
