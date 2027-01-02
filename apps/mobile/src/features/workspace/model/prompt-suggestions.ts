import type { AgentEvent, TeamRealtimeEvent } from "@openbot/contracts/ipc";

interface MobilePromptSuggestion {
  agentId: string;
  turnId: string;
  text: string;
}

export type MobilePromptSuggestions = Record<string, MobilePromptSuggestion>;

export const NO_PROMPT_SUGGESTIONS: MobilePromptSuggestions = {};

const MAX_PROMPT_SUGGESTIONS = 100;

export function withoutPromptSuggestions(
  current: MobilePromptSuggestions,
  threadIds: Iterable<string>,
): MobilePromptSuggestions {
  const removed = new Set([...threadIds].filter((threadId) => current[threadId]));
  if (removed.size === 0) return current;
  return Object.fromEntries(Object.entries(current).filter(([threadId]) => !removed.has(threadId)));
}

export function reducePromptSuggestions(
  current: MobilePromptSuggestions,
  event: AgentEvent | TeamRealtimeEvent,
): MobilePromptSuggestions {
  if (event.type === "prompt-suggestion") {
    const { agentId, threadId, turnId, text } = event;
    const others = Object.entries(withoutPromptSuggestions(current, [threadId]));
    return Object.fromEntries([...others.slice(1 - MAX_PROMPT_SUGGESTIONS), [threadId, { agentId, turnId, text }]]);
  }
  if (event.type === "turn-started") return withoutPromptSuggestions(current, [event.threadId]);
  if (event.type === "agents-changed") {
    const ids = new Set(event.agents.map((agent) => agent.id));
    if (Object.values(current).every((suggestion) => ids.has(suggestion.agentId))) return current;
    return Object.fromEntries(Object.entries(current).filter(([, suggestion]) => ids.has(suggestion.agentId)));
  }
  return current;
}

export interface SuggestionMessage {
  author: string;
  turnId?: string | null | undefined;
}

function latestAnsweredTurnId(messages: readonly SuggestionMessage[]): string | null {
  for (let index = messages.length - 1; index >= 0; index--) {
    const message = messages[index];
    if (!message || message.author === "user") return null;
    if (message.turnId) return message.turnId;
  }
  return null;
}

export function suggestionForLatestTurn(
  suggestions: MobilePromptSuggestions | undefined,
  threadIds: Iterable<string>,
  messages: readonly SuggestionMessage[],
): string | null {
  if (!suggestions) return null;
  const turnId = latestAnsweredTurnId(messages);
  if (turnId === null) return null;
  for (const threadId of threadIds) {
    const suggestion = suggestions[threadId];
    if (suggestion?.turnId === turnId) return suggestion.text;
  }
  return null;
}
