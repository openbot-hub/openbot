export type ChatScrollView = "chat" | "channel";

interface ChatScrollScene {
  addMessage: (own: boolean, text: string) => Promise<void>;
  streamText: (messageId: string, text: string) => void;
  openChat: (agentId: string) => void;
}

declare global {
  interface Window {
    chatScroll: ChatScrollScene;
  }
}
