import type { AgentProviderRef } from "@openbot/contracts/agent-providers";
import { isAcpNoteItemId, isNarrationItemId } from "@openbot/contracts/conversation-narration";
import { type ConversationMessage, latestTurnAnswer } from "@openbot/contracts/ipc";
import { isNextStepContinuationNotice } from "@openbot/team-client/conversation-visibility";
import { answerFilePaths } from "./answer-file-paths";
import { onlyAnnouncesNextStep } from "./plan-continuation";

export function canBeNextStepNote(answer: ConversationMessage, provider: AgentProviderRef | undefined): boolean {
  return (
    isAcpNoteItemId(answer.id, provider) &&
    !answer.attachments?.length &&
    !answer.imageGeneration &&
    !answer.videoGeneration &&
    onlyAnnouncesNextStep(answer.text) &&
    answerFilePaths(answer.text).length === 0
  );
}

function nextStepNote(messages: readonly ConversationMessage[], turnId: string): ConversationMessage | undefined {
  const continued = messages.some(
    (message) => message.id === `${turnId}:plan-continuation` && isNextStepContinuationNotice(message),
  );
  if (!continued) return undefined;
  const note = messages.findLast(
    (message) => message.turnId === turnId && message.itemType === "commentary" && message.text.trim() !== "",
  );
  return note && isNarrationItemId(note.id, undefined) && onlyAnnouncesNextStep(note.text) ? note : undefined;
}

export function turnAnswerOrNextStepNote(
  messages: readonly ConversationMessage[],
  turnId: string,
): ConversationMessage | undefined {
  return latestTurnAnswer(messages, turnId) ?? nextStepNote(messages, turnId);
}

export function showLastNextStepNote(
  messages: readonly ConversationMessage[],
  turnIds: readonly string[],
): ConversationMessage | undefined {
  if (turnIds.some((turnId) => latestTurnAnswer(messages, turnId) !== undefined)) return undefined;
  const notes = new Set(turnIds.map((turnId) => nextStepNote(messages, turnId)));
  const last = messages.findLast((message) => notes.has(message));
  if (last) last.itemType = "final_answer";
  return last;
}
