import {
  CUSTOM_PROVIDER_LIMITS,
  CUSTOM_PROVIDER_USAGE_AMOUNTS,
  CUSTOM_PROVIDER_USAGE_LIMITS,
  type CustomProviderSummary,
  type CustomProviderUsageAmount,
  type CustomProviderUsageField,
} from "@openbot/contracts/ipc";
import {
  CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT,
  type CustomProviderUsageDraft,
  customProviderUsageDraft,
  customProviderUsageErrors,
  customProviderUsageInput,
  customProviderUsagePreview,
  hasCustomProviderUsageError,
  savesCustomProviderSecret,
  type TestedCustomProviderUsage,
} from "@openbot/team-client/custom-provider-usage";
import { Stack, useLocalSearchParams } from "expo-router";
import { Typography } from "heroui-native";
import { useRef, useState } from "react";
import { View } from "react-native";
import { useCSSVariable, useUniwind } from "uniwind";
import { showFailureAlert } from "@/features/analytics/failure-reports";
import { CustomProviderUsageRows } from "@/features/servers/components/custom-provider-usage";
import { PairField, type PairItem } from "@/features/servers/components/repeatable-fields";
import { ServerQueryState } from "@/features/servers/components/server-query-state";
import { ServerUnavailablePage } from "@/features/servers/components/server-unavailable-page";
import {
  customHeaderError,
  customHeaderInputs,
  savedCustomHeaders,
} from "@/features/servers/model/custom-provider-draft";
import type { ProviderAdmin } from "@/features/servers/model/provider-admin";
import { useProviderAdmin, useServerCustomProviders } from "@/features/servers/model/use-server-providers";
import {
  HEADER_NAME_LIMIT,
  HEADER_NAME_PLACEHOLDER,
  useLeavingAction,
} from "@/features/servers/screens/server-custom-provider-screen";
import {
  SettingsContent,
  SettingsNote,
  SettingsRow,
  SettingsSection,
} from "@/features/settings/components/settings-content";
import { SettingsSwitch } from "@/features/settings/components/settings-controls";
import { RowIcon } from "@/features/settings/components/settings-row-icon";
import { MenuView } from "@/shared/components/menu-view";
import { SaveError } from "@/shared/components/save-error";
import { SheetFormField } from "@/shared/components/sheet-form-field";
import { SheetSaveAction } from "@/shared/components/sheet-save-action";
import { haptics } from "@/shared/lib/haptics";
import { useSaveFailure } from "@/shared/lib/save-failure";
import { showConfirmSheet } from "@/shared/lib/state-feedback";
import { useText } from "@/shared/lib/text";
import { useDiscardGuard } from "@/shared/lib/use-discard-guard";
import { ChevronsUpDown, RefreshCw, Trash2 } from "@/shared/ui/icons";

const URL_PLACEHOLDER = "https://api.example.com/v1/credits";
const PATH_PLACEHOLDER = {
  remaining: "data.balance",
  used: "data.total_usage",
  total: "data.total_credits",
} as const satisfies Record<CustomProviderUsageAmount, string>;
const UNIT_PLACEHOLDER = "USD";
const DIVIDE_BY_PLACEHOLDER = "1";
const DIVIDE_BY_LENGTH = 16;

export function ServerCustomProviderUsageScreen() {
  const { t } = useText();
  const { serverId, customProviderId } = useLocalSearchParams<{ serverId: string; customProviderId: string }>();
  const { available, admin } = useProviderAdmin(serverId);
  const { list, applyList } = useServerCustomProviders(serverId, admin);
  const provider = list.data?.find((saved) => saved.id === customProviderId);
  if (!available)
    return <ServerUnavailablePage serverId={serverId} permits={(checks) => checks.canManageProviders(serverId)} />;
  if (admin && provider?.usageReadout !== undefined)
    return <UsageReadoutForm key={provider.id} provider={provider} usage={admin.customUsage} onList={applyList} />;
  return (
    <SettingsContent>
      {!admin || provider ? (
        <SettingsNote>{t("mobile.server.providers.unavailable")}</SettingsNote>
      ) : list.data ? (
        <SettingsNote>{t("mobile.server.customProviders.gone")}</SettingsNote>
      ) : (
        <ServerQueryState
          title={t("mobile.server.customProviders.loadFailed")}
          loading={t("mobile.server.customProviders.loading")}
          query={list}
        />
      )}
    </SettingsContent>
  );
}

