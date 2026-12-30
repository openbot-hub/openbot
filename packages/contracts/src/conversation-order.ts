import { itemTypeCountsAsUnread } from "./conversation-read";
import { CUSTOM_WIDGET_EVENT_ITEM_TYPE_PREFIX } from "./custom-widgets";
import { NO_ANSWER_NOTICE_ITEM_TYPE } from "./ipc-conversation-events";
import type { ConversationMessage } from "./ipc-conversation-messages";

export function sortConversationMessages(messages: ConversationMessage[]): ConversationMessage[] {
  if (messages.length < 2) return messages;
  const originalIndexes = new Map<ConversationMessage, number>();
  const times = new Map<ConversationMessage, number>();
  const messageGroups = new Map<ConversationMessage, MessageGroup>();
  const groups = new Map<string, MessageGroup>();
  const joins = turnJoins(messages);
  const afterJoin = new Set<ConversationMessage>();

  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    if (!message) continue;
    originalIndexes.set(message, index);
    const createdAt = messageTime(message);
    times.set(message, createdAt);
    const part = turnPart(joins, message, createdAt, index);
    if (part > 0) afterJoin.add(message);
    const groupKey = message.turnId ? `turn:${message.turnId}#${part}` : `message:${index}`;
    let group = groups.get(groupKey);
    if (group) {
      group.startedAt = Math.min(group.startedAt, createdAt);
      group.firstIndex = Math.min(group.firstIndex, index);
    } else {
      group = { startedAt: createdAt, firstIndex: index };
      groups.set(groupKey, group);
    }
    messageGroups.set(message, group);
  }
  const timeOf = (message: ConversationMessage): number => times.get(message) ?? messageTime(message);
  moveAnswersBelowReports(messages, messageGroups, timeOf);
  const questionTimes = turnQuestionTimes(messages, timeOf);
  const steeredAt = turnSteerTimes(messages, questionTimes, timeOf);
  const isSteered = (message: ConversationMessage) => {
    const steerAt = message.turnId ? steeredAt.get(message.turnId) : undefined;
    return afterJoin.has(message) || (steerAt !== undefined && timeOf(message) >= steerAt);
  };
  const rankOf = (message: ConversationMessage) => {
    const rank = turnMessageRank(message);
    const askedAt = message.turnId ? questionTimes.get(message.turnId) : undefined;
    const sentAfterQuestion =
      message.exchange?.direction === "outgoing" && askedAt !== undefined && timeOf(message) >= askedAt;
    return rank === 2 && sentAfterQuestion ? 3 : rank;
  };

  messages.sort((left, right) => {
    const leftGroup = messageGroups.get(left);
    const rightGroup = messageGroups.get(right);
    if (leftGroup && rightGroup && leftGroup !== rightGroup) {
      if (leftGroup.startedAt !== rightGroup.startedAt) return leftGroup.startedAt - rightGroup.startedAt;
      if (leftGroup.firstIndex !== rightGroup.firstIndex) return leftGroup.firstIndex - rightGroup.firstIndex;
    }

    const leftTime = timeOf(left);
    const rightTime = timeOf(right);
    if (left.turnId && left.turnId === right.turnId) {
      const leftSteered = isSteered(left);
      const rightSteered = isSteered(right);
      if (leftSteered !== rightSteered) return leftSteered ? 1 : -1;
      const rankDifference = leftSteered ? 0 : rankOf(left) - rankOf(right);
      if (rankDifference !== 0) return rankDifference;
    }
    const timeDifference = leftTime - rightTime;
    if (timeDifference !== 0) return timeDifference;
    return (originalIndexes.get(left) ?? 0) - (originalIndexes.get(right) ?? 0);
  });
  return messages;
}

interface MessageGroup {
  startedAt: number;
  firstIndex: number;
}

interface TurnJoin {
  time: number;
  index: number;
}

function moveAnswersBelowReports(
  messages: readonly ConversationMessage[],
  messageGroups: Map<ConversationMessage, MessageGroup>,
  timeOf: (message: ConversationMessage) => number,
): void {
  const inTime = (left: TurnJoin, right: TurnJoin) => left.time - right.time || left.index - right.index;
  const rows = messages.map((message, index) => ({ message, time: timeOf(message), index }));
  const reports = rows.filter(({ message }) => isReportOutsideTurns(message)).sort(inTime);
  if (reports.length === 0) return;
  const blocks = new Map<MessageGroup, { reports: number; group: MessageGroup }>();
  for (const { message, time, index } of rows.sort(inTime)) {
    const group = messageGroups.get(message);
    if (!message.turnId || !group) continue;
    let block = blocks.get(group);
    if (isAnswerOfTurn(message)) {
      const earlier = reportsBefore(reports, time, index) - reportsBefore(reports, group.startedAt, group.firstIndex);
      if (earlier > (block?.reports ?? 0)) {
        block = { reports: earlier, group: { startedAt: time, firstIndex: index } };
        blocks.set(group, block);
      }
    }
    if (block) messageGroups.set(message, block.group);
  }
}

