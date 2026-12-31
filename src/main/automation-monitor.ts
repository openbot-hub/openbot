import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import type { Routine, RoutineRun } from "@openbot/contracts/ipc";
import type { DeliveryTurnStarts } from "../backend/delivery-turn-start";
import type { RoutineRunPage } from "../backend/routine-store";
import { isoTime } from "./instance-transfer-runs";

const CURSOR_LIMIT = 1024;
const ZONED_TIME = /^(\d{4}-\d{2}-\d{2})T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

export interface MonitorRunsQuery {
  page: RoutineRunPage;
  asOf: string;
}

export function monitorRunsQuery(parameters: URLSearchParams, now: Date): MonitorRunsQuery | null {
  const limitText = parameters.get("limit");
  const limit = limitText === null ? INPUT_LIMITS.routineRunsPage : Number(limitText);
  if (!Number.isInteger(limit) || limit < 1 || limit > INPUT_LIMITS.routineRunsPage) return null;
  const sinceText = parameters.get("since");
  const since = sinceText === null ? undefined : zonedTime(sinceText);
  if (since === null || (since !== undefined && since > now.toISOString())) return null;
  const cursorText = parameters.get("cursor");
  const cursor = cursorText === null ? undefined : decodeCursor(cursorText);
  if (cursor === null || (cursor && cursor.since !== (since ?? null))) return null;
  return {
    asOf: cursor?.asOf ?? now.toISOString(),
    page: {
      limit,
      ...(since === undefined ? {} : { since }),
      ...(cursor ? { before: { createdAt: cursor.createdAt, runId: cursor.runId } } : {}),
    },
  };
}

export function monitorCursor(query: MonitorRunsQuery, last: Pick<RoutineRun, "createdAt" | "id">): string {
  const parts = [query.asOf, query.page.since ?? null, last.createdAt, last.id];
  return Buffer.from(JSON.stringify(parts)).toString("base64url");
}

export function monitorRoutine(routine: Routine) {
  const { id, active, timezone, trigger, missedPolicy, limitPolicy, endsAt, ended, failureHold, pausedByRun } = routine;
  return {
    id,
    active,
    timezone,
    triggerId: trigger.id,
    schedule: trigger.schedule,
    nextRunAt: trigger.nextRunAt,
    ...(missedPolicy === undefined ? {} : { missedPolicy }),
    ...(limitPolicy === undefined ? {} : { limitPolicy }),
    ...(endsAt === undefined ? {} : { endsAt }),
    ...(ended === undefined ? {} : { ended }),
    ...(failureHold === undefined ? {} : { failureHold }),
    ...(pausedByRun === undefined ? {} : { pausedByRun }),
    createdAt: routine.createdAt,
    updatedAt: routine.updatedAt,
  };
}

export function monitorRun(run: RoutineRun, turnStarts: DeliveryTurnStarts | undefined) {
  return {
    id: run.id,
    routineId: run.routineId,
    triggerId: run.triggerId,
    kind: run.kind,
    ...(run.source === undefined ? {} : { source: run.source }),
    scheduledFor: run.scheduledFor,
    status: run.status,
    startedAt: Object.values(turnStarts ?? {}).sort()[0] ?? null,
    createdAt: run.createdAt,
    updatedAt: run.updatedAt,
    ...(run.missed === undefined ? {} : { missed: run.missed }),
    ...(run.quiet === undefined ? {} : { quiet: run.quiet }),
  };
}

function zonedTime(value: string): string | null {
  const day = ZONED_TIME.exec(value)?.[1];
  return day && isoTime(`${day}T00:00:00Z`)?.startsWith(day) ? isoTime(value) : null;
}

function decodeCursor(value: string): { asOf: string; since: string | null; createdAt: string; runId: string } | null {
  if (value.length > CURSOR_LIMIT) return null;
  let parts: unknown;
  try {
    parts = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!Array.isArray(parts)) return null;
  const [asOf, since, createdAt, runId] = parts;
  if (typeof asOf !== "string" || typeof createdAt !== "string" || typeof runId !== "string") return null;
  if (since !== null && (typeof since !== "string" || isoTime(since) !== since)) return null;
  return isoTime(asOf) === asOf && isoTime(createdAt) === createdAt && runId ? { asOf, since, createdAt, runId } : null;
}