function UsageReadoutForm({
  provider,
  usage,
  onList,
}: {
  provider: CustomProviderSummary;
  usage: ProviderAdmin["customUsage"];
  onList: (providers: CustomProviderSummary[]) => Promise<void>;
}) {
  const { t, errorMessage } = useText();
  const { theme } = useUniwind();
  const [opened] = useState(provider.usageReadout);
  const [draft, setDraft] = useState<CustomProviderUsageDraft>(() => customProviderUsageDraft(provider));
  const [headers, setHeaders] = useState<PairItem[]>(() => savedCustomHeaders(opened?.headerNames));
  const [tested, setTested] = useState<TestedCustomProviderUsage | null>(null);
  const [testing, setTesting] = useState(false);
  const testFailure = useSaveFailure();
  const saveFailure = useSaveFailure();
  const removing = useRef(false);
  const action = useLeavingAction((cause) => {
    if (removing.current) {
      const failed = t("usageReadout.removeFailed");
      showFailureAlert(cause, "provider", failed, errorMessage(cause, failed));
    } else saveFailure.fail(cause, errorMessage(cause, t("usageReadout.saveFailed")));
  });
  const input = customProviderUsageInput(provider.id, draft, customHeaderInputs(headers, opened?.headerNames));
  const initial = useRef(JSON.stringify(input));
  const dirty = JSON.stringify(input) !== initial.current;
  const errors = customProviderUsageErrors(draft, provider, "test");
  const headerError = customHeaderError(headers, opened?.headerNames, t);
  const ready = (purpose: "test" | "save") =>
    !headerError && !hasCustomProviderUsageError(customProviderUsageErrors(draft, provider, purpose));
  const preview = customProviderUsagePreview(input, tested);
  const locked = action.pending || testing;

  useDiscardGuard((dirty || action.pending) && !action.leaving, { busy: () => action.pending });

  function edit(change: Partial<CustomProviderUsageDraft>) {
    setDraft((current) => ({ ...current, ...change }));
    saveFailure.clear();
  }

  function setPath(amount: CustomProviderUsageAmount, path: string) {
    setDraft((current) => ({ ...current, paths: { ...current.paths, [amount]: path } }));
    saveFailure.clear();
  }

  async function test() {
    setTesting(true);
    setTested(null);
    testFailure.clear();
    try {
      setTested({ input, answer: await usage.test(input) });
      void haptics.notification("success");
    } catch (cause) {
      testFailure.fail(cause, errorMessage(cause, t("usageReadout.testFailed")));
    } finally {
      setTesting(false);
    }
  }

  function remove() {
    action.run(async () => {
      removing.current = true;
      const providers = await usage.remove(provider.id);
      return () => void onList(providers);
    });
  }

  return (
    <SettingsContent>
      <Stack.Screen options={{ title: t("usageReadout.title") }} />
      <SheetSaveAction
        dirty={dirty}
        canSave={ready("save") && !locked}
        pending={action.pending && !removing.current}
        onSave={() =>
          action.run(async () => {
            removing.current = false;
            saveFailure.clear();
            const providers = await usage.save(input);
            return () => void onList(providers);
          })
        }
      />
      <View className="gap-5">
        <SheetFormField
          label={t("usageReadout.url")}
          isRequired
          placeholder={URL_PLACEHOLDER}
          autoCapitalize="none"
          autoCorrect={false}
          inputMode="url"
          maxLength={CUSTOM_PROVIDER_USAGE_LIMITS.url}
          editable={!locked}
          value={draft.url}
          error={draft.url.trim() && errors.url ? t(errors.url) : undefined}
          hint={t("usageReadout.urlHint")}
          onChangeText={(url) => edit({ url })}
        />
      </View>
      {draft.usesProviderKey || savesCustomProviderSecret(provider) ? (
        <SettingsSection footer={errors.usesProviderKey ? undefined : t("usageReadout.keyHint")}>
          <SettingsRow>
            <SettingsSwitch
              value={draft.usesProviderKey}
              disabled={locked}
              label={t("usageReadout.key")}
              dark={theme === "dark"}
              onValueChange={(usesProviderKey) => edit({ usesProviderKey })}
            />
          </SettingsRow>
        </SettingsSection>
      ) : null}
      <SaveError error={errors.usesProviderKey ? t(errors.usesProviderKey) : null} className="-mt-5 px-4" />
      <PairField
        title={t("mobile.server.customProviders.headers")}
        footer={
          headerError ??
          t(
            opened?.headerNames.length
              ? "mobile.server.customProviders.headersKeptHint"
              : "mobile.server.customProviders.headersHint",
          )
        }
        items={headers}
        maxItems={CUSTOM_PROVIDER_USAGE_LIMITS.headers}
        maxKeyLength={HEADER_NAME_LIMIT}
        maxValueLength={CUSTOM_PROVIDER_LIMITS.apiKey}
        keyPlaceholder={HEADER_NAME_PLACEHOLDER}
        valuePlaceholder={t("mobile.server.customProviders.headerValue")}
        addLabel={t("mobile.server.customProviders.addHeader")}
        keyLabel={(position) => t("mobile.server.customProviders.headerNameLabel", { position })}
        valueLabel={(position) => t("mobile.server.customProviders.headerValueLabel", { position })}
        removeLabel={(position) => t("mobile.server.customProviders.removeHeader", { position })}
        disabled={locked}
        onChange={(next) => {
          setHeaders(next);
          saveFailure.clear();
        }}
      />
      <SettingsSection
        title={t("usageReadout.paths")}
        footer={t("usageReadout.pathsHint")}
        failure={testFailure.failure}
      >
        <SettingsRow
          disclosure={false}
          disabled={locked || !ready("test")}
          leading={<RowIcon icon={RefreshCw} tone="accent" />}
          onPress={() => void test()}
        >
          <Typography.Paragraph className="text-accent">
            {t(testing ? "usageReadout.testing" : "usageReadout.test")}
          </Typography.Paragraph>
        </SettingsRow>
        {preview?.fields.map((field) => (
          <FoundNumberRow
            key={field.path}
            field={field}
            disabled={locked}
            dark={theme === "dark"}
            onUse={(amount) => setPath(amount, field.path)}
          />
        ))}
      </SettingsSection>
      {preview?.fields.length === 0 ? <SettingsNote>{t("usageReadout.foundNone")}</SettingsNote> : null}
      <View className="gap-5">
        {CUSTOM_PROVIDER_USAGE_AMOUNTS.map((amount) => {
          const problem = errors.paths[amount] ?? (preview?.missing.includes(amount) ? "usageReadout.missing" : null);
          return (
            <SheetFormField
              key={amount}
              label={t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[amount])}
              placeholder={PATH_PLACEHOLDER[amount]}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={CUSTOM_PROVIDER_USAGE_LIMITS.path}
              editable={!locked}
              value={draft.paths[amount]}
              error={problem ? t(problem) : undefined}
              hint={amount === "remaining" ? t("usageReadout.remainingHint") : undefined}
              onChangeText={(path) => setPath(amount, path)}
            />
          );
        })}
        <SheetFormField
          label={t("usageReadout.unit")}
          placeholder={UNIT_PLACEHOLDER}
          autoCapitalize="none"
          autoCorrect={false}
          maxLength={CUSTOM_PROVIDER_USAGE_LIMITS.unit}
          editable={!locked}
          value={draft.unit}
          hint={t("usageReadout.unitHint")}
          onChangeText={(unit) => edit({ unit })}
        />
        <SheetFormField
          label={t("usageReadout.divideBy")}
          placeholder={DIVIDE_BY_PLACEHOLDER}
          inputMode="decimal"
          maxLength={DIVIDE_BY_LENGTH}
          editable={!locked}
          value={draft.divideBy}
          error={errors.divideBy ? t(errors.divideBy) : undefined}
          hint={t("usageReadout.divideByHint")}
          onChangeText={(divideBy) => edit({ divideBy })}
        />
        <SheetFormField
          label={t("usageReadout.label")}
          placeholder={provider.name}
          autoCorrect={false}
          maxLength={CUSTOM_PROVIDER_USAGE_LIMITS.label}
          editable={!locked}
          value={draft.label}
          hint={t("usageReadout.labelHint")}
          onChangeText={(label) => edit({ label })}
        />
      </View>
      {preview && Object.values(preview.amounts).some((amount) => amount !== null) ? (
        <SettingsSection title={input.label ?? provider.name}>
          <CustomProviderUsageRows reading={{ ...preview.amounts, unit: input.unit }} />
        </SettingsSection>
      ) : null}
      <SaveError failure={saveFailure.failure} className="px-4" />
      {opened ? (
        <SettingsSection>
          <SettingsRow
            disclosure={false}
            disabled={locked}
            leading={<RowIcon icon={Trash2} tone="danger" />}
            onPress={() =>
              showConfirmSheet(t("usageReadout.removeTitle"), t("usageReadout.removeBody"), [
                { text: t("common.cancel"), style: "cancel" },
                { text: t("usageReadout.remove"), style: "destructive", onPress: remove },
              ])
            }
          >
            <Typography.Paragraph className="text-danger-text">{t("usageReadout.remove")}</Typography.Paragraph>
          </SettingsRow>
        </SettingsSection>
      ) : null}
    </SettingsContent>
  );
}

