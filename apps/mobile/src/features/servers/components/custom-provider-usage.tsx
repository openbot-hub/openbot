import type { CustomProviderUsage, CustomProviderUsageAmounts } from "@openbot/contracts/ipc";
import {
  CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT,
  customProviderUsageFigures,
} from "@openbot/team-client/custom-provider-usage";
import { Button, Typography } from "heroui-native";
import { useState } from "react";
import { View } from "react-native";
import { useCSSVariable } from "uniwind";
import { customProviderUsageUnread } from "@/features/servers/model/custom-provider-usage";
import type { ProviderAdmin } from "@/features/servers/model/provider-admin";
import { SettingsSection } from "@/features/settings/components/settings-content";
import { RetryLine } from "@/shared/components/states/state-views";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { RefreshCw, SlidersHorizontal } from "@/shared/ui/icons";

const ICON_RATIO = 18 / 34;

export function CustomProviderUsageIcon({ size }: { size: number }) {
  const color = String(useCSSVariable("--openbot-text-primary"));
  return (
    <View style={{ width: size, height: size }} className="items-center justify-center">
      <SlidersHorizontal size={Math.round(size * ICON_RATIO)} color={color} />
    </View>
  );
}

export function CustomProviderUsageRows({
  reading,
}: {
  reading: CustomProviderUsageAmounts & Pick<CustomProviderUsage, "unit">;
}) {
  const { t, format } = useText();
  return customProviderUsageFigures(reading, format).map(({ amount, value }, index) => (
    <View key={amount}>
      {index > 0 ? <View className="ml-4 h-px bg-grouped-border" /> : null}
      <View className="flex-row items-baseline justify-between gap-3 px-4 py-3">
        <Typography.Paragraph numberOfLines={1} className="shrink">
          {t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[amount])}
        </Typography.Paragraph>
        <Typography.Paragraph style={{ fontVariant: ["tabular-nums"] }}>{value}</Typography.Paragraph>
      </View>
    </View>
  ));
}

export function CustomProviderUsageSection({
  reading,
  iconSize,
  usage,
}: {
  reading: CustomProviderUsage;
  iconSize: number;
  usage: ProviderAdmin["customUsage"] | undefined;
}) {
  const { t } = useText();
  const muted = String(useCSSVariable("--openbot-text-grouped-secondary"));
  const [refreshing, setRefreshing] = useState(false);
  const [failed, setFailed] = useState(false);
  const unread = customProviderUsageUnread(reading, t);

  async function refresh() {
    if (!usage || refreshing) return;
    void haptics.impact("soft");
    setRefreshing(true);
    setFailed(!(await usage.refresh(reading.id).catch(() => false)));
    setRefreshing(false);
  }

  return (
    <SettingsSection>
      <View className="min-h-14 flex-row items-center gap-3 px-4 py-3">
        <CustomProviderUsageIcon size={iconSize} />
        <Typography.Paragraph className="min-w-0 flex-1 font-semibold" numberOfLines={1}>
          {reading.name}
        </Typography.Paragraph>
        {usage ? (
          <Button
            isIconOnly
            variant="ghost"
            size="sm"
            isDisabled={refreshing}
            accessibilityLabel={t("common.refresh")}
            onPress={() => void refresh()}
          >
            <RefreshCw color={muted} size={18} />
          </Button>
        ) : null}
      </View>
      {unread ? (
        <View className="px-4 py-3">
          <Typography.Paragraph className="text-grouped-secondary">{unread}</Typography.Paragraph>
        </View>
      ) : (
        <CustomProviderUsageRows reading={reading} />
      )}
      {failed && !unread ? (
        <View className="px-4 py-3">
          <RetryLine
            message={t("mobile.server.planLimits.readFailed")}
            retrying={refreshing}
            onRetry={() => void refresh()}
          />
        </View>
      ) : null}
    </SettingsSection>
  );
}