function reportsBefore(reports: readonly TurnJoin[], time: number, index: number): number {
  let low = 0;
  let high = reports.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    const report = reports[middle];
    if (report && (report.time < time || (report.time === time && report.index < index))) low = middle + 1;
    else high = middle;
  }
  return low;
}

function isReportOutsideTurns(message: ConversationMessage): boolean {
  return !message.turnId && message.author === "assistant" && itemTypeCountsAsUnread(message.itemType);
}

function isAnswerOfTurn(message: ConversationMessage): boolean {
  const rank = turnMessageRank(message);
  return rank === 4 || (rank === 3 && message.author === "assistant");
}

function joinsTurn(message: ConversationMessage): boolean {
  return message.steered === true && turnMessageRank(message) === 0;
}

function turnJoins(messages: readonly ConversationMessage[]): Map<string, TurnJoin[]> {
  const joins = new Map<string, TurnJoin[]>();
  for (const [index, message] of messages.entries()) {
    if (!message.turnId || !joinsTurn(message)) continue;
    const join = { time: messageTime(message), index };
    const turn = joins.get(message.turnId);
    if (turn) turn.push(join);
    else joins.set(message.turnId, [join]);
  }
  return joins;
}

function turnPart(
  joins: ReadonlyMap<string, readonly TurnJoin[]>,
  message: ConversationMessage,
  time: number,
  index: number,
): number {
  const turn = message.turnId ? joins.get(message.turnId) : undefined;
  if (!turn) return 0;
  return turn.filter((join) => join.time < time || (join.time === time && join.index <= index)).length;
}

function turnQuestionTimes(
  messages: readonly ConversationMessage[],
  timeOf: (message: ConversationMessage) => number,
): Map<string, number> {
  const questionTimes = new Map<string, number>();
  for (const message of messages) {
    if (!message.turnId || !message.questionPrompt) continue;
    const time = timeOf(message);
    questionTimes.set(message.turnId, Math.min(questionTimes.get(message.turnId) ?? time, time));
  }
  return questionTimes;
}

function turnSteerTimes(
  messages: readonly ConversationMessage[],
  questionTimes: ReadonlyMap<string, number>,
  timeOf: (message: ConversationMessage) => number,
): Map<string, number> {
  const userTimes = new Map<string, number[]>();
  for (const message of messages) {
    if (!message.turnId || turnMessageRank(message) !== 0 || joinsTurn(message)) continue;
    const times = userTimes.get(message.turnId) ?? [];
    times.push(timeOf(message));
    userTimes.set(message.turnId, times);
  }
  const steeredAt = new Map<string, number>();
  for (const [turnId, times] of userTimes) {
    times.sort((left, right) => left - right);
    const askedAt = questionTimes.get(turnId);
    const afterQuestion = askedAt === undefined ? undefined : times.find((time) => time > askedAt);
    const steerAt = Math.min(times[1] ?? Number.POSITIVE_INFINITY, afterQuestion ?? Number.POSITIVE_INFINITY);
    if (Number.isFinite(steerAt)) steeredAt.set(turnId, steerAt);
  }
  return steeredAt;
}

function messageTime(message: ConversationMessage): number {
  const timestamp = Date.parse(message.createdAt);
  return Number.isFinite(timestamp) ? timestamp : Number.MAX_SAFE_INTEGER;
}

function turnMessageRank(message: ConversationMessage): 0 | 1 | 2 | 3 | 4 {
  if (message.exchange?.direction === "incoming" || message.author === "user") return 0;
  if (message.author === "system" && message.itemType === NO_ANSWER_NOTICE_ITEM_TYPE) return 4;
  if (message.author === "assistant" && (message.itemType === "commentary" || message.itemType === "plan")) return 1;
  if (message.exchange?.direction === "outgoing") return 2;
  if (message.author === "assistant") return 3;
  if (message.itemType?.startsWith(CUSTOM_WIDGET_EVENT_ITEM_TYPE_PREFIX)) return 3;
  return 2;
}
