import {
  type AccountUsage,
  type AgentProviderStatus,
  type AgentSummary,
  DEFAULT_PROVIDER_ACCOUNT_ID,
  type UsageReading,
} from "@openbot/contracts/ipc";
import { usageWithoutMoney } from "@openbot/contracts/team-protocol/usage-money-v1";
import {
  type PlanLimitListedWindow,
  planLimitRows,
  planLimitWindowKind,
  sharedLoginAccountId,
} from "@openbot/team-client/plan-limits";
import { z } from "zod";
import { type AgentAccountChoice, agentAccountUse } from "./agent-account-use";

export const READ_USAGE_TOOL = "read_usage";

export const readUsageToolSchema = z.object({}).strict();

const ACCOUNTS_LEFT_OUT_NOTE =
  "Some connected accounts are not in this list, because people with the Member role can see agents on this server. Do not report them as failed, signed out or removed. Tell the user that the usage rings at the edge of the main OpenBot window (Plan limits on the phone) show each account they can see.";

export interface UsageToolRequest {
  usage: AccountUsage;
  statuses: readonly AgentProviderStatus[];
  reader: Pick<AgentSummary, "provider" | "providerAccountId">;
  onlyAccountsOf: readonly AgentAccountChoice[] | null;
}

function usageOfAccounts({
  usage,
  statuses,
  onlyAccountsOf,
}: Pick<UsageToolRequest, "usage" | "statuses" | "onlyAccountsOf">): AccountUsage {
  if (!onlyAccountsOf) return usage;
  const mayRead = agentAccountUse(onlyAccountsOf, [...statuses]);
  return {
    limits: usageWithoutMoney(usage).limits.filter(
      (limit) => limit.accountId === undefined || mayRead(limit.id, limit.accountId),
    ),
  };
}

export function usageCardReading({
  usage,
  statuses,
  reader,
  onlyAccountsOf,
  membersCanOpenChat,
}: UsageToolRequest & { membersCanOpenChat: boolean }): UsageReading {
  const asked = usageWithoutMoney(usageOfAccounts({ usage, statuses, onlyAccountsOf }));
  if (!membersCanOpenChat) return asked;
  const shown = usageOfAccounts({ usage, statuses, onlyAccountsOf: [reader] });
  return planLimitRows(shown).length < planLimitRows(asked).length ? { ...shown, accountsLeftOut: true } : shown;
}

export function accountsLeftOutNote({
  usage,
  statuses,
  onlyAccountsOf,
}: Pick<UsageToolRequest, "usage" | "statuses" | "onlyAccountsOf">): { accountsNote?: string } {
  const listed = planLimitRows(usageOfAccounts({ usage, statuses, onlyAccountsOf }));
  return listed.length < planLimitRows(usageWithoutMoney(usage)).length ? { accountsNote: ACCOUNTS_LEFT_OUT_NOTE } : {};
}

export function usageToolPayload({ usage, statuses, reader, onlyAccountsOf }: UsageToolRequest) {
  const rows = planLimitRows(usageOfAccounts({ usage, statuses, onlyAccountsOf }));
  const read = new Set<string>(rows.map((row) => row.provider));
  const notReported = statuses
    .filter((status) => !status.off && status.state === "available" && !read.has(status.id))
    .map((status) => status.id);
  return {
    accounts: rows.map((row) => {
      const id = row.accountId ?? DEFAULT_PROVIDER_ACCOUNT_ID;
      const accounts = statuses.find((status) => status.id === row.provider)?.accounts;
      const label = accounts?.find((account) => account.id === id)?.label;
      const sharesQuota =
        sharedLoginAccountId(accounts) === id &&
        rows.some((other) => other.provider === row.provider && other.accountId === null);
      const yours =
        reader.provider === row.provider && (reader.providerAccountId ?? DEFAULT_PROVIDER_ACCOUNT_ID) === id;
      return {
        provider: row.provider,
        providerAccountId: id,
        ...(label && !onlyAccountsOf ? { label } : {}),
        ...(yours ? { yours: true as const } : {}),
        ...(sharesQuota ? { sharesQuotaWith: DEFAULT_PROVIDER_ACCOUNT_ID } : {}),
        ...(row.unavailable
          ? {
              unavailable: row.unavailable,
              ...(row.readFailedReason ? { reason: row.readFailedReason } : {}),
              ...(row.readFailedCause ? { cause: row.readFailedCause } : {}),
            }
          : { windows: row.listedWindows.map(usageWindow) }),
        ...(row.money.length > 0 ? { money: row.money } : {}),
      };
    }),
    ...(notReported.length > 0 ? { notReported } : {}),
  };
}

function usageWindow(window: PlanLimitListedWindow) {
  return {
    window: windowName(window.durationMins),
    ...(window.group ? { models: window.group.name } : window.pool ? { models: window.pool } : {}),
    percentLeft: window.remainingPercent,
    ...(window.resetsAt === null ? {} : { resetsAt: new Date(window.resetsAt * 1_000).toISOString() }),
  };
}

function windowName(durationMins: number | null): string {
  const name = planLimitWindowKind(durationMins);
  switch (name.kind) {
    case "fiveHour":
      return "5 hours";
    case "hours":
      return `${name.hours} hours`;
    case "minutes":
      return `${name.minutes} minutes`;
    default:
      return name.kind;
  }
}
