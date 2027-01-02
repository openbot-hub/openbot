import {
  AGENT_EXCHANGE_ITEM_TYPE,
  type AgentTask,
  type ConversationMessage,
  isQueuedAgentReply,
  type QueueDelivery,
  type QueueSnapshot,
} from "@openbot/contracts/ipc";
import type { AgentMessage } from "@openbot/ui/data";
import type { SidebarWaitReason } from "@openbot/ui/features/sidebar/sidebar-types";
import type { ConversationThreads } from "./features/conversation/conversation-types";

export interface TeammateThreads {
  task: (agentId: string, taskId: string) => AgentTask | undefined;
  waitsFor: (task: AgentTask) => SidebarWaitReason | undefined;
  threads: (agentId: string) => ConversationThreads | undefined;
  loaded: (agentId: string) => boolean;
  hold: (agentId: string, taskId: string) => () => void;
}

export function teammateThreadResults(
  taskId: string,
  leadId: string,
  messages: readonly AgentMessage[],
  queue: QueueSnapshot | undefined,
): ConversationMessage[] {
  const answered = new Map<string, string>();
  for (const { exchange } of messages) {
    const delivery = exchange?.deliveries[0];
    if (exchange?.direction !== "outgoing" || exchange.recipientThread?.taskId !== taskId || !delivery) continue;
    if (!endedWithoutResult(delivery.status)) answered.set(exchange.messageId, delivery.recipientAgentId);
  }
  const sent = (
    message: Pick<ConversationMessage, "id" | "text" | "attachments" | "createdAt" | "sentAt">,
    requestId: string,
    teammateId: string,
  ): ConversationMessage => ({
    id: `sent-${message.id}`,
    author: "system",
    source: "system",
    text: message.text,
    attachments: message.attachments,
    createdAt: message.createdAt,
    ...(message.sentAt === undefined ? {} : { sentAt: message.sentAt }),
    status: "completed",
    itemType: AGENT_EXCHANGE_ITEM_TYPE,
    exchange: {
      direction: "outgoing",
      messageId: message.id,
      senderAgentId: teammateId,
      recipientAgentIds: [leadId],
      replyToMessageId: requestId,
      expectsReply: false,
      deliveries: [{ id: message.id, recipientAgentId: leadId, status: "completed", position: null, error: null }],
    },
  });
  const received = messages.flatMap(({ id, body, attachments, exchange, actionMarker, createdAt, sentAt }) => {
    const requestId = exchange?.direction === "incoming" ? exchange.replyToMessageId : null;
    const teammateId = requestId ? answered.get(requestId) : undefined;
    if (!requestId || !teammateId || exchange?.senderAgentId !== teammateId || actionMarker?.kind !== "agent-message")
      return [];
    const order = createdAt ?? actionMarker.timestamp;
    return [sent({ id, text: body, attachments, createdAt: order, sentAt }, requestId, teammateId)];
  });
  const queued = (queue?.deliveries ?? []).flatMap((delivery) => {
    const requestId = isQueuedAgentReply(delivery) ? delivery.replyToMessageId : null;
    const teammateId = requestId ? answered.get(requestId) : undefined;
    if (!requestId || !teammateId || received.some((message) => message.id === `sent-${delivery.id}`)) return [];
    return [sent(delivery, requestId, teammateId)];
  });
  return [...received, ...queued];
}

export function withThreadResults(
  thread: readonly ConversationMessage[],
  results: readonly ConversationMessage[],
  unloaded: { older: boolean; newer: boolean },
): ConversationMessage[] {
  const shown = [...thread];
  const first = thread[0];
  const last = thread.at(-1);
  for (const result of results) {
    if (unloaded.older && first && result.createdAt < first.createdAt) continue;
    if (unloaded.newer && last && result.createdAt > last.createdAt) continue;
    const text = result.text.trim();
    const written = thread.some((message) => message.author === "assistant" && message.text.includes(text));
    if (written && !result.attachments?.length) continue;
    const next = shown.findIndex((message) => message.createdAt > result.createdAt);
    shown.splice(next < 0 ? shown.length : next, 0, result);
  }
  return shown;
}

export function endedWithoutResult(status: QueueDelivery["status"]): boolean {
  return status === "failed" || stoppedDelivery(status);
}

function stoppedDelivery(status: QueueDelivery["status"]): boolean {
  return status === "interrupted" || status === "cancelled";
}
