import { createElement, useCallback, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { useMessageArrivals } from "../src/features/chat/components/use-message-arrivals";
import { type ChatMessage, projectChatMessages } from "../src/features/chat/model/chat-messages";
import type { MobileConversationStore } from "../src/features/workspace/model/conversation-store";

const NO_MESSAGES: ChatMessage[] = [];

export function createArrivalsScreen(store: MobileConversationStore, agentId: string) {
  let arriving: ReadonlySet<string> = new Set();
  let shown: readonly ChatMessage[] = NO_MESSAGES;
  function Chat() {
    const subscribe = useCallback((notify: () => void) => store.subscribe(agentId, notify), []);
    const conversation = useSyncExternalStore(subscribe, () => store.get(agentId));
    const upToDate = useSyncExternalStore(subscribe, () => store.isUpToDate(agentId));
    const messages = conversation ? projectChatMessages(conversation.messages, null, null) : NO_MESSAGES;
    arriving = useMessageArrivals(agentId, messages, conversation !== undefined && upToDate).arriving;
    shown = messages;
    return null;
  }
  const screen = createRoot(document.createElement("div"));
  flushSync(() => screen.render(createElement(Chat)));
  return {
    settle: () => new Promise<void>((done) => setTimeout(done)),
    shows: (id: string) => shown.some((message) => message.id === id),
    arrives: (id: string) => arriving.has(id),
    unmount: () => flushSync(() => screen.unmount()),
  };
}
