import { EMAIL_TEMPLATE_LIMITS, type EmailSignature } from "@openbot/contracts/ipc";
import { router, useLocalSearchParams } from "expo-router";
import { Spinner, Typography } from "heroui-native";
import { useState } from "react";
import { Alert } from "react-native";
import { EMAIL_ERROR_KEYS } from "@/features/email/accounts/email-account-text";
import { EmailAccountsNote, FormError } from "@/features/email/accounts/email-accounts-parts";
import {
  defaultSignatureId,
  limitName,
  useEmailLibraryCache,
  useEmailToast,
  withoutSignature,
  withSignature,
} from "@/features/email/accounts/email-library";
import { useEmailSheetPages } from "@/features/email/accounts/email-sheet-pages";
import {
  type LibraryRowAction,
  LibraryRowMenu,
  libraryRowAction,
  useLibraryRowActions,
} from "@/features/email/accounts/library-row-menu";
import { useEmailAccess } from "@/features/email/hooks/use-email-access";
import { useEmailHost } from "@/features/email/hooks/use-email-host";
import { useEmailOverview } from "@/features/email/hooks/use-email-overview";
import { useEmailTemplates } from "@/features/email/hooks/use-email-templates";
import { SettingsContent, SettingsRow, SettingsSection } from "@/features/settings/components/settings-content";
import { RowIcon } from "@/features/settings/components/settings-row-icon";
import { haptics } from "@/shared/lib/haptics";
import { currentText, useText } from "@/shared/lib/text";
import { Plus } from "@/shared/ui/icons";

export function EmailSignaturesScreen() {
  const { t } = useText();
  const { serverId } = useLocalSearchParams<{ serverId: string }>();
  const access = useEmailAccess(serverId);
  if (!access.available) return <EmailAccountsNote text={t("mobile.emailAccounts.offline")} />;
  if (!access.templates) return <EmailAccountsNote text={t("mobile.emailAccounts.templates.unsupported")} />;
  return <SignatureList serverId={serverId} />;
}

function SignatureList({ serverId }: { serverId: string }) {
  const { t, errorMessage } = useText();
  const host = useEmailHost(serverId);
  const pages = useEmailSheetPages();
  const { library, isPending, isError } = useEmailTemplates(serverId);
  const accounts = useEmailOverview(serverId).data?.accounts ?? [];
  const updateLibrary = useEmailLibraryCache(serverId);
  const toast = useEmailToast();
  const rowActions = useLibraryRowActions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const signatures = library.signatures;
  const full = signatures.length >= EMAIL_TEMPLATE_LIMITS.signatures;

  const openSignature = (signatureId?: string) =>
    router.push({ pathname: pages.signature, params: signatureId ? { serverId, signatureId } : { serverId } });

  const defaultsOf = (signature: EmailSignature) =>
    accounts.filter((account) => defaultSignatureId(library, account.id) === signature.id);

  async function duplicate(source: EmailSignature) {
    if (!host || busy || full) return;
    setBusy(true);
    setError(null);
    try {
      const result = await host.saveSignature({
        id: null,
        name: limitName(t("mobile.emailAccounts.templates.copyName", { name: source.name })),
        text: source.text,
      });
      if (!result.ok) {
        setError(t(EMAIL_ERROR_KEYS[result.error]));
        return;
      }
      updateLibrary(withSignature(result.signature));
      void haptics.notification("success");
      toast(t("mobile.emailAccounts.templates.saved", { name: result.signature.name }));
    } catch (cause) {
      setError(errorMessage(cause, t("mobile.emailAccounts.signature.saveFailed")));
    } finally {
      setBusy(false);
    }
  }

  async function remove(target: EmailSignature) {
    const text = currentText();
    if (!host) return;
    setBusy(true);
    setError(null);
    try {
      const result = await host.removeSignature({ id: target.id });
      if (!result.ok) {
        setError(text.t(EMAIL_ERROR_KEYS[result.error]));
        return;
      }
      updateLibrary(withoutSignature(target.id));
      toast(text.t("mobile.emailAccounts.templates.deleted", { name: target.name }), { variant: "default" });
    } catch (cause) {
      setError(text.errorMessage(cause, text.t("mobile.emailAccounts.failed")));
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove(target: EmailSignature) {
    void haptics.notification("warning");
    Alert.alert(
      t("mobile.emailAccounts.templates.deleteTitle", { name: target.name }),
      t("mobile.emailAccounts.signatures.deleteBody"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("mobile.emailAccounts.templates.delete"),
          style: "destructive",
          onPress: () => void remove(target),
        },
      ],
    );
  }

  const act = (signature: EmailSignature, action: LibraryRowAction) => {
    if (action === "duplicate") void duplicate(signature);
    else confirmRemove(signature);
  };

  return (
    <SettingsContent>
      <SettingsSection footer={full ? t("mobile.emailAccounts.signatures.full") : undefined}>
        <SettingsRow
          leading={<RowIcon icon={Plus} tone="accent" />}
          disclosure={false}
          disabled={full || busy || host === null}
          onPress={() => openSignature()}
        >
          <Typography.Paragraph className="text-accent-text">
            {t("mobile.emailAccounts.signatures.new")}
          </Typography.Paragraph>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title={t("mobile.emailAccounts.signatures.mine")}>
        {signatures.length === 0 ? (
          <SettingsRow>
            {isPending ? (
              <Spinner size="sm" />
            ) : (
              <Typography.Paragraph className="text-grouped-secondary">
                {isError ? t("mobile.emailAccounts.templates.loadFailed") : t("mobile.emailAccounts.signatures.empty")}
              </Typography.Paragraph>
            )}
          </SettingsRow>
        ) : null}
        {signatures.map((signature) => {
          const defaults = defaultsOf(signature);
          return (
            <SettingsRow
              key={signature.id}
              supportingText={
                defaults.length > 0
                  ? defaults
                      .map((account) => t("mobile.emailAccounts.signatures.defaultFor", { address: account.address }))
                      .join("\n")
                  : undefined
              }
              accessibilityActions={rowActions}
              onAccessibilityAction={(event) => {
                const action = libraryRowAction(event.nativeEvent.actionName);
                if (action && !(action === "duplicate" && full)) act(signature, action);
              }}
              trailing={
                <LibraryRowMenu
                  name={signature.name}
                  full={full}
                  disabled={busy || host === null}
                  onAction={(action) => act(signature, action)}
                />
              }
              onPress={() => openSignature(signature.id)}
            >
              <Typography.Paragraph numberOfLines={1}>{signature.name}</Typography.Paragraph>
            </SettingsRow>
          );
        })}
      </SettingsSection>
      <FormError error={error} />
    </SettingsContent>
  );
}
