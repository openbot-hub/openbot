import {
  type ChatPageSource,
  keptPlacedChatPages,
  NO_PLACED_CHAT_PAGES,
  type PlacedChatPages,
  placedChatPages,
} from "@openbot/contracts/chat-page-links";
import type { AttachmentSummary } from "@openbot/contracts/ipc";
import type { StreamedMarkdown } from "@openbot/contracts/markdown-stream";
import type { AgentMessage } from "@openbot/ui/data";
import { lexStreamingReply, replyTokens } from "@openbot/ui/features/conversation/MarkdownMessageText";
import { createMemo } from "solid-js";
import { shownVisualReply } from "./chat-visual-url";
import { isTurnAnswer } from "./turn-steps";

const PAGE_LINK_SCHEME = "chat-page:";

function sameTurnIds(left: ReadonlySet<string | undefined>, right: ReadonlySet<string | undefined>): boolean {
  if (left.size !== right.size) return false;
  for (const id of left) if (!right.has(id)) return false;
  return true;
}

function sameSources(left: readonly ChatPageSource[], right: readonly ChatPageSource[]): boolean {
  if (left.length !== right.length) return false;
  for (let index = 0; index < left.length; index += 1) {
    const previous = left[index];
    const next = right[index];
    if (
      !previous ||
      !next ||
      previous.id !== next.id ||
      previous.turnId !== next.turnId ||
      previous.page !== next.page ||
      previous.replyText !== next.replyText
    ) {
      return false;
    }
  }
  return true;
}

export function createPlacedPages(
  rows: () => readonly AgentMessage[],
  loadPage: ((attachment: AttachmentSummary) => Promise<string>) | undefined,
) {
  const streamedById = new Map<string, StreamedMarkdown>();
  const tokensById = new Map<string, { text: string; tokens: ReturnType<typeof replyTokens> }>();
  let previousSources: readonly ChatPageSource[] = [];
  const pageTurnIds = createMemo(
    () => {
      const ids = new Set<string | undefined>();
      for (const message of rows()) if (shownVisualReply(message, loadPage) !== null) ids.add(message.turnId);
      return ids;
    },
    { equals: sameTurnIds },
  );
  return createMemo((previous: PlacedChatPages | undefined) => {
    const turns = pageTurnIds();
    if (turns.size === 0) {
      streamedById.clear();
      tokensById.clear();
      previousSources = [];
      return NO_PLACED_CHAT_PAGES;
    }
    const streamingIds = new Set<string>();
    const cachedAnswerIds = new Set<string>();
    const sources: ChatPageSource[] = [];
    for (const message of rows()) {
      const page = shownVisualReply(message, loadPage) !== null;
      if (page) {
        sources.push({ id: message.id, turnId: message.turnId, page: true, replyText: null });
        continue;
      }
      const answer = turns.has(message.turnId) && isTurnAnswer(message) && message.itemType !== "commentary";
      if (!answer || !message.body.includes(PAGE_LINK_SCHEME)) continue;
      if (message.streaming) streamingIds.add(message.id);
      else cachedAnswerIds.add(message.id);
      sources.push({ id: message.id, turnId: message.turnId, page: false, replyText: message.body });
    }
    if (previous !== undefined && sameSources(previousSources, sources)) return previous;
    previousSources = sources;
    for (const id of streamedById.keys()) if (!streamingIds.has(id)) streamedById.delete(id);
    for (const id of tokensById.keys()) if (!cachedAnswerIds.has(id)) tokensById.delete(id);
    const lex = (text: string, source: ChatPageSource) => {
      if (streamingIds.has(source.id)) {
        const next = lexStreamingReply(text, streamedById.get(source.id));
        streamedById.set(source.id, next);
        return next.tokens;
      }
      const cached = tokensById.get(source.id);
      if (cached && cached.text === text) return cached.tokens;
      const tokens = replyTokens(text);
      tokensById.set(source.id, { text, tokens });
      return tokens;
    };
    return keptPlacedChatPages(previous, placedChatPages(sources, lex));
  });
}