function FoundNumberRow({
  field,
  disabled,
  dark,
  onUse,
}: {
  field: CustomProviderUsageField;
  disabled: boolean;
  dark: boolean;
  onUse: (amount: CustomProviderUsageAmount) => void;
}) {
  const { t, format } = useText();
  const muted = String(useCSSVariable("--openbot-text-grouped-secondary"));
  const number = format.number(field.value, { maximumFractionDigits: 6 });
  return (
    <MenuView
      colorScheme={dark ? "dark" : "light"}
      actions={CUSTOM_PROVIDER_USAGE_AMOUNTS.map((amount) => ({
        id: amount,
        title: t(CUSTOM_PROVIDER_USAGE_AMOUNT_TEXT[amount]),
        attributes: { disabled },
      }))}
      onPressAction={({ nativeEvent }) => {
        const amount = CUSTOM_PROVIDER_USAGE_AMOUNTS.find((candidate) => candidate === nativeEvent.event);
        if (!amount || disabled) return;
        void haptics.selection();
        onUse(amount);
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={t("usageReadout.useAs", { path: field.path })}
        accessibilityValue={{ text: number }}
        accessibilityState={{ disabled }}
        className="min-h-12 flex-row items-center gap-3 px-4 py-3"
      >
        <Typography.Paragraph numberOfLines={1} ellipsizeMode="middle" className="min-w-0 flex-1">
          {field.path}
        </Typography.Paragraph>
        <Typography.Paragraph className="text-grouped-secondary" style={{ fontVariant: ["tabular-nums"] }}>
          {number}
        </Typography.Paragraph>
        <ChevronsUpDown color={muted} size={16} />
      </View>
    </MenuView>
  );
}
