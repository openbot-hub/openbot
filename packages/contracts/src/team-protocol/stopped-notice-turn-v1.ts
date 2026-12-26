import { NO_ANSWER_NOTICE_ITEM_TYPE, TURN_FAILURE_NOTICE_ITEM_TYPE } from "../ipc-conversation-events";
import { copyJsonValue } from "../json-value";
import { isDynamicRecord } from "../runtime-values";
import { FAILURE_NOTICE_TURN_CAPABILITY } from "./failure-notice-turn-v1";

export const STOPPED_NOTICE_TURN_CAPABILITY = "stopped-notice-turn-v1";

export type StoppedNoticeTurnJson =
  | string
  | number
  | boolean
  | null
  | StoppedNoticeTurnJson[]
  | { [key: string]: StoppedNoticeTurnJson };

const NOTICE_TURN_CAPABILITIES = [
  [NO_ANSWER_NOTICE_ITEM_TYPE, STOPPED_NOTICE_TURN_CAPABILITY],
  [TURN_FAILURE_NOTICE_ITEM_TYPE, FAILURE_NOTICE_TURN_CAPABILITY],
] as const;

type NoticeTypes = ReadonlySet<unknown>;

function isNoticeWithTurn(
  value: { author?: unknown; itemType?: unknown; turnId?: unknown },
  types: NoticeTypes,
): boolean {
  return value.author === "system" && types.has(value.itemType) && value.turnId !== undefined;
}

function hasNoticeWithTurn(value: unknown, types: NoticeTypes): boolean {
  if (Array.isArray(value)) return value.some((item) => hasNoticeWithTurn(item, types));
  if (!isDynamicRecord(value)) return false;
  return isNoticeWithTurn(value, types) || Object.values(value).some((child) => hasNoticeWithTurn(child, types));
}

function withoutTurns(value: StoppedNoticeTurnJson, types: NoticeTypes): StoppedNoticeTurnJson {
  if (Array.isArray(value)) return value.map((item) => withoutTurns(item, types));
  if (value === null || typeof value !== "object") return value;
  if (isNoticeWithTurn(value, types)) {
    const { turnId: _turnId, ...notice } = value;
    return notice;
  }
  const result: { [key: string]: StoppedNoticeTurnJson } = {};
  for (const [key, child] of Object.entries(value)) result[key] = withoutTurns(child, types);
  return result;
}

export function noticeTurnsForPeer<T>(value: T, capabilities: ReadonlySet<string>): T | StoppedNoticeTurnJson {
  const types: NoticeTypes = new Set(
    NOTICE_TURN_CAPABILITIES.flatMap(([itemType, capability]) => (capabilities.has(capability) ? [] : [itemType])),
  );
  if (types.size === 0 || !hasNoticeWithTurn(value, types)) return value;
  return withoutTurns(copyJsonValue(value), types);
}
