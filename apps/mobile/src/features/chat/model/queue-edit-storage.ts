import { RELEASED_MESSAGE_ATTACHMENTS } from "@openbot/contracts/team-protocol/message-attachments-v1";
import * as SecureStore from "expo-secure-store";
import { decodeQueueEditDraft, type QueueEditDraft } from "./queue-edit-draft";

const EMPTY = "";

const largeKey = (key: string) => `${key}.large`;

function isLarge({ delivery, keepAttachmentIds, addedAttachments }: QueueEditDraft): boolean {
  return (
    Math.max(delivery.attachments.length, keepAttachmentIds.length + addedAttachments.length) >
    RELEASED_MESSAGE_ATTACHMENTS
  );
}

export function readQueueEdit(key: string): QueueEditDraft | null {
  return decodeQueueEditDraft(SecureStore.getItem(largeKey(key)) || SecureStore.getItem(key));
}

export function saveQueueEdit(key: string, edit: QueueEditDraft): void {
  const [used, other] = isLarge(edit) ? [largeKey(key), key] : [key, largeKey(key)];
  SecureStore.setItem(used, JSON.stringify(edit));
  if (SecureStore.getItem(other)) SecureStore.setItem(other, EMPTY);
}

export async function deleteQueueEdit(key: string): Promise<void> {
  await SecureStore.deleteItemAsync(key);
  await SecureStore.deleteItemAsync(largeKey(key));
}
