import { EMAIL_LIMITS, type EmailAccount, emailDomainOf } from "@openbot/contracts/ipc";
import { Button, Input, Typography } from "heroui-native";
import type { PropsWithChildren, ReactNode, RefObject } from "react";
import { type TextInputInstance, View } from "react-native";
import { useCSSVariable, useUniwind } from "uniwind";
import { SettingsSection } from "@/features/settings/components/settings-content";
import { type MenuAction, MenuView } from "@/shared/components/menu-view";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { ChevronDown } from "@/shared/ui/icons";
import { addressesOf } from "../model/compose-reply";

const FIELD_INPUT =
  "min-h-12 flex-1 border-0 bg-transparent px-0 py-0 font-sans text-[1rem] shadow-none ios:shadow-none android:[elevation:0] android:focus:border-transparent ios:outline-transparent ios:focus:outline-transparent";
const FRAMELESS = { boxShadow: "none" } as const;
const OTHER_ACTION = "other";

export interface ComposeFieldsProps {
  accounts: readonly EmailAccount[];
  account: EmailAccount | undefined;
  from: string;
  other: string | null;
  to: string;
  cc: string;
  ccShown: boolean;
  bcc: string | null;
  bccShown: boolean;
  subject: string;
  replyAll: readonly string[];
  replyingAll: boolean;
  editable: boolean;
  toInput: RefObject<TextInputInstance | null>;
  onFrom: (account: EmailAccount, address: string) => void;
  onOther: (text: string | null) => void;
  onTo: (text: string) => void;
  onCc: (text: string) => void;
  onShowCc: () => void;
  onBcc: (text: string) => void;
  onShowBcc: () => void;
  onReplyAll: () => void;
  onSubject: (text: string) => void;
}

function FieldRow({ label, trailing, children }: PropsWithChildren<{ label: string; trailing?: ReactNode }>) {
  return (
    <View className="min-h-12 flex-row items-center gap-3 px-4">
      <Typography.Paragraph className="w-20 text-grouped-secondary" numberOfLines={1}>
        {label}
      </Typography.Paragraph>
      <View className="min-w-0 flex-1 flex-row items-center">{children}</View>
      {trailing}
    </View>
  );
}

function AddressInput({
  label,
  value,
  editable,
  autoFocus = false,
  inputRef,
  onChangeText,
}: {
  label: string;
  value: string;
  editable: boolean;
  autoFocus?: boolean;
  inputRef?: RefObject<TextInputInstance | null>;
  onChangeText: (text: string) => void;
}) {
  const { t } = useText();
  return (
    <Input
      ref={inputRef}
      accessibilityLabel={label}
      value={value}
      editable={editable}
      autoFocus={autoFocus}
      placeholder={t("mobile.emailCompose.toPlaceholder")}
      autoCapitalize="none"
      autoCorrect={false}
      keyboardType="email-address"
      textContentType="emailAddress"
      variant="primary"
      background={null}
      style={FRAMELESS}
      className={FIELD_INPUT}
      onChangeText={onChangeText}
    />
  );
}

function FromMenu({
  accounts,
  account,
  from,
  other,
  editable,
  onFrom,
  onOther,
}: Pick<ComposeFieldsProps, "accounts" | "account" | "from" | "other" | "editable" | "onFrom" | "onOther">) {
  const { t } = useText();
  const { theme } = useUniwind();
  const muted = String(useCSSVariable("--openbot-text-grouped-secondary"));
  const sections: MenuAction[] = accounts.map((entry, accountIndex) => ({
    id: `account-${accountIndex}`,
    title: entry.name.trim() || entry.address,
    displayInline: true,
    subactions: addressesOf(entry).map((address, addressIndex) => ({
      id: `from-${accountIndex}-${addressIndex}`,
      title: address,
      state:
        other === null && entry.id === account?.id && address.toLowerCase() === from.toLowerCase()
          ? ("on" as const)
          : ("off" as const),
    })),
  }));
  const catchAll = accounts.some((entry) => entry.catchAll);
  const actions: MenuAction[] = catchAll
    ? [
        ...sections,
        {
          id: "other-section",
          title: "",
          displayInline: true,
          subactions: [
            {
              id: OTHER_ACTION,
              title: t("mobile.emailCompose.otherAddress"),
              image: "plus",
              state: other === null ? "off" : "on",
            },
          ],
        },
      ]
    : sections;
  const shown = other === null ? from : t("mobile.emailCompose.otherAddress");
  const choices = accounts.reduce((total, entry) => total + addressesOf(entry).length, 0);
  const trigger = (
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={t("mobile.emailCompose.fromAddress", { address: shown })}
      accessibilityState={{ disabled: !editable }}
      className="min-h-12 min-w-0 flex-1 flex-row items-center gap-1"
    >
      <Typography.Paragraph className="min-w-0 shrink" numberOfLines={1}>
        {shown}
      </Typography.Paragraph>
      {editable && (choices > 1 || catchAll) ? <ChevronDown size={16} color={muted} /> : null}
    </View>
  );
  if (!editable || (choices < 2 && !catchAll)) return trigger;
  return (
    <MenuView
      colorScheme={theme === "dark" ? "dark" : "light"}
      style={{ flex: 1 }}
      title={t("mobile.emailCompose.from")}
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        void haptics.selection();
        if (nativeEvent.event === OTHER_ACTION) {
          onOther(other ?? "");
          return;
        }
        const match = /^from-(\d+)-(\d+)$/u.exec(nativeEvent.event);
        const entry = match ? accounts[Number(match[1])] : undefined;
        const address = entry && match ? addressesOf(entry)[Number(match[2])] : undefined;
        if (entry && address) onFrom(entry, address);
      }}
    >
      {trigger}
    </MenuView>
  );
}

