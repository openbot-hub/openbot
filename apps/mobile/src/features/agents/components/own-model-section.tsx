import {
  type AgentBackupModelChoice,
  type AgentModelOption,
  type AgentProviderId,
  DEFAULT_PROVIDER_ACCOUNT_ID,
} from "@openbot/contracts/ipc";
import { useQuery } from "@tanstack/react-query";
import { Typography } from "heroui-native";
import { View } from "react-native";
import { useCSSVariable, useUniwind } from "uniwind";
import {
  choiceOnAccount,
  missingAccountModels,
  poolAccountModels,
  useAgentModelPicker,
  withAccountModels,
} from "@/features/agents/model/agent-model-picker";
import { useQueryScope } from "@/features/auth/context/mobile-session-context";
import { SettingsRow, SettingsSection } from "@/features/settings/components/settings-content";
import { SettingsPicker } from "@/features/settings/components/settings-controls";
import {
  useMobileWorkspaceActions,
  useMobileWorkspaceSelector,
} from "@/features/workspace/context/mobile-workspace-context";
import { queryKeys } from "@/features/workspace/model/query-keys";
import { RetryLine } from "@/shared/components/states/state-views";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { Check } from "@/shared/ui/icons";
import { EFFORT_LABELS, ProviderAccountRow, useProviderAccounts } from "./agent-runtime-fields";

export function OwnModelSection({
  agentId,
  serverId,
  title,
  own,
  disabled,
  onSave,
  onOpenPicker,
}: {
  agentId: string;
  serverId: string;
  title: string;
  own: AgentBackupModelChoice | null;
  disabled: boolean;
  onSave: (model: AgentBackupModelChoice | null) => void;
  onOpenPicker: () => void;
}) {
  const { t } = useText();
  const workspace = useMobileWorkspaceActions();
  const queryScope = useQueryScope();
  const { theme } = useUniwind();
  const accent = String(useCSSVariable("--openbot-accent"));
  const openPicker = useAgentModelPicker((state) => state.open);
  const agent = useMobileWorkspaceSelector((current) =>
    current.agents.find((candidate) => candidate.id === agentId && candidate.serverId === serverId),
  );
  const models = useQuery({
    retry: false,
    queryKey: queryKeys.agentModels(queryScope, serverId),
    queryFn: () => workspace.loadAgentModels(serverId),
  });
  const { accounts: hostAccounts } = useProviderAccounts({ id: agentId, serverId }, true);

  if (models.isError)
    return (
      <View className="px-4">
        <RetryLine
          message={t("mobile.agent.runtime.modelsFailed")}
          retrying={models.isFetching}
          onRetry={() => void models.refetch()}
        />
      </View>
    );
  if (!models.data || !agent?.model || !agent.reasoningEffort) return null;
  const { provider: agentProvider, model: agentModel, reasoningEffort: agentEffort } = agent;
  const agentAccount = hostAccounts?.agents.find((entry) => entry.agentId === agentId)?.accountId;
  const accountOf = (provider: AgentProviderId) =>
    (own?.provider === provider ? own.providerAccountId : undefined) ??
    (provider === agentProvider ? agentAccount : undefined) ??
    DEFAULT_PROVIDER_ACCOUNT_ID;
  const accountModels = (hostAccounts?.providers ?? []).flatMap(({ provider, accounts }) => [
    ...(accounts.find((account) => account.id === accountOf(provider))?.models ?? []),
    ...poolAccountModels(hostAccounts, provider, accountOf(provider)),
  ]);
  const missingModels = new Map(
    hostAccounts?.providers.map(({ provider }) => [
      provider,
      missingAccountModels(hostAccounts, provider, accountOf(provider), true),
    ]),
  );
  const ownAccounts = hostAccounts?.providers.find((entry) => entry.provider === own?.provider)?.accounts ?? [];
  const options = withAccountModels(models.data, accountModels);
  const optionOf = (provider: string | undefined, id: string) =>
    options.find((option) => option.provider === provider && option.id === id);
  const ownOption = own ? optionOf(own.provider, own.model) : undefined;
  const ownEffort = own?.reasoningEffort ?? agentEffort;

  function save(model: AgentBackupModelChoice | null) {
    void haptics.selection();
    onSave(model);
  }

  function choose(option: AgentModelOption) {
    const { supportedReasoningEfforts: efforts, defaultReasoningEffort } = option;
    save({
      provider: option.provider,
      model: option.id,
      ...(own?.provider === option.provider && own.providerAccountId !== undefined
        ? { providerAccountId: own.providerAccountId }
        : {}),
      reasoningEffort: efforts.includes(ownEffort) ? ownEffort : defaultReasoningEffort,
    });
  }

  function pick() {
    openPicker({
      serverId,
      provider: own?.provider ?? agentProvider ?? "codex",
      model: own?.model,
      accountModels,
      shows: (option) =>
        (option.provider === own?.provider && option.id === own.model) ||
        !missingModels.get(option.provider)?.has(option.id),
      anyProvider: true,
      choose,
    });
    onOpenPicker();
  }

  return (
    <SettingsSection title={title}>
      <SettingsRow
        checked={own === null}
        disclosure={false}
        disabled={disabled}
        trailing={own === null ? <Check size={18} color={accent} /> : null}
        onPress={() => {
          if (own) save(null);
        }}
      >
        <Typography.Paragraph>
          {t("mobile.agent.record.model.agent", {
            model: optionOf(agentProvider, agentModel)?.name ?? agentModel,
            effort: t(EFFORT_LABELS[agentEffort]),
          })}
        </Typography.Paragraph>
      </SettingsRow>
      <SettingsRow
        checked={own !== null}
        disabled={disabled}
        supportingText={own ? (ownOption?.name ?? own.model) : undefined}
        onPress={pick}
      >
        <Typography.Paragraph>{t("mobile.agent.record.model.own")}</Typography.Paragraph>
      </SettingsRow>
      {own && ownAccounts.length > 1 ? (
        <ProviderAccountRow
          accounts={ownAccounts}
          accountId={accountOf(own.provider)}
          enabled={!disabled}
          onChange={(accountId) => {
            if (accountId !== accountOf(own.provider))
              save(choiceOnAccount(own, accountId, ownEffort, models.data, hostAccounts));
          }}
        />
      ) : null}
      {own && ownOption && ownOption.supportedReasoningEfforts.length > 1 ? (
        <SettingsRow
          trailing={
            <SettingsPicker<string>
              value={ownEffort}
              options={ownOption.supportedReasoningEfforts.map((effort) => ({
                value: effort,
                label: t(EFFORT_LABELS[effort]),
              }))}
              enabled={!disabled}
              dark={theme === "dark"}
              label={t("mobile.agent.runtime.reasoning")}
              onChange={(effort) => {
                const next = ownOption.supportedReasoningEfforts.find((option) => option === effort);
                if (next && next !== ownEffort) save({ ...own, reasoningEffort: next });
              }}
            />
          }
        >
          <Typography.Paragraph>{t("mobile.agent.runtime.reasoning")}</Typography.Paragraph>
        </SettingsRow>
      ) : null}
    </SettingsSection>
  );
}
