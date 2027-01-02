import type { CustomProviderUsage } from "@openbot/contracts/ipc";
import {
  CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT,
  customProviderUsageFigures,
} from "@openbot/team-client/custom-provider-usage";
import { USAGE_READ_FAILED_CAUSE_TEXT } from "@openbot/team-client/plan-limits";
import type { MobileText } from "@/shared/lib/text";

type UsageText = Pick<MobileText, "t" | "format">;

export function customProviderUsageUnread(reading: CustomProviderUsage, t: UsageText["t"]): string | null {
  if (!reading.readFailed) return null;
  return reading.readFailedCause
    ? t(USAGE_READ_FAILED_CAUSE_TEXT[reading.readFailedCause], { provider: reading.name })
    : t("mobile.server.planLimits.readFailed");
}

export function customProviderUsageSummary(reading: CustomProviderUsage, { t, format }: UsageText): string {
  return (
    customProviderUsageUnread(reading, t) ??
    customProviderUsageFigures(reading, format)
      .map(({ amount, value }) => `${t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[amount])} ${value}`)
      .join(", ")
  );
}
