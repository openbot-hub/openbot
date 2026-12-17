import type { EmailMessage, EmailPerson } from "@openbot/contracts/ipc";
import { Spinner, Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { SenderAvatar } from "@/features/email/components/email-marks";
import {
  type EmailThreadFile,
  emailFullTime,
  keyedParagraphs,
  messageFiles,
  senderName,
  snippetOf,
} from "@/features/email/model/email-model";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { lineDirectionStyle } from "@/shared/lib/text-direction";
import { typeScale } from "@/shared/lib/type-scale";
import { ChevronsUpDown, Download, FileText } from "@/shared/ui/icons";

const FOLD_KEEPS_FIRST = 1;
const FOLD_KEEPS_LAST = 2;

function peopleText(people: readonly EmailPerson[]): string {
  return people.map((person) => senderName(person)).join(", ");
}

function DetailLine({ label, value }: { label: string; value: string }) {
  if (value === "") return null;
  return (
    <View className="flex-row gap-2">
      <Typography.Paragraph className="w-12 text-muted" style={typeScale.caption}>
        {label}
      </Typography.Paragraph>
      <Typography.Paragraph className="min-w-0 flex-1" selectable style={typeScale.caption}>
        {value}
      </Typography.Paragraph>
    </View>
  );
}

function FileRow({
  file,
  canSave,
  onSave,
}: {
  file: EmailThreadFile;
  canSave: boolean;
  onSave: (file: EmailThreadFile) => Promise<void>;
}) {
  const { t, format } = useText();
  const [accent, muted] = useThemeColor(["accent", "muted"]);
  const [saving, setSaving] = useState(false);
  const disabled = !canSave || file.part === "" || saving;
  const save = async () => {
    if (disabled) return;
    void haptics.impact("soft");
    setSaving(true);
    try {
      await onSave(file);
    } finally {
      setSaving(false);
    }
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t("mobile.email.attachment.save", { name: file.name })}
      accessibilityState={{ disabled, busy: saving }}
      disabled={disabled}
      className="flex-row items-center gap-3 rounded-xl bg-grouped px-3 py-2.5"
      style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
      onPress={() => void save()}
    >
      <FileText size={20} color={String(muted)} />
      <View className="min-w-0 flex-1">
        <Typography.Paragraph numberOfLines={1} className="font-medium" style={typeScale.preview}>
          {file.name}
        </Typography.Paragraph>
        <Typography.Paragraph className="text-muted" style={typeScale.small}>
          {format.fileSize(file.size)}
        </Typography.Paragraph>
      </View>
      {saving ? (
        <Spinner size="sm" />
      ) : canSave && file.part !== "" ? (
        <Download size={20} color={String(accent)} />
      ) : null}
    </Pressable>
  );
}

