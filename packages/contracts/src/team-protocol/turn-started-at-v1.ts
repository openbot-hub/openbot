import { isBoundedString } from "../ipc-bounded-values";
import { isConversationSnapshot } from "../ipc-conversations";
import { copyJsonValue } from "../json-value";
import { isDynamicRecord, isString, isValueArray } from "../runtime-values";
import { AGENT_TASKS_ROUTES } from "./agent-tasks-v1";
import type { OptionalTeamEvent } from "./optional-events";
import { teamRoutePathname } from "./route-pathname";
import type { TeamProtocolV7BaseJsonObject, TeamProtocolV7BaseJsonValue } from "./v7-base";

export const TEAM_TURN_STARTED_AT_CAPABILITY = "turn-started-at-v1";

interface MessageTimes {
  turnStartedAt?: string;
  sentAt?: string;
}

export function sentTime(source: unknown): { sentAt?: string } {
  if (!isDynamicRecord(source) || source.sentAt === undefined) return {};
  if (!isBoundedString(source.sentAt, 160)) throw new Error("Invalid conversation message sent time.");
  return { sentAt: source.sentAt };
}

function messageTimesById(source: unknown): Map<string, MessageTimes> {
  const times = new Map<string, MessageTimes>();
  if (!isDynamicRecord(source)) return times;
  const fromMessages = isValueArray(source.messages) ? source.messages : [];
  const fromReferences = isDynamicRecord(source.references) ? Object.values(source.references) : [];
  for (const message of [...fromMessages, ...fromReferences]) {
    if (!isDynamicRecord(message) || !isString(message.id)) continue;
    const { turnStartedAt } = message;
    if (turnStartedAt === undefined && message.sentAt === undefined) continue;
    if (turnStartedAt !== undefined && !isBoundedString(turnStartedAt, 160))
      throw new Error("Invalid conversation turn start.");
    times.set(message.id, { ...(turnStartedAt === undefined ? {} : { turnStartedAt }), ...sentTime(message) });
  }
  return times;
}

export function withConversationTurnStarts(
  projected: TeamProtocolV7BaseJsonValue,
  source: unknown,
): TeamProtocolV7BaseJsonValue {
  if (!isDynamicRecord(projected)) return projected;
  const times = messageTimesById(source);
  if (times.size === 0) return projected;
  const withTimes = (message: TeamProtocolV7BaseJsonValue): TeamProtocolV7BaseJsonValue => {
    if (!isDynamicRecord(message) || !isString(message.id)) return message;
    return { ...message, ...times.get(message.id) };
  };
  const result: TeamProtocolV7BaseJsonObject = { ...projected };
  if (Array.isArray(result.messages)) result.messages = result.messages.map(withTimes);
  if (isDynamicRecord(result.references)) {
    result.references = Object.fromEntries(
      Object.entries(result.references).map(([id, value]) => [id, withTimes(value)]),
    );
  }
  return result;
}

export function withConversationDeltaSentAt(
  projected: TeamProtocolV7BaseJsonValue,
  source: unknown,
): TeamProtocolV7BaseJsonValue {
  return isDynamicRecord(projected) ? { ...projected, ...sentTime(source) } : projected;
}

export function withAgentTaskTurnStarts(
  path: string,
  projected: TeamProtocolV7BaseJsonValue,
  source: unknown,
): TeamProtocolV7BaseJsonValue {
  return teamRoutePathname(path) === AGENT_TASKS_ROUTES.read
    ? withConversationTurnStarts(projected, source)
    : projected;
}

export function withAgentTaskEventTurnStarts(event: OptionalTeamEvent, source: unknown): OptionalTeamEvent {
  if (event.type === "agent-task-conversation-delta") return { ...event, ...sentTime(source) };
  if (event.type !== "agent-task-conversation" || !isDynamicRecord(source)) return event;
  const projected: TeamProtocolV7BaseJsonValue = copyJsonValue(event.snapshot);
  const snapshot = withConversationTurnStarts(projected, source.snapshot);
  if (!isConversationSnapshot(snapshot)) throw new Error("Invalid agent task conversation event.");
  return { ...event, snapshot };
}
