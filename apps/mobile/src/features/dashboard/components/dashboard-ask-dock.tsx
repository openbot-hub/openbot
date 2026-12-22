import { Button, Spinner, Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { TextInput, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useUniwind } from "uniwind";
import type { DashboardPageDraft, PageComment } from "@/features/dashboard/model/dashboard-page-draft";
import { type MenuAction, MenuView } from "@/shared/components/menu-view";
import { haptics } from "@/shared/lib/haptics";
import { selectionColorProps } from "@/shared/lib/selection-color";
import { useText } from "@/shared/lib/text";
import { fieldDirectionStyle } from "@/shared/lib/text-direction";
import { typeScale } from "@/shared/lib/type-scale";
import { ArrowUp, Check, CircleCheck, MessageCircle, type OpenBotIcon, Trash2, X } from "@/shared/ui/icons";

const CLEAR = "clear";
const MAX_FIELD_HEIGHT = 120;
const ICON_SIZE = 18;
export const DOCK_KEYBOARD_GAP = 8;

function DockField({
  value,
  placeholder,
  label,
  autoFocus = false,
  onChange,
}: {
  value: string;
  placeholder: string;
  label: string;
  autoFocus?: boolean;
  onChange: (value: string) => void;
}) {
  const [foreground, muted] = useThemeColor(["foreground", "muted"]);
  const input = useRef<TextInputInstance>(null);
  useEffect(() => {
    if (autoFocus) input.current?.focus();
  }, [autoFocus]);
  return (
    <TextInput
      ref={input}
      value={value}
      onChangeText={onChange}
      placeholder={placeholder}
      placeholderTextColor={String(muted)}
      accessibilityLabel={label}
      multiline
      submitBehavior="newline"
      {...selectionColorProps(String(foreground))}
      className="min-w-0 flex-1 font-sans text-foreground"
      style={{
        fontSize: 16,
        lineHeight: 22,
        maxHeight: MAX_FIELD_HEIGHT,
        paddingVertical: 8,
        textAlignVertical: "top",
        ...fieldDirectionStyle(value),
      }}
    />
  );
}

function DockButton({
  icon: Icon,
  label,
  primary = false,
  disabled = false,
  onPress,
}: {
  icon: OpenBotIcon;
  label: string;
  primary?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  const [muted, onPrimary] = useThemeColor(["muted", "accent-foreground"]);
  return (
    <Button
      isIconOnly
      size="sm"
      variant={primary ? "primary" : "ghost"}
      accessibilityLabel={label}
      isDisabled={disabled}
      onPress={onPress}
    >
      <Icon color={String(primary ? onPrimary : muted)} size={ICON_SIZE} />
    </Button>
  );
}

function CommentEditor({ comment, draft }: { comment: PageComment; draft: DashboardPageDraft }) {
  const { t } = useText();
  const [text, setText] = useState(comment.text);
  const label = t("dashboard.doc.comment.label", { part: comment.part.label });
  return (
    <View>
      <Typography.Paragraph className="text-grouped-secondary" numberOfLines={1} style={typeScale.caption}>
        {label}
      </Typography.Paragraph>
      <View className="flex-row items-end gap-1">
        <DockField
          value={text}
          placeholder={t("dashboard.doc.comment.placeholder")}
          label={label}
          autoFocus
          onChange={setText}
        />
        {comment.text === "" ? null : (
          <DockButton
            icon={Trash2}
            label={t("dashboard.doc.comment.remove")}
            onPress={() => {
              void haptics.selection();
              draft.removeComment(comment.id);
            }}
          />
        )}
        <DockButton icon={X} label={t("common.close")} onPress={draft.closeComment} />
        <DockButton
          icon={Check}
          label={t("dashboard.doc.comment.save")}
          primary
          disabled={text.trim() === ""}
          onPress={() => {
            void haptics.selection();
            draft.saveComment(text);
          }}
        />
      </View>
    </View>
  );
}

function NotesMenu({
  icon: Icon,
  label,
  rows,
  clearLabel,
  onSelect,
  onClear,
}: {
  icon: OpenBotIcon;
  label: string;
  rows: readonly { id: string; text: string }[];
  clearLabel: string;
  onSelect: (id: string) => void;
  onClear: () => void;
}) {
  const { theme } = useUniwind();
  const [foreground] = useThemeColor(["foreground"]);
  const actions: MenuAction[] = [
    ...rows.map((row, index): MenuAction => ({ id: String(index), title: row.text })),
    { id: CLEAR, title: clearLabel, image: "trash", attributes: { destructive: true } },
  ];
  return (
    <MenuView
      colorScheme={theme === "dark" ? "dark" : "light"}
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        void haptics.selection();
        if (nativeEvent.event === CLEAR) onClear();
        const row = rows[Number(nativeEvent.event)];
        if (row) onSelect(row.id);
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        className="min-h-9 flex-row items-center gap-1.5 rounded-full bg-control px-3"
      >
        <Icon color={String(foreground)} size={14} />
        <Typography.Paragraph className="font-medium" style={typeScale.caption}>
          {label}
        </Typography.Paragraph>
      </View>
    </MenuView>
  );
}

function DraftStatus({
  draft,
  agent,
  onOpenChat,
}: {
  draft: DashboardPageDraft;
  agent: string;
  onOpenChat: () => void;
}) {
  const { t, errorMessage } = useText();
  const [muted] = useThemeColor(["muted"]);
  const { status } = draft;
  if (!status) return null;
  const failed = status.kind === "failed";
  const text = failed
    ? `${t("dashboard.error.askUpdate")} ${errorMessage(status.error, t("dashboard.error.tryAgain"))}`
    : status.kind === "sent"
      ? t("dashboard.doc.sent", { agent })
      : t("dashboard.doc.updating", { agent });
  return (
    <View className="flex-row items-center gap-2">
      {status.kind === "sending" || status.kind === "waiting" ? <Spinner size="sm" color={String(muted)} /> : null}
      <Typography.Paragraph
        className={failed ? "min-w-0 flex-1 text-danger-text" : "min-w-0 flex-1 text-grouped-secondary"}
        style={typeScale.caption}
        accessibilityLiveRegion="polite"
        accessibilityRole={failed ? "alert" : undefined}
      >
        {text}
      </Typography.Paragraph>
      {failed ? null : (
        <Button size="sm" variant="ghost" onPress={onOpenChat}>
          <Button.Label>{t("dashboard.doc.openChatShort")}</Button.Label>
        </Button>
      )}
    </View>
  );
}

export function DashboardAskDock({
  draft,
  agent,
  model,
  onShowPart,
  onOpenChat,
}: {
  draft: DashboardPageDraft;
  agent: string;
  model: ReactNode;
  onShowPart: (partId: string) => void;
  onOpenChat: () => void;
}) {
  const { t } = useText();
  const insets = useSafeAreaInsets();
  if (!draft.shown) return null;
  return (
    <View className="gap-2 bg-sheet px-4 pt-2" style={{ paddingBottom: Math.max(insets.bottom, DOCK_KEYBOARD_GAP) }}>
      <View className="gap-2 rounded-grouped bg-grouped px-3 py-2">
        {draft.editing ? (
          <CommentEditor key={draft.editing.id} comment={draft.editing} draft={draft} />
        ) : (
          <>
            <DraftStatus draft={draft} agent={agent} onOpenChat={onOpenChat} />
            {draft.hasNotes ? (
              <View className="flex-row flex-wrap gap-2">
                {draft.pendingChoices.length > 0 ? (
                  <NotesMenu
                    icon={CircleCheck}
                    label={t("dashboard.doc.choice.count", { count: draft.pendingChoices.length })}
                    rows={draft.pendingChoices.map((choice) => ({
                      id: choice.part.id,
                      text: t("dashboard.doc.choice.row", { choice: choice.label, part: choice.part.label }),
                    }))}
                    clearLabel={t("dashboard.doc.choice.clear")}
                    onSelect={onShowPart}
                    onClear={draft.clearChoices}
                  />
                ) : null}
                {draft.pendingComments.length > 0 ? (
                  <NotesMenu
                    icon={MessageCircle}
                    label={t("dashboard.doc.comment.count", { count: draft.pendingComments.length })}
                    rows={draft.pendingComments.map((comment) => ({ id: comment.id, text: comment.text }))}
                    clearLabel={t("dashboard.doc.comment.clear")}
                    onSelect={(id) => {
                      const comment = draft.pendingComments.find((item) => item.id === id);
                      if (comment) onShowPart(comment.part.id);
                      draft.editComment(id);
                    }}
                    onClear={draft.clearComments}
                  />
                ) : null}
              </View>
            ) : null}
            <DockField
              value={draft.text}
              placeholder={
                draft.hasNotes ? t("dashboard.doc.ask.placeholderComments") : t("dashboard.doc.ask.placeholder")
              }
              label={t("dashboard.doc.ask.label", { agent })}
              onChange={draft.setText}
            />
            <View className="flex-row items-center justify-end gap-1">
              <View className="min-w-0 flex-1 flex-row">{model}</View>
              {draft.canClose ? (
                <DockButton icon={X} label={t("common.close")} onPress={() => draft.setAskOpen(false)} />
              ) : null}
              <DockButton
                icon={ArrowUp}
                label={t("dashboard.doc.ask.send")}
                primary
                disabled={(draft.text.trim() === "" && !draft.hasNotes) || draft.sending}
                onPress={() => void draft.send()}
              />
            </View>
          </>
        )}
      </View>
    </View>
  );
}
