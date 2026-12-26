import { CHAT_VISUAL_ITEM_TYPE_PREFIX } from "./chat-visual";
import { CUSTOM_WIDGET_EVENT_ITEM_TYPE_PREFIX } from "./custom-widgets";
import { GOOGLE_APPS_STOP_ITEM_TYPE_PREFIX } from "./google-apps-stop-events";
import { AGENT_INSTRUCTIONS_CHANGE_ITEM_TYPE } from "./ipc-agent-instructions";
import {
  AGENT_EXCHANGE_ITEM_TYPE,
  CONTEXT_RESET_ITEM_TYPE,
  HOSTED_SITE_EVENT_ITEM_TYPE_PREFIX,
  MODEL_SWITCH_ITEM_TYPE_PREFIX,
  NO_ANSWER_NOTICE_ITEM_TYPE,
  PLAN_CONTINUATION_ITEM_TYPE,
  ROUTINE_EVENT_ITEM_TYPE_PREFIX,
  ROUTINE_RUN_EVENT_ITEM_TYPE_PREFIX,
  SIGN_IN_FAILURE_ITEM_TYPE_PREFIX,
  TURN_FAILURE_NOTICE_ITEM_TYPE,
} from "./ipc-conversation-events";
import { CONVERSATION_MEMORY_CHANGES_ITEM_TYPE } from "./ipc-conversation-memory-changes";
import type { ConversationMessage } from "./ipc-conversation-messages";
import { ROUTINE_QUIET_ANSWER_ITEM_TYPE, ROUTINE_REPORTED_ANSWER_ITEM_TYPE } from "./ipc-conversation-messages";
import { CONVERSATION_PLAN_ITEM_TYPE } from "./ipc-conversation-plan";
import { CONVERSATION_SUBAGENTS_ITEM_TYPE } from "./ipc-conversation-subagents";
import { DASHBOARD_PAGE_EVENT_ITEM_TYPE_PREFIX } from "./ipc-dashboard-pages";
import { MARKETPLACE_SUGGESTION_ITEM_TYPE_PREFIX } from "./marketplace-suggestion-events";
import { SETTING_LINK_ITEM_TYPE_PREFIX } from "./setting-links";
import { SKILL_EVENT_ITEM_TYPE_PREFIX } from "./skill-conversation-events";
import { USAGE_READING_ITEM_TYPE } from "./usage-reading-events";

export const READ_EXCLUDED_ITEM_TYPES = [
  "commentary",
  CONVERSATION_PLAN_ITEM_TYPE,
  CONVERSATION_SUBAGENTS_ITEM_TYPE,
  CONVERSATION_MEMORY_CHANGES_ITEM_TYPE,
  PLAN_CONTINUATION_ITEM_TYPE,
  NO_ANSWER_NOTICE_ITEM_TYPE,
  TURN_FAILURE_NOTICE_ITEM_TYPE,
  AGENT_INSTRUCTIONS_CHANGE_ITEM_TYPE,
  ROUTINE_QUIET_ANSWER_ITEM_TYPE,
  ROUTINE_REPORTED_ANSWER_ITEM_TYPE,
  "routine",
  "agent_attachment",
  AGENT_EXCHANGE_ITEM_TYPE,
  CONTEXT_RESET_ITEM_TYPE,
  USAGE_READING_ITEM_TYPE,
] as const;

export const READ_EXCLUDED_ITEM_TYPE_PREFIXES = [
  CHAT_VISUAL_ITEM_TYPE_PREFIX,
  SKILL_EVENT_ITEM_TYPE_PREFIX,
  ROUTINE_EVENT_ITEM_TYPE_PREFIX,
  ROUTINE_RUN_EVENT_ITEM_TYPE_PREFIX,
  HOSTED_SITE_EVENT_ITEM_TYPE_PREFIX,
  MARKETPLACE_SUGGESTION_ITEM_TYPE_PREFIX,
  SETTING_LINK_ITEM_TYPE_PREFIX,
  GOOGLE_APPS_STOP_ITEM_TYPE_PREFIX,
  DASHBOARD_PAGE_EVENT_ITEM_TYPE_PREFIX,
  CUSTOM_WIDGET_EVENT_ITEM_TYPE_PREFIX,
  MODEL_SWITCH_ITEM_TYPE_PREFIX,
  SIGN_IN_FAILURE_ITEM_TYPE_PREFIX,
] as const;

const excludedItemTypes: ReadonlySet<string> = new Set(READ_EXCLUDED_ITEM_TYPES);

export function itemTypeCountsAsUnread(itemType: string | undefined): boolean {
  if (itemType === undefined) return true;
  if (excludedItemTypes.has(itemType)) return false;
  for (const prefix of READ_EXCLUDED_ITEM_TYPE_PREFIXES) {
    if (itemType.startsWith(prefix)) return false;
  }
  return true;
}

export type UnreadCountMessage = Pick<ConversationMessage, "author" | "itemType"> &
  Partial<
    Pick<
      ConversationMessage,
      | "status"
      | "text"
      | "attachments"
      | "voiceRecording"
      | "imageGeneration"
      | "videoGeneration"
      | "exchange"
      | "routine"
      | "questionPrompt"
      | "plan"
      | "subagents"
      | "memoryChanges"
      | "instructionsChange"
      | "skillSuggestion"
      | "uiBlock"
      | "nearPayment"
    >
  >;

export function isContentlessFinalAnswer(message: UnreadCountMessage): boolean {
  return (
    message.author === "assistant" &&
    message.itemType === "final_answer" &&
    message.status === "completed" &&
    message.text !== undefined &&
    message.text.trim() === "" &&
    !message.attachments?.length &&
    !message.voiceRecording &&
    !message.imageGeneration &&
    !message.videoGeneration &&
    !message.exchange &&
    !message.routine &&
    !message.questionPrompt &&
    !message.plan &&
    !message.subagents?.length &&
    !message.memoryChanges?.length &&
    !message.instructionsChange &&
    !message.skillSuggestion &&
    !message.uiBlock &&
    !message.nearPayment
  );
}

export function messageCountsAsUnread(message: UnreadCountMessage): boolean {
  return message.author !== "user" && itemTypeCountsAsUnread(message.itemType) && !isContentlessFinalAnswer(message);
}
