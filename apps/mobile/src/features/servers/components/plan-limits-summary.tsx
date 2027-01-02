import type { CustomProviderUsage } from "@openbot/contracts/ipc";
import {
  CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT,
  customProviderUsageFigures,
} from "@openbot/team-client/custom-provider-usage";
import type { PlanLimitRow, PlanLimits } from "@openbot/team-client/plan-limits";
import { Typography } from "heroui-native";
import { View } from "react-native";
import { CustomProviderUsageIcon } from "@/features/servers/components/custom-provider-usage";
import { PLAN_LIMIT_TONE_TEXT, PlanLimitRing } from "@/features/servers/components/plan-limit-ring";
import { PlanLimitSameAccount } from "@/features/servers/components/plan-limit-same-account";
import { customProviderUsageUnread } from "@/features/servers/model/custom-provider-usage";
import {
  lowestPlanLimitsFirst,
  PLAN_LIMIT_RESET_FORMAT,
  planLimitListedWindowLabel,
  planLimitMoney,
  planLimitName,
  planLimitResetDate,
  planLimitSameAccountText,
  planLimitUnavailableText,
  planLimitWindowKey,
  usePlanLimits,
} from "@/features/servers/model/plan-limits";
import { SettingsSection } from "@/features/settings/components/settings-content";
import { useText } from "@/shared/lib/text";

const RING_SIZE = 34;
const RING_GAP = 12;

export function PlanLimitsSummary({ serverId }: { serverId: string }) {
  const { t } = useText();
  const { rows, customProviders, accounts } = usePlanLimits(serverId);
  if (rows.length === 0 && customProviders.length === 0) return null;
  return (
    <SettingsSection title={t("mobile.server.planLimits.title")} footer={t("mobile.server.usage.planLimitsNote")}>
      {lowestPlanLimitsFirst(rows).map((row) => (
        <View key={`${row.provider}-${row.accountId ?? ""}`} className="px-4 py-3">
          <PlanLimitDetails row={row} accounts={accounts} />
        </View>
      ))}
      {customProviders.map((reading) => (
        <View key={reading.id} className="px-4 py-3">
          <CustomProviderUsageDetails reading={reading} />
        </View>
      ))}
    </SettingsSection>
  );
}

function CustomProviderUsageDetails({ reading }: { reading: CustomProviderUsage }) {
  const { t, format } = useText();
  const unread = customProviderUsageUnread(reading, t);
  return (
    <View className="gap-1">
      <Typography.Paragraph className="font-semibold" numberOfLines={1} style={{ marginLeft: RING_SIZE + RING_GAP }}>
        {reading.name}
      </Typography.Paragraph>
      <View className="flex-row items-center" style={{ gap: RING_GAP }}>
        <CustomProviderUsageIcon size={RING_SIZE} />
        <View className="min-w-0 flex-1 gap-1">
          {unread ? (
            <Typography type="body-sm" className="text-grouped-secondary">
              {unread}
            </Typography>
          ) : (
            customProviderUsageFigures(reading, format).map(({ amount, value }) => (
              <Typography key={amount} type="body-sm" style={{ fontVariant: ["tabular-nums"] }}>
                {`${t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[amount])} ${value}`}
              </Typography>
            ))
          )}
        </View>
      </View>
    </View>
  );
}

export function PlanLimitDetails({ row, accounts }: { row: PlanLimitRow; accounts: PlanLimits["accounts"] }) {
  const text = useText();
  const { t, format } = text;
  return (
    <View className="gap-1">
      <Typography.Paragraph className="font-semibold" numberOfLines={1} style={{ marginLeft: RING_SIZE + RING_GAP }}>
        {planLimitName(row, accounts, t)}
      </Typography.Paragraph>
      <View className="flex-row items-center" style={{ gap: RING_GAP }}>
        <PlanLimitRing row={row} size={RING_SIZE} />
        <View className="min-w-0 flex-1 gap-1">
          <PlanLimitSameAccount text={planLimitSameAccountText(row, accounts, t)} />
          {row.unavailable ? (
            <Typography type="body-sm" className="text-grouped-secondary">
              {planLimitUnavailableText(row, t)}
            </Typography>
          ) : null}
          {row.listedWindows.map((window, index) => {
            const resetsAt = planLimitResetDate(window);
            return (
              <View
                key={planLimitWindowKey(window, index)}
                className="flex-row flex-wrap items-baseline justify-between gap-x-3"
              >
                <Typography
                  type="body-sm"
                  className={PLAN_LIMIT_TONE_TEXT[window.tone]}
                  style={{ fontVariant: ["tabular-nums"] }}
                >
                  {t("mobile.server.planLimits.windowLeft", {
                    window: planLimitListedWindowLabel(window, t),
                    percent: window.remainingPercent,
                  })}
                </Typography>
                {resetsAt ? (
                  <Typography type="body-xs" className="text-grouped-secondary">
                    {t("mobile.server.planLimits.resetsAt", {
                      time: format.date(resetsAt, PLAN_LIMIT_RESET_FORMAT),
                    })}
                  </Typography>
                ) : null}
              </View>
            );
          })}
          {planLimitMoney(row, text).map(({ label, amount }) => (
            <Typography key={`${label}-${amount}`} type="body-sm" style={{ fontVariant: ["tabular-nums"] }}>
              {`${label} ${amount}`}
            </Typography>
          ))}
        </View>
      </View>
    </View>
  );
}
