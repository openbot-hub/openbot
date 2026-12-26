import { chatVisualReply } from "@openbot/contracts/chat-visual";
import type { AttachmentSummary, ConversationMessage } from "@openbot/contracts/ipc";
import type { AgentMessage } from "@openbot/ui/data";
import { conversationRuntime } from "./conversation-runtime";
import type { ConversationProps } from "./conversation-types";

export interface ChatPageThread {
  id: string;
  agentId: string | undefined;
  messages: readonly AgentMessage[];
}

export async function findChatPage(
  props: ConversationProps,
  messageId: string,
  thread: ChatPageThread | undefined,
): Promise<AttachmentSummary | null> {
  const pageIn = (messages: readonly (AgentMessage | ConversationMessage)[]) => {
    const message = messages.find(({ id }) => id === messageId);
    return (message && chatVisualReply<AttachmentSummary>(message)?.attachment) ?? null;
  };
  const shown = pageIn(thread?.messages ?? []) ?? pageIn(props.messages);
  const agentId = thread ? thread.agentId : props.channel ? undefined : props.agent?.id;
  if (shown || !agentId) return shown;
  const { agent } = conversationRuntime(props);
  const serverId = props.server?.id;
  if (thread) {
    const part = await agent
      .readTaskAround?.({ agentId, taskId: thread.id, messageId, limit: 1 }, serverId)
      .catch(() => null);
    const page = part && pageIn(part.conversation.messages);
    if (page) return page;
  }
  const part = await agent
    .readConversationPage?.({ agentId, anchor: { type: "around", messageId }, limit: 1 }, serverId)
    .catch(() => null);
  return part ? pageIn(part.messages) : null;
}
