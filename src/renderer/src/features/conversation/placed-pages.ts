import {
  type ChatPageSource,
  keptPlacedChatPages,
  NO_PLACED_CHAT_PAGES,
  type PlacedChatPages,
  placedChatPages,
} from "@openbot/contracts/chat-page-links";
import type { AttachmentSummary } from "@openbot/contracts/ipc";
import type { AgentMessage } from "@openbot/ui/data";
import { replyTokens, replyTokensUncached } from "@openbot/ui/features/conversation/MarkdownMessageText";
import { createMemo } from "solid-js";
import { shownVisualReply } from "./chat-visual-url";
import { isTurnAnswer } from "./turn-steps";

function sameTurnIds(left: ReadonlySet<string | undefined>, right: ReadonlySet<string | undefined>): boolean {
  if (left.size !== right.size) return false;
  for (const id of left) if (!right.has(id)) return false;
  return true;
}

export function createPlacedPages(
  rows: () => readonly AgentMessage[],
  loadPage: ((attachment: AttachmentSummary) => Promise<string>) | undefined,
) {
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
    if (turns.size === 0) return NO_PLACED_CHAT_PAGES;
    const streamingTexts = new Set<string>();
    const sources: ChatPageSource[] = rows().map((message) => {
      const page = shownVisualReply(message, loadPage) !== null;
      const answer = !page && turns.has(message.turnId) && isTurnAnswer(message) && message.itemType !== "commentary";
      if (!answer) return { id: message.id, turnId: message.turnId, page, replyText: null };
      const replyText = message.body;
      if (message.streaming) streamingTexts.add(replyText);
      return { id: message.id, turnId: message.turnId, page, replyText };
    });
    const lex = (text: string) => (streamingTexts.has(text) ? replyTokensUncached(text) : replyTokens(text));
    return keptPlacedChatPages(previous, placedChatPages(sources, lex));
  });
}
