import type { ConversationMessage, QueueDelivery } from "@openbot/contracts/ipc";
import type { ChatBubbleMessage } from "./chat-messages";
import type { OutboxMessage } from "./outbox";
import { awaitsSteerAnswer } from "./queue-edit-draft";

type SentMessagePlace = "chat" | "pending-card" | "hidden";

export interface SentMessageQueue {
  deliveries: readonly QueueDelivery[] | undefined;
  loaded: boolean;
}

export function sentDelivery(
  message: Pick<OutboxMessage, "messageId">,
  { deliveries }: SentMessageQueue,
): QueueDelivery | undefined {
  return message.messageId === null ? undefined : deliveries?.find((item) => item.id === message.messageId);
}

export function keptOutOfChat(delivery: QueueDelivery): boolean {
  return (
    awaitsSteerAnswer(delivery) ||
    ((delivery.status === "queued" || delivery.status === "cancelled") && delivery.sender.kind !== "routine")
  );
}

export function sentMessagePlace(
  message: Pick<OutboxMessage, "messageId" | "queue">,
  queue: SentMessageQueue,
  sentToQueue: boolean,
): SentMessagePlace {
  const delivery = sentDelivery(message, queue);
  if (delivery) return keptOutOfChat(delivery) ? "hidden" : "chat";
  if (message.queue === "waiting") return queue.loaded ? "hidden" : "pending-card";
  return sentToQueue ? "pending-card" : "chat";
}

export function queueStep(
  message: Pick<OutboxMessage, "messageId" | "queue">,
  queue: SentMessageQueue,
): OutboxMessage["queue"] {
  const delivery = sentDelivery(message, queue);
  if (!delivery || delivery.status === "cancelled") return message.queue;
  if (keptOutOfChat(delivery)) return "waiting";
  return message.queue === "waiting" ? "left" : message.queue;
}

export function removedFromQueue(message: Pick<OutboxMessage, "messageId" | "queue">, queue: SentMessageQueue) {
  const delivery = sentDelivery(message, queue);
  if (delivery) return delivery.status === "cancelled";
  return message.queue === "waiting" && queue.loaded;
}

export function chatStartsAfterMessage(rows: readonly ConversationMessage[], delivery: QueueDelivery): boolean {
  const sentAt = Date.parse(delivery.createdAt);
  return (
    !rows.some((row) => row.id === delivery.id) &&
    rows.some((row) => row.status !== "streaming" && Date.parse(row.createdAt) > sentAt)
  );
}

export function sentMessageRow(
  row: ChatBubbleMessage,
  message: Pick<OutboxMessage, "text" | "files">,
  delivery: QueueDelivery | undefined,
): ChatBubbleMessage {
  if (!delivery || (delivery.text === message.text && delivery.attachments.length === message.files.length)) return row;
  return { ...row, body: delivery.text, attachments: delivery.attachments };
}
