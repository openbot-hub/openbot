import { useConversationController } from "./conversation-controller-context";
import { suggestionForLatestTurn, threadSuggestionKey } from "./prompt-suggestions";

interface ThreadSuggestionSource {
  serverId: () => string;
  threadIds: () => Iterable<string>;
  messages: () => readonly { author: string; turnId?: string | undefined }[];
}

export function useThreadSuggestion(source: ThreadSuggestionSource) {
  const controller = useConversationController();
  const keys = () => Array.from(source.threadIds(), (threadId) => threadSuggestionKey(source.serverId(), threadId));
  return {
    text(): string | null {
      const messages = source.messages();
      for (const key of keys()) {
        const text = suggestionForLatestTurn(controller.promptSuggestions[key], messages);
        if (text) return text;
      }
      return null;
    },
    dismiss(): void {
      for (const key of keys()) controller.clearPromptSuggestion(key);
    },
  };
}
