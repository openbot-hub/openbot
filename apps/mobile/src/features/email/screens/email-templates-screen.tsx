import {
  EMAIL_TEMPLATE_DEFAULT_COLOR,
  EMAIL_TEMPLATE_DESIGNS,
  EMAIL_TEMPLATE_LIMITS,
  type EmailTemplate,
} from "@openbot/contracts/ipc";
import { router, useLocalSearchParams } from "expo-router";
import { Spinner, Typography } from "heroui-native";
import { useState } from "react";
import { Alert } from "react-native";
import { EMAIL_DESIGN_KEYS, EMAIL_ERROR_KEYS } from "@/features/email/accounts/email-account-text";
import { ColorChip, EmailAccountsNote, FormError } from "@/features/email/accounts/email-accounts-parts";
import {
  limitName,
  useEmailLibraryCache,
  useEmailToast,
  withoutTemplate,
  withTemplate,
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
import { useEmailTemplates } from "@/features/email/hooks/use-email-templates";
import { SettingsContent, SettingsRow, SettingsSection } from "@/features/settings/components/settings-content";
import { RowIcon } from "@/features/settings/components/settings-row-icon";
import { haptics } from "@/shared/lib/haptics";
import { currentText, useText } from "@/shared/lib/text";
import { Plus } from "@/shared/ui/icons";

export function EmailTemplatesScreen() {
  const { t } = useText();
  const { serverId } = useLocalSearchParams<{ serverId: string }>();
  const access = useEmailAccess(serverId);
  if (!access.available) return <EmailAccountsNote text={t("mobile.emailAccounts.offline")} />;
  if (!access.templates) return <EmailAccountsNote text={t("mobile.emailAccounts.templates.unsupported")} />;
  return <TemplateList serverId={serverId} />;
}

function TemplateList({ serverId }: { serverId: string }) {
  const { t, errorMessage } = useText();
  const host = useEmailHost(serverId);
  const pages = useEmailSheetPages();
  const { library, isPending, isError } = useEmailTemplates(serverId);
  const updateLibrary = useEmailLibraryCache(serverId);
  const toast = useEmailToast();
  const rowActions = useLibraryRowActions();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const templates = library.templates;
  const full = templates.length >= EMAIL_TEMPLATE_LIMITS.templates;

  const openTemplate = (templateId: string) =>
    router.push({ pathname: pages.template, params: { serverId, templateId } });
  const openDesign = (design: string) => router.push({ pathname: pages.template, params: { serverId, design } });

  async function duplicate(source: EmailTemplate) {
    if (!host || busy || full) return;
    setBusy(true);
    setError(null);
    try {
      const result = await host.saveTemplate({
        id: null,
        name: limitName(t("mobile.emailAccounts.templates.copyName", { name: source.name })),
        subject: source.subject,
        text: source.text,
        design: source.design,
        color: source.color,
        logo: source.logo,
        picture: source.picture,
      });
      if (!result.ok) {
        setError(t(EMAIL_ERROR_KEYS[result.error]));
        return;
      }
      updateLibrary(withTemplate(result.template));
      void haptics.notification("success");
      toast(t("mobile.emailAccounts.templates.saved", { name: result.template.name }));
    } catch (cause) {
      setError(errorMessage(cause, t("mobile.emailAccounts.template.saveFailed")));
    } finally {
      setBusy(false);
    }
  }

  async function remove(target: EmailTemplate) {
    const text = currentText();
    if (!host) return;
    setBusy(true);
    setError(null);
    try {
      const result = await host.removeTemplate({ id: target.id });
      if (!result.ok) {
        setError(text.t(EMAIL_ERROR_KEYS[result.error]));
        return;
      }
      updateLibrary(withoutTemplate(target.id));
      toast(text.t("mobile.emailAccounts.templates.deleted", { name: target.name }), { variant: "default" });
    } catch (cause) {
      setError(text.errorMessage(cause, text.t("mobile.emailAccounts.failed")));
    } finally {
      setBusy(false);
    }
  }

  function confirmRemove(target: EmailTemplate) {
    void haptics.notification("warning");
    Alert.alert(
      t("mobile.emailAccounts.templates.deleteTitle", { name: target.name }),
      t("mobile.emailAccounts.templates.deleteBody"),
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

  const act = (template: EmailTemplate, action: LibraryRowAction) => {
    if (action === "duplicate") void duplicate(template);
    else confirmRemove(template);
  };

  return (
    <SettingsContent>
      <SettingsSection footer={full ? t("mobile.emailAccounts.templates.full") : undefined}>
        <SettingsRow
          leading={<RowIcon icon={Plus} tone="accent" />}
          disclosure={false}
          disabled={full || busy || host === null}
          onPress={() => openDesign("card")}
        >
          <Typography.Paragraph className="text-accent-text">
            {t("mobile.emailAccounts.templates.new")}
          </Typography.Paragraph>
        </SettingsRow>
      </SettingsSection>
      <SettingsSection title={t("mobile.emailAccounts.templates.mine")}>
        {templates.length === 0 ? (
          <SettingsRow>
            {isPending ? (
              <Spinner size="sm" />
            ) : (
              <Typography.Paragraph className="text-grouped-secondary">
                {isError ? t("mobile.emailAccounts.templates.loadFailed") : t("mobile.emailAccounts.templates.empty")}
              </Typography.Paragraph>
            )}
          </SettingsRow>
        ) : null}
        {templates.map((template) => {
          const design = t(EMAIL_DESIGN_KEYS[template.design]);
          return (
            <SettingsRow
              key={template.id}
              leading={<ColorChip color={template.color} />}
              supportingText={
                template.subject.trim() === ""
                  ? design
                  : t("mobile.emailAccounts.templates.summary", { design, subject: template.subject })
              }
              accessibilityActions={rowActions}
              onAccessibilityAction={(event) => {
                const action = libraryRowAction(event.nativeEvent.actionName);
                if (action && !(action === "duplicate" && full)) act(template, action);
              }}
              trailing={
                <LibraryRowMenu
                  name={template.name}
                  full={full}
                  disabled={busy || host === null}
                  onAction={(action) => act(template, action)}
                />
              }
              onPress={() => openTemplate(template.id)}
            >
              <Typography.Paragraph numberOfLines={1}>{template.name}</Typography.Paragraph>
            </SettingsRow>
          );
        })}
      </SettingsSection>
      <SettingsSection title={t("mobile.emailAccounts.templates.designs")}>
        {EMAIL_TEMPLATE_DESIGNS.map((design) => (
          <SettingsRow
            key={design}
            leading={<ColorChip color={EMAIL_TEMPLATE_DEFAULT_COLOR} />}
            value={t("mobile.emailAccounts.templates.customize")}
            disabled={full || busy || host === null}
            onPress={() => openDesign(design)}
          >
            <Typography.Paragraph>{t(EMAIL_DESIGN_KEYS[design])}</Typography.Paragraph>
          </SettingsRow>
        ))}
      </SettingsSection>
      <FormError error={error} />
    </SettingsContent>
  );
}
