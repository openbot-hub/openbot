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

function continuedNextStep(messages: readonly ConversationMessage[], turnId: string): boolean {
  return messages.some(
    (message) => message.id === `${turnId}:plan-continuation` && isNextStepContinuationNotice(message),
  );
}

export function moveAnnouncementsToSteps(
  messages: readonly ConversationMessage[],
  turnIds: readonly string[],
  provider: AgentProviderRef | undefined,
): void {
  for (const turnId of turnIds) {
    const answer = latestTurnAnswer(messages, turnId);
    if (answer && continuedNextStep(messages, turnId) && canBeNextStepNote(answer, provider))
      answer.itemType = "commentary";
  }
}

export function turnAnswerOrNextStepNote(
  messages: readonly ConversationMessage[],
  turnId: string,
): ConversationMessage | undefined {
  const answer = latestTurnAnswer(messages, turnId);
  if (answer || !continuedNextStep(messages, turnId)) return answer;
  const note = messages.findLast(
    (message) => message.turnId === turnId && message.itemType === "commentary" && message.text.trim() !== "",
  );
  return note && isNarrationItemId(note.id, undefined) && onlyAnnouncesNextStep(note.text) ? note : undefined;
}
