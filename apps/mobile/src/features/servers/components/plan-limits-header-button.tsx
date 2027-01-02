import type { CustomProviderUsage } from "@openbot/contracts/ipc";
import type { PlanLimitListedWindow, PlanLimitRow, PlanLimits } from "@openbot/team-client/plan-limits";
import { router } from "expo-router";
import { Typography } from "heroui-native";
import { Pressable, View, type ViewStyle } from "react-native";
import { Touchable } from "react-native-gesture-handler";
import { CustomProviderUsageIcon } from "@/features/servers/components/custom-provider-usage";
import { customProviderUsageSummary } from "@/features/servers/model/custom-provider-usage";
import {
  lowestPlanLimitsFirst,
  mostLeftAccountPerProvider,
  planLimitListedWindowLabel,
  planLimitMoney,
  planLimitName,
  planLimitUnavailableText,
  planLimitWindowLabel,
} from "@/features/servers/model/plan-limits";
import { haptics } from "@/shared/lib/haptics";
import { isAndroid } from "@/shared/lib/platform";
import { useText } from "@/shared/lib/text";
import { END_X } from "@/shared/lib/text-direction";
import { PlanLimitRing } from "./plan-limit-ring";

const RING_SIZE = 30;
const OVERLAP = 8;
const CUTOUT_GAP = 2;
const HEADER_RIPPLE = { borderless: true, radius: 24 } as const;

function lowestListedWindow(row: PlanLimitRow): PlanLimitListedWindow | undefined {
  return row.listedWindows.reduce<PlanLimitListedWindow | undefined>(
    (lowest, window) => (lowest === undefined || window.remainingPercent < lowest.remainingPercent ? window : lowest),
    undefined,
  );
}

export function PlanLimitsHeaderButton({
  serverId,
  rows,
  customProviders,
  accounts,
  disabled,
  androidGlass,
}: {
  serverId: string;
  rows: readonly PlanLimitRow[];
  customProviders: readonly CustomProviderUsage[];
  accounts: PlanLimits["accounts"];
  disabled: boolean;
  androidGlass: ViewStyle;
}) {
  const text = useText();
  const { t } = text;
  const lowest = lowestPlanLimitsFirst(rows);
  const shown = mostLeftAccountPerProvider(rows).slice(0, 2);
  const more = isAndroid && shown.length > 0 ? rows.length - shown.length + customProviders.length : 0;
  const planSummary = lowest.map((row) => {
    if (row.unavailable) return `${planLimitName(row, accounts, t)} ${planLimitUnavailableText(row, t)}`;
    const window = lowestListedWindow(row);
    if (!window && row.money.length > 0)
      return `${planLimitName(row, accounts, t)} ${planLimitMoney(row, text)
        .map(({ label, amount }) => `${label} ${amount}`)
        .join(", ")}`;
    return `${planLimitName(row, accounts, t)} ${t("mobile.server.planLimits.windowLeft", {
      window: window ? planLimitListedWindowLabel(window, t) : planLimitWindowLabel(null, t),
      percent: window?.remainingPercent ?? row.remainingPercent,
    })}`;
  });
  const customSummary = customProviders.map(
    (reading) => `${reading.name} ${customProviderUsageSummary(reading, text)}`,
  );
  const summary = [...planSummary, ...customSummary].join(", ");
  const single = shown.length <= 1 && more === 0;
  const content = (
    <View
      className={
        single
          ? isAndroid
            ? "size-10 items-center justify-center"
            : "size-9 items-center justify-center"
          : "h-10 flex-row items-center px-1.5"
      }
    >
      {shown.length === 0 ? <CustomProviderUsageIcon size={RING_SIZE} /> : null}
      {shown.map((row, index) => (
        <View key={`${row.provider}-${row.accountId ?? ""}`} style={index > 0 ? { marginLeft: -OVERLAP } : undefined}>
          <PlanLimitRing
            row={row}
            size={RING_SIZE}
            cutout={
              index > 0
                ? {
                    cx: END_X === 1 ? OVERLAP - RING_SIZE / 2 : RING_SIZE * 1.5 - OVERLAP,
                    cy: RING_SIZE / 2,
                    r: RING_SIZE / 2 + CUTOUT_GAP,
                  }
                : undefined
            }
          />
        </View>
      ))}
      {more > 0 ? (
        <Typography className="pr-1 pl-1.5 font-semibold text-text-secondary" type="body-sm">
          {t("mobile.server.planLimits.more", { number: more })}
        </Typography>
      ) : null}
    </View>
  );
  const label = t("mobile.server.planLimits.button", { summary });
  const openPlanLimits = () => {
    void haptics.impact("soft");
    router.push({ pathname: "/plan-limits", params: { serverId } });
  };
  if (!isAndroid)
    return (
      <Touchable
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        disabled={disabled}
        activeOpacity={0.6}
        hitSlop={4}
        onPress={openPlanLimits}
      >
        {content}
      </Touchable>
    );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      android_ripple={HEADER_RIPPLE}
      className="h-12 justify-center rounded-full"
      hitSlop={4}
      onPress={openPlanLimits}
    >
      <View className="overflow-hidden rounded-full" style={androidGlass}>
        {content}
      </View>
    </Pressable>
  );
}
