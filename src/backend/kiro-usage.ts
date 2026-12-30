import type { ClientSideConnection, InitializeResponse } from "@agentclientprotocol/sdk";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import type { AccountRateLimitsReadResult } from "./protocol";
import {
  type ProviderClientOperationError,
  providerCall,
  providerFailure,
  providerSync,
} from "./provider-client-effects";

const METHOD = "_kiro/account/getUsage";
const bounded = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value >= 0;

function poolRemaining(entries: unknown): number | null {
  if (!Array.isArray(entries)) return null;
  let left = 0;
  for (const grant of entries) {
    if (!isDynamicRecord(grant) || grant.hasLimit === false) return null;
    const cap = grant.total ?? grant.limit;
    if (!bounded(cap) || !bounded(grant.used)) return null;
    left += Math.max(0, cap - grant.used);
  }
  return bounded(left) ? left : null;
}

function grantsRemaining(data: unknown): number | null {
  if (!isDynamicRecord(data)) return null;
  const rows = Array.isArray(data.usageBreakdowns) ? data.usageBreakdowns : [];
  const remaining = (type: string, grants: unknown) => {
    const summaries = rows.filter((entry) => isDynamicRecord(entry) && entry.resourceType === type);
    return poolRemaining(summaries.length ? summaries : grants);
  };
  const bonus = remaining("BONUS_CREDIT", data.bonusCredits);
  const addOn = remaining("ADD_ON_CREDIT", data.addOnCredits);
  return bonus !== null && addOn !== null && bounded(bonus + addOn) ? bonus + addOn : null;
}

export function kiroRateLimits(reply: unknown): AccountRateLimitsReadResult {
  if (!isDynamicRecord(reply) || reply.success === false || !isDynamicRecord(reply.data)) {
    throw new Error("Kiro did not return account usage.");
  }
  const data = reply.data;
  if (!Array.isArray(data.usageBreakdowns)) throw new Error("Kiro did not report a plan allowance.");
  const credits = data.usageBreakdowns.filter(
    (item) =>
      isDynamicRecord(item) &&
      (item.resourceType === "CREDIT" || (item.resourceType == null && item.displayName === "Credits")),
  );
  if (credits.length !== 1) throw new Error("Kiro did not report a single plan credit allowance.");
  const pool = credits[0];
  if (
    !isDynamicRecord(pool) ||
    pool.hasLimit === false ||
    !bounded(pool.used) ||
    !bounded(pool.limit) ||
    pool.limit === 0
  ) {
    throw new Error("Kiro did not report a bounded plan allowance.");
  }
  const rawReset = typeof data.billingCycleReset === "string" ? data.billingCycleReset : "";
  const date = rawReset.slice(0, 10);
  const midnight = Date.parse(`${date}T00:00:00Z`);
  const validDate =
    /^\d{4}-\d{2}-\d{2}$/u.test(date) &&
    Number.isFinite(midnight) &&
    new Date(midnight).toISOString().slice(0, 10) === date;
  const time = Date.parse(rawReset);
  const validTimestamp =
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/u.test(rawReset) && Number.isFinite(time);
  const resetsOn = validDate && (rawReset === date || validTimestamp) ? date : null;
  const instant = resetsOn && validTimestamp ? time / 1000 : null;
  return {
    rateLimits: {
      limitId: "kiro",
      primary: { usedPercent: Math.min(1, pool.used / pool.limit) * 100, resetsAt: instant, windowDurationMins: null },
    },
    rateLimitsByLimitId: null,
    planCredits: {
      used: pool.used,
      limit: pool.limit,
      plan:
        typeof data.planName === "string" && data.planName.length <= 120 && !/\p{Cc}/u.test(data.planName)
          ? data.planName
          : null,
      resetsOn,
      overagesEnabled: typeof data.overagesEnabled === "boolean" ? data.overagesEnabled : null,
      ...(bounded(pool.currentOverages) ? { overageUsed: pool.currentOverages } : {}),
      ...(bounded(pool.overageCharges) && typeof pool.currency === "string" && /^[A-Z]{3}$/u.test(pool.currency)
        ? { overageCharge: { amount: pool.overageCharges, currency: pool.currency } }
        : {}),
      extraRemaining: grantsRemaining(data),
    },
  };
}

export function readKiroUsage(
  connection: Pick<ClientSideConnection, "extMethod">,
  init: InitializeResponse | null,
  readLegacy?: () => Effect.Effect<AccountRateLimitsReadResult, ProviderClientOperationError>,
) {
  const extensions = init?.agentCapabilities?._meta?.kiro;
  if (
    !isDynamicRecord(extensions) ||
    !Array.isArray(extensions.extensionMethods) ||
    !extensions.extensionMethods.includes(METHOD)
  ) {
    return readLegacy?.() ?? Effect.fail(providerFailure(new Error("This Kiro CLI does not advertise account usage.")));
  }
  return providerCall(() => connection.extMethod(METHOD, {})).pipe(
    Effect.flatMap((reply) => providerSync(() => kiroRateLimits(reply))),
  );
}
