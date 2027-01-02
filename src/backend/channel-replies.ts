import {
  CHANNEL_REPLY_ID_PREFIX,
  type ChannelMessage,
  type ChannelTask,
  isChannelQuestionTask,
} from "@openbot/contracts/ipc";
import { type DynamicRecord, isString } from "@openbot/contracts/runtime-values";

export const CHANNEL_REPLY_LIMIT = 2;
export const CHANNEL_QUESTION_LIMIT = 3;
export const CHANNEL_REPLY_CHARACTERS = 2_000;

function requestReplyCount(tasks: readonly ChannelTask[], root: ChannelTask): number {
  const roots = new Set(
    tasks
      .filter((item) => item.parentTaskId === null && item.requestMessageId === root.requestMessageId)
      .map((item) => item.id),
  );
  return tasks.filter(
    (item) =>
      item.parentTaskId !== null &&
      roots.has(item.rootTaskId) &&
      item.sourceMessageIds[0]?.startsWith(CHANNEL_REPLY_ID_PREFIX) === true &&
      !isChannelQuestionTask(item),
  ).length;
}

export interface ChannelReplyInput {
  args: DynamicRecord;
  agentId: string;
  root: ChannelTask;
  tasks: readonly ChannelTask[];
  target: ChannelMessage | null;
  handoffSenderAgentId: (request: ChannelMessage) => string | null;
  resultPosted: boolean;
  available: (agentId: string) => boolean;
}

const refuse = (reason: string) => ({ accepted: false as const, reason: `${reason} Do not mention this refusal.` });

export function checkChannelReply(
  input: ChannelReplyInput,
):
  | { accepted: true; target: ChannelMessage; recipientAgentId: string; text: string }
  | { accepted: false; reason: string } {
  const { args, agentId, root } = input;
  const text = isString(args.text) ? args.text.trim() : "";
  if (!isString(args.messageId) || !text || text.length > CHANNEL_REPLY_CHARACTERS)
    return refuse(
      `A reply needs messageId, the id of another member's message in this channel, and text of at most ${CHANNEL_REPLY_CHARACTERS} characters.`,
    );
  if (input.resultPosted) return refuse("You published your result. Do not reply after it.");
  if (root.state === "completed" || root.state === "cancelled") return refuse("This request has ended. Do not reply.");
  const target = input.target;
  if (!target || target.message.status === "streaming")
    return refuse("The message is not in this channel, or it is still streaming.");
  const recipientAgentId =
    target.author.kind === "agent"
      ? target.author.id
      : target.id === root.requestMessageId
        ? input.handoffSenderAgentId(target)
        : null;
  if (!recipientAgentId || recipientAgentId === agentId)
    return refuse("Reply only to a message of another channel member. Answer a person in your own reply.");
  if (!input.available(recipientAgentId))
    return refuse(`${target.author.name} takes no work now. Do your task without it.`);
  if (requestReplyCount(input.tasks, root) >= CHANNEL_REPLY_LIMIT)
    return refuse(
      `This request has its ${CHANNEL_REPLY_LIMIT} member replies. Do not reply again: decide with what you have and finish your task.`,
    );
  return { accepted: true, target, recipientAgentId, text };
}

export function channelReplySender(sender: { id: string; name: string }): string {
  return `Reply from channel member ${sender.name} (${sender.id}) to your message. It is not a message from the user.`;
}

export function channelReplyExpectedResult(sender: { id: string; name: string }): string {
  return `This is a reply from channel member ${sender.name} (${sender.id}) to your message, not a message from the user and not an assignment. ${sender.name} waits for your answer. Answer it in one short message: answer its question, say if you agree, or say what you disagree with and why. Your message goes back to ${sender.name}. Do not thank. Do not use channel_reply, channel_assign or channel_transfer, and do not change the channel.`;
}

export function channelQuestionSender(sender: { id: string; name: string }): string {
  return `Question from channel member ${sender.name} (${sender.id}), who works for you on this request. It is not a message from the user.`;
}

export function channelQuestionExpectedResult(sender: { id: string; name: string }): string {
  return `${sender.name} (${sender.id}) works for you on this request and cannot continue without your answer. You gave out this work, so you answer: decide with the request, the chat and your own knowledge, and write the answer in one short message. Your message goes back to ${sender.name}. When you cannot decide, because only the user knows the fact or has the preference, ask with your question tool and then give the answer. Do not approve a payment, a deletion, a message to a person, or access for the user. Do not thank. Do not use channel_reply, channel_assign or channel_transfer, and do not change the channel.`;
}
