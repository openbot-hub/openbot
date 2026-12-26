import { type ConversationPage, type ConversationPageInfo, keepsEarlierMessages } from "@openbot/contracts/ipc";

export type ConversationPageMerge = "replace" | "older" | "latest";

export interface LoadedPageInfo extends ConversationPageInfo {
  overlapCursor?: string | null;
}

export function olderPageCursor(info: LoadedPageInfo | undefined): string | null {
  return info?.olderCursor ?? info?.overlapCursor ?? null;
}

export function trimmedPageInfo(info: LoadedPageInfo | undefined, removed: number): LoadedPageInfo {
  const olderCount = info?.hasOlder === false ? 0 : info?.olderCount;
  return {
    hasOlder: true,
    olderCursor: null,
    ...(olderCount === undefined ? {} : { olderCount: olderCount + removed }),
  };
}

export function rejoinedPageInfo(
  loaded: readonly { id: string }[],
  info: LoadedPageInfo | undefined,
  page: { messages: readonly { id: string }[]; pageInfo: ConversationPageInfo },
): LoadedPageInfo | undefined {
  if (!info || !keepsEarlierMessages(loaded, info, page.messages[0], page.pageInfo)) return undefined;
  if (olderPageCursor(info)) return info;
  const { olderCursor: overlapCursor, oldestAt } = page.pageInfo;
  return { ...info, overlapCursor, ...(oldestAt ? { oldestAt } : {}) };
}

export function olderPageInfo(
  loaded: readonly { id: string }[],
  info: LoadedPageInfo | undefined,
  page: { messages: readonly { id: string }[]; pageInfo: ConversationPageInfo },
): LoadedPageInfo {
  const start = loaded.findIndex((message) => message.id === page.messages[0]?.id);
  if (start <= 0) return page.pageInfo;
  const { olderCursor: overlapCursor, olderCount, oldestAt } = page.pageInfo;
  const kept = info ?? { hasOlder: true, ...(olderCount === undefined ? {} : { olderCount: olderCount - start }) };
  return { ...kept, olderCursor: null, overlapCursor, ...(oldestAt ? { oldestAt } : {}) };
}

export function mergeConversationPage<Message extends { id: string }>(
  loaded: readonly Message[],
  page: readonly Message[],
  merge: ConversationPageMerge,
): Message[] {
  if (merge === "replace") return [...page];
  const pageIds = new Set(page.map((message) => message.id));
  if (merge === "latest") {
    const firstShared = loaded.findIndex((message) => pageIds.has(message.id));
    if (firstShared !== -1) return [...loaded.slice(0, firstShared), ...page];
  }
  const kept = loaded.filter((message) => !pageIds.has(message.id));
  if (merge === "latest") return [...kept, ...page];
  const earlier = Math.max(
    0,
    loaded.findIndex((message) => message.id === page[0]?.id),
  );
  return [...kept.slice(0, earlier), ...page, ...kept.slice(earlier)];
}

export function missingReplyOriginals(page: Pick<ConversationPage, "messages" | "references">): Record<string, true> {
  const pageIds = new Set(page.messages.map((message) => message.id));
  const missing: Record<string, true> = {};
  for (const { replyToMessageId } of page.messages) {
    if (replyToMessageId && !pageIds.has(replyToMessageId) && !(replyToMessageId in page.references)) {
      missing[replyToMessageId] = true;
    }
  }
  return missing;
}

export function mergeReplyOriginals<Message>(
  page: ConversationPage,
  incoming: Record<string, Message>,
  previous?: { references?: Record<string, Message> | undefined; missingReferences?: Record<string, true> | undefined },
) {
  const absent = missingReplyOriginals(page);
  const references = { ...previous?.references, ...incoming };
  const missingReferences = { ...previous?.missingReferences, ...absent };
  for (const id of Object.keys(absent)) delete references[id];
  for (const id of Object.keys(incoming)) delete missingReferences[id];
  for (const message of page.messages) delete missingReferences[message.id];
  return { references, missingReferences };
}

export function windowedSnapshotMessages<Message extends { id: string }>(
  loaded: readonly Message[],
  snapshot: readonly Message[],
  window: { mode: "latest" | "around"; capped: boolean },
): Message[] {
  if (!window.capped) return [...snapshot];
  const snapshotIds = new Set(snapshot.map((message) => message.id));
  const firstShared = loaded.findIndex((message) => snapshotIds.has(message.id));
  if (window.mode === "latest" && firstShared === -1) return [...snapshot];
  const older = loaded.slice(0, firstShared === -1 ? loaded.length : firstShared);
  if (window.mode === "around") {
    const loadedIds = new Set(loaded.map((message) => message.id));
    return [...older, ...snapshot.filter((message) => loadedIds.has(message.id))];
  }
  const firstSharedId = loaded[firstShared]?.id;
  return [...older, ...snapshot.slice(snapshot.findIndex((message) => message.id === firstSharedId))];
}
