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

export interface QueueEditStoreBackend {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
}

export function createQueueEditStorage(backend: QueueEditStoreBackend) {
  const cache = new Map<string, QueueEditDraft | null>();
  const pendingReads = new Map<string, Promise<QueueEditDraft | null>>();
  const writes = new Map<string, Promise<void>>();
  let generation = 0;

  function enqueueWrite(key: string, work: () => Promise<void>): Promise<void> {
    const previous = writes.get(key) ?? Promise.resolve();
    const next = previous.catch(() => undefined).then(work);
    const tail = next.catch(() => undefined);
    writes.set(key, tail);
    void tail.then(() => {
      if (writes.get(key) === tail) writes.delete(key);
    });
    return next;
  }

  return {
    peek(key: string): QueueEditDraft | null | undefined {
      return cache.has(key) ? (cache.get(key) ?? null) : undefined;
    },
    read(key: string): Promise<QueueEditDraft | null> {
      if (cache.has(key)) return Promise.resolve(cache.get(key) ?? null);
      const inFlight = pendingReads.get(key);
      if (inFlight) return inFlight;
      const started = generation;
      const load = (async () => {
        const [large, small] = await Promise.all([backend.getItemAsync(largeKey(key)), backend.getItemAsync(key)]);
        const draft = decodeQueueEditDraft(large || small);
        if (generation === started && !cache.has(key)) cache.set(key, draft);
        return cache.has(key) ? (cache.get(key) ?? null) : draft;
      })().finally(() => {
        if (pendingReads.get(key) === load) pendingReads.delete(key);
      });
      pendingReads.set(key, load);
      return load;
    },
    save(key: string, edit: QueueEditDraft): Promise<void> {
      cache.set(key, edit);
      return enqueueWrite(key, async () => {
        const [used, other] = isLarge(edit) ? [largeKey(key), key] : [key, largeKey(key)];
        await backend.setItemAsync(used, JSON.stringify(edit));
        if (await backend.getItemAsync(other)) await backend.setItemAsync(other, EMPTY);
      });
    },
    remove(key: string): Promise<void> {
      cache.set(key, null);
      return enqueueWrite(key, async () => {
        await Promise.all([backend.deleteItemAsync(key), backend.deleteItemAsync(largeKey(key))]);
      });
    },
    clearCache(): void {
      generation += 1;
      cache.clear();
      pendingReads.clear();
    },
  };
}

const sharedStorage = createQueueEditStorage({
  getItemAsync: (key) => SecureStore.getItemAsync(key),
  setItemAsync: (key, value) => SecureStore.setItemAsync(key, value),
  deleteItemAsync: (key) => SecureStore.deleteItemAsync(key),
});

export function peekQueueEdit(key: string): QueueEditDraft | null | undefined {
  return sharedStorage.peek(key);
}

export function readQueueEditAsync(key: string): Promise<QueueEditDraft | null> {
  return sharedStorage.read(key);
}

export function saveQueueEdit(key: string, edit: QueueEditDraft): Promise<void> {
  return sharedStorage.save(key, edit);
}

export function deleteQueueEdit(key: string): Promise<void> {
  return sharedStorage.remove(key);
}

export function clearQueueEditCache(): void {
  sharedStorage.clearCache();
}
