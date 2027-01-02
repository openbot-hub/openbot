import {
  currentDashboardMonth,
  currentDashboardYear,
  dashboardFilterChanges,
  formatDashboardMonth,
  orderDashboardFilters,
  stepDashboardMonth,
  stepDashboardYear,
} from "@openbot/contracts/dashboard-filters";
import type { DashboardFilter } from "@openbot/contracts/ipc";
import { Button } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { useMemo } from "react";
import { ScrollView, View } from "react-native";
import { useUniwind } from "uniwind";
import { type MenuAction, MenuView } from "@/shared/components/menu-view";
import { isAndroid } from "@/shared/lib/platform";
import { useText } from "@/shared/lib/text";
import { RotateCcw } from "@/shared/ui/icons";

const ALL_ACTION = "__all__";
const VALUE_PREFIX = "val:";

function displayValue(
  filter: DashboardFilter,
  allText: string,
  formatDate: (date: Date, options?: Intl.DateTimeFormatOptions) => string,
): string {
  if (filter.value === null) return allText;
  if (filter.kind === "month") return formatDashboardMonth(filter.value, formatDate);
  if (filter.kind === "select") {
    return filter.options?.find((option) => option.value === filter.value)?.label ?? filter.value;
  }
  return filter.value;
}

function monthChoices(
  current: string | null,
  t: ReturnType<typeof useText>["t"],
  formatDate: ReturnType<typeof useText>["format"]["date"],
): MenuAction[] {
  const now = currentDashboardMonth();
  const prev = stepDashboardMonth(now, -1);
  const next = stepDashboardMonth(current ?? now, 1);
  const back = stepDashboardMonth(current ?? now, -1);
  const values = [now, prev, back, next].filter((value, index, list) => list.indexOf(value) === index);
  return [
    { id: ALL_ACTION, title: t("dashboard.filters.all"), state: current === null ? "on" : "off" },
    ...values.map(
      (value): MenuAction => ({
        id: `${VALUE_PREFIX}${value}`,
        title: formatDashboardMonth(value, formatDate),
        state: current === value ? "on" : "off",
      }),
    ),
  ];
}

function yearChoices(current: string | null, t: ReturnType<typeof useText>["t"]): MenuAction[] {
  const now = currentDashboardYear();
  const base = [now, stepDashboardYear(now, -1), stepDashboardYear(now, -2), stepDashboardYear(now, 1)];
  const values = (current ? [current, ...base] : base).filter((value, index, list) => list.indexOf(value) === index);
  return [
    { id: ALL_ACTION, title: t("dashboard.filters.all"), state: current === null ? "on" : "off" },
    ...values.map(
      (value): MenuAction => ({
        id: `${VALUE_PREFIX}${value}`,
        title: value,
        state: current === value ? "on" : "off",
      }),
    ),
  ];
}

function selectChoices(filter: DashboardFilter, t: ReturnType<typeof useText>["t"]): MenuAction[] {
  return [
    { id: ALL_ACTION, title: t("dashboard.filters.all"), state: filter.value === null ? "on" : "off" },
    ...(filter.options ?? []).map(
      (option): MenuAction => ({
        id: `${VALUE_PREFIX}${option.value}`,
        title: option.label ?? option.value,
        state: filter.value === option.value ? "on" : "off",
      }),
    ),
  ];
}

function FilterChip({
  filter,
  canChange,
  onSet,
}: {
  filter: DashboardFilter;
  canChange: boolean;
  onSet: (value: string | null) => void;
}) {
  const { t, format } = useText();
  const { theme } = useUniwind();
  const shown = displayValue(filter, t("dashboard.filters.all"), format.date);
  const actions = useMemo<MenuAction[]>(() => {
    if (filter.kind === "month") return monthChoices(filter.value, t, format.date);
    if (filter.kind === "year") return yearChoices(filter.value, t);
    return selectChoices(filter, t);
  }, [filter, t, format.date]);
  const label = `${filter.label}: ${shown}`;
  const chip = (
    <Button
      size="sm"
      variant={filter.value === null ? "secondary" : "primary"}
      isDisabled={!canChange}
      accessibilityLabel={label}
    >
      <Button.Label numberOfLines={1}>{filter.value === null ? filter.label : label}</Button.Label>
    </Button>
  );
  if (!canChange) return chip;
  return (
    <MenuView
      {...(isAndroid ? { colorScheme: theme === "dark" ? ("dark" as const) : ("light" as const) } : null)}
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        const { event } = nativeEvent;
        if (event === ALL_ACTION) onSet(null);
        else if (event.startsWith(VALUE_PREFIX)) onSet(event.slice(VALUE_PREFIX.length));
      }}
    >
      {chip}
    </MenuView>
  );
}

export function DashboardFiltersBar({
  filters,
  canChange,
  onSet,
  onClear,
}: {
  filters: readonly DashboardFilter[];
  canChange: boolean;
  onSet: (filterId: string, value: string | null) => Promise<void>;
  onClear: () => void;
}) {
  const { t } = useText();
  const [muted] = useThemeColor(["muted"]);
  const ordered = useMemo(() => orderDashboardFilters(filters), [filters]);
  const visible = canChange ? ordered : ordered.filter((filter) => filter.value !== null);
  if (visible.length === 0) return null;
  const apply = async (filter: DashboardFilter, value: string | null) => {
    for (const next of dashboardFilterChanges(ordered, filter, value)) await onSet(next.filterId, next.value);
  };
  const hasActive = filters.some((filter) => filter.value !== null);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingBottom: 8 }}
      accessibilityLabel={t("dashboard.filters.bar")}
    >
      {visible.map((filter) => (
        <View key={filter.id}>
          <FilterChip filter={filter} canChange={canChange} onSet={(value) => void apply(filter, value)} />
        </View>
      ))}
      {canChange && hasActive ? (
        <Button size="sm" variant="ghost" onPress={onClear} accessibilityLabel={t("dashboard.filters.reset")}>
          <RotateCcw color={String(muted)} size={14} />
          <Button.Label>{t("dashboard.filters.reset")}</Button.Label>
        </Button>
      ) : null}
    </ScrollView>
  );
}
