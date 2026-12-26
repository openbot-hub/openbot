import type { ConversationSubagent } from "../ipc-conversation-subagents";
import { isConversationSubagents } from "../ipc-conversation-subagents";
import { isConversationSnapshot } from "../ipc-conversations";
import { copyJsonValue } from "../json-value";
import { type DynamicRecord, isDynamicRecord, isString, isValueArray } from "../runtime-values";
import { AGENT_TASK_CONVERSATION_CHANGES_CAPABILITY } from "./agent-task-conversation-changes-v1";
import { AGENT_TASKS_ROUTES } from "./agent-tasks-v1";
import { AGENT_THREAD_PAGES_ROUTES } from "./agent-thread-pages-v1";
import { MESSAGE_PINS_ROUTES } from "./message-pins-v1";
import type { OptionalTeamEvent } from "./optional-events";
import { teamRoutePathname } from "./route-pathname";
import { TEAM_SUBAGENTS_CAPABILITY, withConversationSubagents } from "./subagents-v1";
import { decodeTeamProtocolV2Json, type TeamProtocolV2Json } from "./webrtc-framing";

export const THREAD_SUBAGENT_STEPS_BYTES_LIMIT = 256 * 1024;

const FIELD_NAME_BYTES = 16;
const NESTED_CONVERSATION_ROUTES: ReadonlySet<string> = new Set([
  AGENT_THREAD_PAGES_ROUTES.readOlder,
  MESSAGE_PINS_ROUTES.readThread,
]);

export function takesThreadSubagents(capabilities: ReadonlySet<string>): boolean {
  return capabilities.has(TEAM_SUBAGENTS_CAPABILITY) && capabilities.has(AGENT_TASK_CONVERSATION_CHANGES_CAPABILITY);
}

export function isThreadConversationRoute(path: string): boolean {
  const route = teamRoutePathname(path);
  return route === AGENT_TASKS_ROUTES.read || NESTED_CONVERSATION_ROUTES.has(route);
}

export function withThreadRouteSubagents(
  path: string,
  projected: TeamProtocolV2Json,
  source: unknown,
): TeamProtocolV2Json {
  const route = teamRoutePathname(path);
  if (route === AGENT_TASKS_ROUTES.read) return withConversationSubagents(projected, source);
  if (!NESTED_CONVERSATION_ROUTES.has(route) || !isDynamicRecord(projected) || !isDynamicRecord(source))
    return projected;
  const { conversation } = projected;
  if (conversation === undefined) return projected;
  return { ...projected, conversation: withConversationSubagents(conversation, source.conversation) };
}

export function withThreadEventSubagents(event: OptionalTeamEvent, source: unknown): OptionalTeamEvent {
  if (event.type !== "agent-task-conversation" || !isDynamicRecord(source)) return event;
  const snapshot = withConversationSubagents(copyJsonValue(event.snapshot), source.snapshot);
  if (!isConversationSnapshot(snapshot)) throw new Error("Invalid agent task conversation event.");
  return { ...event, snapshot };
}

function threadMessages(value: unknown): DynamicRecord[] {
  if (!isDynamicRecord(value)) return [];
  const conversation = value.snapshot ?? value.conversation ?? value;
  if (!isDynamicRecord(conversation) || !isValueArray(conversation.messages)) return [];
  return conversation.messages.filter(isDynamicRecord);
}

function jsonBytes(value: unknown): number {
  return new TextEncoder().encode(JSON.stringify(value)).byteLength + FIELD_NAME_BYTES;
}

function newestSubagentsWithin(source: unknown, maximumBytes: number): Map<string, ConversationSubagent[]> {
  const kept = new Map<string, ConversationSubagent[]>();
  let bytes = 0;
  for (const { id, subagents } of threadMessages(source).reverse()) {
    if (!isString(id) || !isConversationSubagents(subagents)) continue;
    const fullBytes = bytes + jsonBytes(subagents);
    const keepsSteps = fullBytes <= Math.min(maximumBytes, THREAD_SUBAGENT_STEPS_BYTES_LIMIT);
    const sent = keepsSteps ? subagents : subagents.map((subagent) => ({ ...subagent, prompt: null, steps: [] }));
    bytes = keepsSteps ? fullBytes : bytes + jsonBytes(sent);
    if (bytes > maximumBytes) break;
    kept.set(id, sent);
  }
  return kept;
}

export function withThreadSubagentsWithin(encoded: string, source: unknown, maximumBytes: number): string {
  const kept = newestSubagentsWithin(source, maximumBytes - new TextEncoder().encode(encoded).byteLength);
  if (kept.size === 0) return encoded;
  const value = decodeTeamProtocolV2Json(JSON.parse(encoded));
  for (const message of threadMessages(value)) {
    const subagents = isString(message.id) ? kept.get(message.id) : undefined;
    if (subagents) Object.assign(message, { subagents });
  }
  return JSON.stringify(value);
}
