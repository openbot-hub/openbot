import type { AgentMessage } from "@openbot/ui/data";
import type { SearchedMessage } from "@openbot/ui/features/conversation/ChatActionMarker";
import { createEffect, createMemo, flush, onCleanup, untrack } from "solid-js";
import type { ChatSearchMatch } from "../chat-search";
import {
  chatSearchElement,
  clearChatSearchHighlights,
  findChatSearchMatches,
  matchesOfMessage,
  renderChatSearchHighlights,
} from "../chat-search";
import type { ConversationProps } from "../conversation-types";

const MATCH_VIEW_MARGIN_PX = 64;
const RESULT_SETTLE_MS = 5000;
const RESULT_SETTLE_FRAMES = 20;

export interface SearchStoreDeps {
  props: Pick<ConversationProps, "onSearchMessages" | "onOpenSearchMessage"> & {
    messages: readonly Pick<AgentMessage, "id" | "body" | "items">[];
  };
  chatSearchOpen: () => boolean;
  chatSearchQuery: () => string;
  activeChatSearchIndex: () => number;
  scrollElement: () => HTMLElement | undefined;
  revealMatch: () => void;
  openMessageRow?: (messageId: string) => void;
  searchedMessage?: () => SearchedMessage | undefined;
  readerMovedSince?: (time: number) => boolean;
  setChatSearchOpen: (open: boolean) => void;
  setChatSearchQuery: (query: string) => void;
  chatSearchMatches: () => ChatSearchMatch[];
  setChatSearchMatches: (matches: ChatSearchMatch[]) => void;
  chatSearchMessageIds: () => string[];
  setChatSearchMessageIds: (ids: string[]) => void;
  setChatSearchTotal: (total: number) => void;
  setActiveChatSearchIndex: (update: number | ((current: number) => number)) => void;
}