function CopyRow({
  label,
  addLabel,
  value,
  shown,
  editable,
  onChange,
  onShow,
}: {
  label: string;
  addLabel: string;
  value: string;
  shown: boolean;
  editable: boolean;
  onChange: (text: string) => void;
  onShow: () => void;
}) {
  return (
    <FieldRow label={label}>
      {shown ? (
        <AddressInput
          label={label}
          value={value}
          editable={editable}
          autoFocus={value === ""}
          onChangeText={onChange}
        />
      ) : (
        <Button
          size="sm"
          variant="ghost"
          className="px-0"
          isDisabled={!editable}
          onPress={() => {
            void haptics.selection();
            onShow();
          }}
        >
          <Button.Label>{addLabel}</Button.Label>
        </Button>
      )}
    </FieldRow>
  );
}

export function ComposeFields(props: ComposeFieldsProps) {
  const { t } = useText();
  const { account, other, editable } = props;
  const otherDomain = account?.catchAll ? emailDomainOf(account.address) : null;
  return (
    <SettingsSection>
      <FieldRow label={t("mobile.emailCompose.from")}>
        <FromMenu {...props} />
      </FieldRow>
      {other !== null ? (
        <FieldRow label={t("mobile.emailCompose.address")}>
          <Input
            accessibilityLabel={t("mobile.emailCompose.otherAddress")}
            value={other}
            editable={editable}
            autoFocus
            placeholder={otherDomain ? `name@${otherDomain}` : t("mobile.emailCompose.toPlaceholder")}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            variant="primary"
            background={null}
            style={FRAMELESS}
            className={FIELD_INPUT}
            onChangeText={(text) => props.onOther(text)}
          />
        </FieldRow>
      ) : null}
      <FieldRow
        label={t("mobile.emailCompose.to")}
        trailing={
          props.replyAll.length > 0 && editable ? (
            <Button
              size="sm"
              variant={props.replyingAll ? "secondary" : "ghost"}
              accessibilityState={{ selected: props.replyingAll }}
              onPress={() => {
                void haptics.selection();
                props.onReplyAll();
              }}
            >
              <Button.Label>{t("mobile.emailCompose.replyAll")}</Button.Label>
            </Button>
          ) : null
        }
      >
        <AddressInput
          label={t("mobile.emailCompose.to")}
          value={props.to}
          editable={editable}
          inputRef={props.toInput}
          onChangeText={props.onTo}
        />
      </FieldRow>
      <CopyRow
        label={t("mobile.emailCompose.cc")}
        addLabel={t("mobile.emailCompose.addCc")}
        value={props.cc}
        shown={props.ccShown}
        editable={editable}
        onChange={props.onCc}
        onShow={props.onShowCc}
      />
      {props.bcc === null ? null : (
        <CopyRow
          label={t("mobile.emailCompose.bcc")}
          addLabel={t("mobile.emailCompose.addBcc")}
          value={props.bcc}
          shown={props.bccShown}
          editable={editable}
          onChange={props.onBcc}
          onShow={props.onShowBcc}
        />
      )}
      <FieldRow label={t("mobile.emailCompose.subject")}>
        <Input
          accessibilityLabel={t("mobile.emailCompose.subject")}
          value={props.subject}
          editable={editable}
          maxLength={EMAIL_LIMITS.subject}
          variant="primary"
          background={null}
          style={FRAMELESS}
          className={FIELD_INPUT}
          onChangeText={props.onSubject}
        />
      </FieldRow>
    </SettingsSection>
  );
}
