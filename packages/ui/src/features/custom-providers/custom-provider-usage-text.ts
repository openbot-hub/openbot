import type { CustomProviderUsage, CustomProviderUsageAmount } from "@openbot/contracts/ipc";
import {
  CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT,
  customProviderUsageFigures,
} from "@openbot/team-client/custom-provider-usage";
import { USAGE_READ_FAILED_CAUSE_TEXT } from "@openbot/team-client/plan-limits";
import type { TextValue } from "../../text";

type UsageText = Pick<TextValue, "t" | "format">;

export function customProviderUsageText(
  reading: Pick<CustomProviderUsage, CustomProviderUsageAmount | "unit">,
  { t, format }: UsageText,
): string {
  return customProviderUsageFigures(reading, format)
    .map(({ amount, value }) =>
      t("account.usage.row.money", { label: t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[amount]), amount: value }),
    )
    .join(" · ");
}

export function customProviderUsageUnread(reading: CustomProviderUsage, t: UsageText["t"]): string | null {
  if (!reading.readFailed) return null;
  return reading.readFailedCause
    ? t(USAGE_READ_FAILED_CAUSE_TEXT[reading.readFailedCause], { provider: reading.name })
    : t("account.usage.readFailed");
}
