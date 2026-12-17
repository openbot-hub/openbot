import { router, useLocalSearchParams } from "expo-router";
import { Typography } from "heroui-native";
import {
  SettingsContent,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/features/settings/components/settings-content";
import { RowIcon } from "@/features/settings/components/settings-row-icon";
import { useMobileWorkspaceSelector } from "@/features/workspace/context/mobile-workspace-context";
import { serverRowState } from "@/features/workspace/model/server-row-state";
import { useText } from "@/shared/lib/text";
import { Mail } from "@/shared/ui/icons";

export function ServerExperimentalScreen() {
  const { t } = useText();
  const { serverId } = useLocalSearchParams<{ serverId: string }>();
  const email = useMobileWorkspaceSelector((workspace) =>
    serverRowState(workspace, serverId, (checks) => checks.canUseEmail(serverId)),
  );
  return (
    <SettingsContent>
      {email === "hidden" ? (
        <SettingsNote>{t("mobile.server.experimental.empty")}</SettingsNote>
      ) : (
        <SettingsSection footer={t("mobile.server.experimental.footer")}>
          <SettingsRow
            leading={<RowIcon icon={Mail} />}
            disabled={email === "disabled"}
            onPress={() => router.dismissTo({ pathname: "/server-email", params: { serverId } })}
          >
            <Typography.Paragraph>{t("mobile.server.experimental.email")}</Typography.Paragraph>
          </SettingsRow>
        </SettingsSection>
      )}
    </SettingsContent>
  );
}
