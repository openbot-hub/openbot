import { DASHBOARD_PAGE_ICONS, type DashboardPageIcon } from "@openbot/contracts/ipc";
import { router, useLocalSearchParams } from "expo-router";
import { useThemeColor } from "heroui-native/hooks";
import { useState } from "react";
import { View } from "react-native";
import { ChoiceCell } from "@/features/agents/components/agent-appearance-picker";
import { CHANNEL_ICONS } from "@/features/channels/model/channel-icons";
import { DashboardPageGlyph } from "@/features/dashboard/components/dashboard-page-glyph";
import {
  showDashboardPageFailure,
  useDashboardPageChange,
  useDashboardPageList,
} from "@/features/dashboard/model/use-dashboard-pages";
import { SheetScrollView } from "@/shared/components/sheet-scroll-view";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";

const COLUMNS = 5;
const ICON_SIZE = 24;
const CHOICES: readonly (DashboardPageIcon | null)[] = [null, ...DASHBOARD_PAGE_ICONS];

export function DashboardIconScreen() {
  const { t } = useText();
  const { serverId, pageId } = useLocalSearchParams<{ serverId: string; pageId: string }>();
  const { query } = useDashboardPageList(serverId);
  const change = useDashboardPageChange(serverId);
  const [foreground] = useThemeColor(["foreground"]);
  const [saving, setSaving] = useState(false);
  const page = query.data?.pages.find((entry) => entry.id === pageId);
  const current = page?.icon ?? null;

  const choose = async (icon: DashboardPageIcon | null) => {
    if (saving) return;
    if (icon === current) {
      router.back();
      return;
    }
    setSaving(true);
    try {
      await change({ type: "set-icon", pageId, icon });
      void haptics.notification("success");
      router.back();
    } catch (error) {
      showDashboardPageFailure(error);
      setSaving(false);
    }
  };

  return (
    <SheetScrollView className="bg-sheet" contentContainerClassName="px-5 pb-safe-offset-5 pt-5">
      <View
        className="flex-row flex-wrap rounded-grouped bg-grouped p-2"
        accessibilityRole="radiogroup"
        accessibilityLabel={t("dashboard.doc.icon")}
      >
        {CHOICES.map((icon) => (
          <ChoiceCell
            key={icon ?? "default"}
            columns={COLUMNS}
            label={icon ? t(CHANNEL_ICONS[icon].label) : t("dashboard.doc.iconDefault")}
            checked={icon === current}
            disabled={saving || !page}
            onPress={() => void choose(icon)}
          >
            <DashboardPageGlyph icon={icon ?? undefined} color={String(foreground)} size={ICON_SIZE} />
          </ChoiceCell>
        ))}
      </View>
    </SheetScrollView>
  );
}
