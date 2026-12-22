import { INPUT_LIMITS } from "../input-limits";
import { isBoolean, isDynamicRecord } from "../runtime-values";
import { adminRoute, boolean, fields, identifier, type OptionalRouteCodec, string } from "./admin-wire";

export const ROUTINE_CHECK_IN_CAPABILITY = "routine-check-in-v1";

export const ROUTINE_CHECK_IN_ROUTES = {
  read: "/v1/routine-check-in",
  set: "/v1/routine-check-in/set",
} as const;

const state = fields({ on: boolean });

export const ROUTINE_CHECK_IN_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [ROUTINE_CHECK_IN_ROUTES.read, adminRoute(fields({ agentId: identifier }), state)],
  [
    ROUTINE_CHECK_IN_ROUTES.set,
    adminRoute(
      fields({ agentId: identifier, on: boolean, name: string(INPUT_LIMITS.routineName), timezone: string(128) }),
      state,
    ),
  ],
]);

export function decodeRoutineCheckIn(value: unknown): boolean {
  if (!isDynamicRecord(value) || !isBoolean(value.on)) throw new Error("Invalid check-in response.");
  return value.on;
}