export function createSearchStore(deps: SearchStoreDeps) {
  let chatSearchInput: HTMLInputElement | undefined;
  let chatSearchReturnFocus: HTMLElement | undefined;
  let pendingReturnFocus: { frame: number; element: HTMLElement } | undefined;

  let chatSearchFrame: number | undefined;
  let revealedMessageId: string | undefined;
  let revealedQuery: string | undefined;
  let revealedAt = 0;
  let settleFrame: number | undefined;

  const activeMatchIndex = (activeIndex: number) => (deps.props.onSearchMessages ? 0 : activeIndex);

  function openSearchResult(messageId: string): void {
    const scrollElement = deps.scrollElement();
    const drawn = scrollElement && chatSearchElement(scrollElement, messageId);
    deps.openMessageRow?.(messageId);
    if (drawn) revealSearchMessage(drawn);
    else void deps.props.onOpenSearchMessage?.(messageId);
  }

  function revealSearchMessage(message: HTMLElement): void {
    deps.revealMatch();
    message.scrollIntoView({
      behavior: "instant",
      block: "center",
      inline: "nearest",
    });
  }

  function scrollToHiddenWord(range: Range): void {
    const scrollElement = deps.scrollElement();
    const word = range.getBoundingClientRect();
    if (!scrollElement || word.height === 0) return;
    const view = scrollElement.getBoundingClientRect();
    if (word.top >= view.top + MATCH_VIEW_MARGIN_PX && word.bottom <= view.bottom - MATCH_VIEW_MARGIN_PX) return;
    deps.revealMatch();
    scrollElement.scrollTop += (word.top + word.bottom - view.top - view.bottom) / 2;
  }

  function revealSearchMatch(match: ChatSearchMatch): void {
    revealSearchMessage(match.message);
    scrollToHiddenWord(match.range);
  }

  function resultSettles(): boolean {
    return performance.now() - revealedAt < RESULT_SETTLE_MS && deps.readerMovedSince?.(revealedAt) === false;
  }

  function stopSettling(): void {
    if (settleFrame !== undefined) cancelAnimationFrame(settleFrame);
    settleFrame = undefined;
  }

  function keepWordInView(range: Range, frames = RESULT_SETTLE_FRAMES): void {
    stopSettling();
    if (frames === 0 || !resultSettles() || !range.startContainer.isConnected) return;
    scrollToHiddenWord(range);
    settleFrame = requestAnimationFrame(() => keepWordInView(range, frames - 1));
  }

  function placeSearchResult(messageId: string): boolean {
    if (!deps.chatSearchOpen()) return false;
    const match = deps.chatSearchMatches()[activeMatchIndex(deps.activeChatSearchIndex())];
    if (match?.messageId !== messageId || !match.range.startContainer.isConnected) return false;
    revealSearchMatch(match);
    return true;
  }

  const remoteQuery = createMemo(() => {
    if (!deps.chatSearchOpen() || !deps.props.onSearchMessages) return "";
    const query = deps.chatSearchQuery();
    return query.trim() ? query : "";
  });

  createEffect(remoteQuery, (query) => {
    if (!query) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void deps.props
        .onSearchMessages?.(query)
        .then((result) => {
          if (cancelled) return;
          const previousMessageId = deps.chatSearchMessageIds()[deps.activeChatSearchIndex()];
          const keptIndex = previousMessageId ? result.messageIds.indexOf(previousMessageId) : -1;
          const index = keptIndex >= 0 ? keptIndex : result.messageIds.length > 0 ? 0 : -1;
          deps.setChatSearchMessageIds(result.messageIds);
          deps.setChatSearchTotal(result.total);
          deps.setActiveChatSearchIndex(index);
          const messageId = result.messageIds[index];
          if (messageId && messageId !== previousMessageId) {
            revealedMessageId = undefined;
            openSearchResult(messageId);
          }
        })
        .catch(() => {
          if (cancelled) return;
          deps.setChatSearchMessageIds([]);
          deps.setChatSearchTotal(0);
          deps.setActiveChatSearchIndex(-1);
        });
    }, 150);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  });

  createEffect(
    () => {
      const open = deps.chatSearchOpen();
      const query = deps.chatSearchQuery();
      return {
        open,
        query,
        messageSignature:
          open && query.trim()
            ? deps.props.messages
                .map((message) => `${message.id}:${message.body}:${message.items?.join("\u0000") ?? ""}`)
                .join("\u0001")
            : "",
        remoteMessageIds: deps.chatSearchMessageIds(),
        activeRemoteIndex: deps.activeChatSearchIndex(),
        searchedMessage: deps.searchedMessage?.(),
      };
    },
    ({ open, query, remoteMessageIds, activeRemoteIndex }, previous) => {
      if (chatSearchFrame !== undefined) cancelAnimationFrame(chatSearchFrame);
      const queryChanged = query !== previous?.query;
      if (!open || !query.trim()) {
        revealedMessageId = undefined;
        deps.setChatSearchMatches([]);
        if (remoteMessageIds.length > 0) deps.setChatSearchMessageIds([]);
        deps.setChatSearchTotal(0);
        deps.setActiveChatSearchIndex(-1);
        clearChatSearchHighlights();
        return;
      }
      if (deps.props.onSearchMessages) {
        const activeMessageId = remoteMessageIds[activeRemoteIndex];
        chatSearchFrame = requestAnimationFrame(() => {
          chatSearchFrame = undefined;
          const scrollElement = deps.scrollElement();
          if (!scrollElement || !activeMessageId) return;
          deps.setChatSearchMatches(matchesOfMessage(findChatSearchMatches(scrollElement, query), activeMessageId));
        });
        return;
      }
      chatSearchFrame = requestAnimationFrame(() => {
        chatSearchFrame = undefined;
        const scrollElement = deps.scrollElement();
        if (!scrollElement) return;
        const previousMatches = deps.chatSearchMatches();
        const matches = findChatSearchMatches(scrollElement, query);
        deps.setChatSearchMatches(matches);
        deps.setActiveChatSearchIndex((current) => {
          if (matches.length === 0) return -1;
          if (queryChanged || current < 0) {
            const previousMessageId = previousMatches[current]?.messageId;
            const keptIndex = previousMessageId
              ? matches.findIndex((match) => match.messageId === previousMessageId)
              : -1;
            return Math.max(keptIndex, 0);
          }
          return Math.min(current, matches.length - 1);
        });
      });
    },
  );

  createEffect(
    () => ({
      open: deps.chatSearchOpen(),
      query: untrack(deps.chatSearchQuery),
      matches: deps.chatSearchMatches(),
      activeIndex: deps.activeChatSearchIndex(),
      resultIds: deps.props.onSearchMessages ? deps.chatSearchMessageIds() : undefined,
    }),
    ({ open, query, matches, activeIndex, resultIds }) => {
      stopSettling();
      if (!open) return;
      const renderedIndex = activeMatchIndex(activeIndex);
      renderChatSearchHighlights(matches, renderedIndex);
      const match = matches[renderedIndex];
      if (!match || (resultIds && match.messageId !== resultIds[activeIndex])) return;
      const sameMessage = match.messageId === revealedMessageId;
      const sameQuery = query === revealedQuery;
      revealedMessageId = match.messageId;
      revealedQuery = query;
      if (!sameMessage) {
        revealedAt = performance.now();
        revealSearchMatch(match);
      } else if (!sameQuery) scrollToHiddenWord(match.range);
      keepWordInView(match.range);
    },
  );

  onCleanup(() => {
    if (chatSearchFrame !== undefined) cancelAnimationFrame(chatSearchFrame);
    stopSettling();
    clearChatSearchHighlights();
  });

  function openChatSearch(): void {
    if (pendingReturnFocus) {
      cancelAnimationFrame(pendingReturnFocus.frame);
      chatSearchReturnFocus = pendingReturnFocus.element;
      pendingReturnFocus = undefined;
    } else if (!deps.chatSearchOpen() && document.activeElement instanceof HTMLElement) {
      chatSearchReturnFocus = document.activeElement;
    }
    deps.setChatSearchOpen(true);
    flush();
    if (chatSearchInput?.isConnected) focusChatSearchInput();
    else requestAnimationFrame(focusChatSearchInput);
  }

  function focusChatSearchInput(): void {
    chatSearchInput?.focus();
    chatSearchInput?.select();
  }

  function closeChatSearch(restoreFocus = true): void {
    deps.setChatSearchOpen(false);
    deps.setChatSearchQuery("");
    deps.setChatSearchMatches([]);
    deps.setChatSearchMessageIds([]);
    deps.setChatSearchTotal(0);
    deps.setActiveChatSearchIndex(-1);
    clearChatSearchHighlights();
    const returnFocus = chatSearchReturnFocus;
    if (restoreFocus && returnFocus?.isConnected) {
      const frame = requestAnimationFrame(() => {
        pendingReturnFocus = undefined;
        returnFocus.focus();
      });
      pendingReturnFocus = { frame, element: returnFocus };
    }
    chatSearchReturnFocus = undefined;
  }

  function moveChatSearch(direction: 1 | -1): void {
    const remoteIds = deps.chatSearchMessageIds();
    const total = deps.props.onSearchMessages ? remoteIds.length : deps.chatSearchMatches().length;
    if (total === 0) return;
    revealedMessageId = undefined;
    const matches = deps.chatSearchMatches();
    deps.setActiveChatSearchIndex((current) => {
      const next = (current + direction + total) % total;
      if (deps.props.onSearchMessages) {
        const messageId = remoteIds[next];
        if (messageId) openSearchResult(messageId);
      }
      const unchangedLocalMatch = next === current && !deps.props.onSearchMessages ? matches[next] : undefined;
      if (unchangedLocalMatch) revealSearchMatch(unchangedLocalMatch);
      return next;
    });
  }

  const setChatSearchInputElement = (element: HTMLInputElement) => {
    chatSearchInput = element;
  };

  return {
    openChatSearch,
    closeChatSearch,
    moveChatSearch,
    placeSearchResult,
    setChatSearchInputElement,
  };
}