export function EmailMessageCard({
  message,
  collapsed,
  canSave,
  onSave,
}: {
  message: EmailMessage;
  collapsed: boolean;
  canSave: boolean;
  onSave: (file: EmailThreadFile) => Promise<void>;
}) {
  const { t, format } = useText();
  const accent = String(useThemeColor("accent"));
  const [open, setOpen] = useState(!collapsed);
  const [details, setDetails] = useState(false);
  const name = senderName(message.from);
  const files = messageFiles(message);
  const recipients = peopleText([...message.to, ...message.cc]);
  const head = (
    <View className="flex-row items-start gap-3">
      <SenderAvatar person={message.from} size={36} />
      <View className="min-w-0 flex-1">
        <Typography.Paragraph numberOfLines={1} className="font-semibold" style={typeScale.preview}>
          {name}
        </Typography.Paragraph>
        <Typography.Paragraph numberOfLines={1} className="text-muted" style={typeScale.small}>
          {open
            ? recipients === ""
              ? message.from.address
              : t("mobile.email.thread.to", { names: recipients })
            : snippetOf(message.text)}
        </Typography.Paragraph>
      </View>
      <Typography.Paragraph className="text-muted" style={typeScale.small}>
        {emailFullTime(message.at, format)}
      </Typography.Paragraph>
    </View>
  );
  return (
    <View className="mx-4 gap-3 rounded-grouped bg-grouped px-3.5 py-3">
      {collapsed ? (
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: open }}
          accessibilityLabel={t(open ? "mobile.email.thread.collapse" : "mobile.email.thread.expand", { name })}
          onPress={() => {
            void haptics.selection();
            setOpen(!open);
          }}
        >
          {head}
        </Pressable>
      ) : (
        head
      )}
      {open ? (
        <>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: details }}
            className="self-start pl-12"
            hitSlop={6}
            onPress={() => setDetails(!details)}
          >
            <Typography.Paragraph className="font-medium" style={[typeScale.caption, { color: accent }]}>
              {details ? t("mobile.email.thread.hideDetails") : t("mobile.email.thread.details")}
            </Typography.Paragraph>
          </Pressable>
          {details ? (
            <View className="gap-1">
              <DetailLine label={t("mobile.email.thread.from")} value={`${name} <${message.from.address}>`} />
              <DetailLine
                label={t("mobile.email.thread.toLabel")}
                value={message.to.map((person) => `${senderName(person)} <${person.address}>`).join(", ")}
              />
              <DetailLine
                label={t("mobile.email.thread.cc")}
                value={message.cc.map((person) => `${senderName(person)} <${person.address}>`).join(", ")}
              />
            </View>
          ) : null}
          {message.template ? (
            <Typography.Paragraph className="text-muted" style={typeScale.small}>
              {t("mobile.email.thread.designPlain")}
            </Typography.Paragraph>
          ) : null}
          <View className="gap-3">
            {keyedParagraphs(message.text).map((paragraph) => (
              <Typography.Paragraph
                key={paragraph.key}
                selectable
                style={[typeScale.body, lineDirectionStyle(paragraph.text)]}
              >
                {paragraph.text}
              </Typography.Paragraph>
            ))}
          </View>
          {message.truncated ? (
            <Typography.Paragraph className="text-muted" style={typeScale.caption}>
              {t("mobile.email.thread.truncated")}
            </Typography.Paragraph>
          ) : null}
          {files.length > 0 ? (
            <View className="gap-2" accessibilityLabel={t("mobile.email.thread.attachments")}>
              {files.map((file) => (
                <FileRow key={file.key} file={file} canSave={canSave} onSave={onSave} />
              ))}
            </View>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

export function EmailThreadMessages({
  messages,
  canSave,
  onSave,
}: {
  messages: EmailMessage[];
  canSave: boolean;
  onSave: (file: EmailThreadFile) => Promise<void>;
}) {
  const { t } = useText();
  const muted = String(useThemeColor("muted"));
  const [unfolded, setUnfolded] = useState(false);
  const hidden = messages.length - FOLD_KEEPS_FIRST - FOLD_KEEPS_LAST;
  const folded = !unfolded && hidden > 1;
  return (
    <View className="gap-3">
      {messages.map((message, index) => {
        const shown = !folded || index < FOLD_KEEPS_FIRST || index >= messages.length - FOLD_KEEPS_LAST;
        return (
          <View key={`${message.ref.folderPath}\u001f${message.ref.uid}`} className="gap-3">
            {folded && index === FOLD_KEEPS_FIRST ? (
              <Pressable
                accessibilityRole="button"
                className="mx-4 flex-row items-center justify-center gap-2 rounded-xl bg-control py-2.5"
                style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}
                onPress={() => {
                  void haptics.selection();
                  setUnfolded(true);
                }}
              >
                <ChevronsUpDown size={16} color={muted} />
                <Typography.Paragraph className="font-medium text-muted" style={typeScale.caption}>
                  {t("mobile.email.thread.earlier", { count: hidden })}
                </Typography.Paragraph>
              </Pressable>
            ) : null}
            {shown ? (
              <EmailMessageCard
                message={message}
                collapsed={index < messages.length - 1}
                canSave={canSave}
                onSave={onSave}
              />
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
