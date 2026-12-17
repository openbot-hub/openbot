import { agentProviderName, type ClientAgentModelOption, isAgentProvider } from "@openbot/contracts/ipc";
import { useQuery } from "@tanstack/react-query";
import { useLocalSearchParams } from "expo-router";
import { Spinner, Typography } from "heroui-native";
import { useEffect } from "react";
import { useCSSVariable, useUniwind } from "uniwind";
import { useQueryScope } from "@/features/auth/context/mobile-session-context";
import {
  SettingsContent,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/features/settings/components/settings-content";
import { SettingsSwitch } from "@/features/settings/components/settings-controls";
import { useMobileWorkspaceActions } from "@/features/workspace/context/mobile-workspace-context";
import { queryKeys } from "@/features/workspace/model/query-keys";
import { useText } from "@/shared/lib/text";
import { Check } from "@/shared/ui/icons";
import {
  type CleanupModelChoice,
  loadDictationCleanup,
  setDictationCleanup,
  setDictationCleanupModel,
  useDictationCleanup,
} from "../model/dictation-cleanup";

interface ProviderModels {
  name: string;
  models: ClientAgentModelOption[];
}

function sameChoice(choice: CleanupModelChoice | null, model: ClientAgentModelOption): boolean {
  return choice !== null && choice.provider === model.provider && choice.model === model.id;
}

function providerModels(
  models: readonly ClientAgentModelOption[],
  choice: CleanupModelChoice | null,
): ProviderModels[] {
  const grouped = new Map<string, ClientAgentModelOption[]>();
  for (const model of models) {
    if (!isAgentProvider(model.provider)) continue;
    const listed = model.listing !== "kept" && model.listing !== "older";
    if (!listed && !sameChoice(choice, model)) continue;
    const group = grouped.get(model.provider) ?? [];
    if (!group.some((entry) => entry.id === model.id)) group.push(model);
    grouped.set(model.provider, group);
  }
  return [...grouped].map(([provider, list]) => ({
    name: isAgentProvider(provider) ? agentProviderName(provider) : provider,
    models: list,
  }));
}

export function ComposeSettingsScreen() {
  const { t } = useText();
  const { theme } = useUniwind();
  const accent = String(useCSSVariable("--openbot-accent"));
  const { serverId } = useLocalSearchParams<{ serverId: string }>();
  const workspace = useMobileWorkspaceActions();
  const queryScope = useQueryScope();
  const enabled = useDictationCleanup((state) => state.enabled);
  const choice = useDictationCleanup((state) => state.choice);
  useEffect(() => {
    void loadDictationCleanup();
  }, []);
  const models = useQuery({
    queryKey: queryKeys.agentModels(queryScope, serverId),
    queryFn: () => workspace.loadAgentModels(serverId),
    enabled: Boolean(serverId),
    retry: false,
  });
  const groups = providerModels(models.data ?? [], choice);
  const chosenListed = groups.some((group) => group.models.some((model) => sameChoice(choice, model)));
  const automatic = choice === null || (models.isSuccess && !chosenListed);
  const check = <Check size={18} color={accent} />;

  return (
    <SettingsContent>
      <SettingsSection footer={t("mobile.emailCompose.cleanNote")}>
        <SettingsRow>
          <SettingsSwitch
            value={enabled}
            disabled={false}
            label={t("mobile.emailCompose.cleanDictation")}
            dark={theme === "dark"}
            onValueChange={setDictationCleanup}
          />
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title={t("mobile.emailCompose.cleanModel")}>
        <SettingsRow
          checked={automatic}
          disclosure={false}
          trailing={automatic ? check : null}
          onPress={() => setDictationCleanupModel(null)}
        >
          <Typography.Paragraph>{t("mobile.emailCompose.cleanModelAuto")}</Typography.Paragraph>
        </SettingsRow>
      </SettingsSection>
      {groups.map((group) => (
        <SettingsSection key={group.name} title={group.name}>
          {group.models.map((model) => {
            const on = sameChoice(choice, model);
            return (
              <SettingsRow
                key={`${model.provider}/${model.id}`}
                checked={on}
                disclosure={false}
                trailing={on ? check : null}
                onPress={() => setDictationCleanupModel({ provider: model.provider, model: model.id })}
              >
                <Typography.Paragraph numberOfLines={1}>{model.name}</Typography.Paragraph>
              </SettingsRow>
            );
          })}
        </SettingsSection>
      ))}
      {models.isPending && serverId ? <Spinner size="sm" /> : null}
      {models.isError ? <SettingsNote>{t("mobile.emailCompose.modelsFailed")}</SettingsNote> : null}
    </SettingsContent>
  );
}
