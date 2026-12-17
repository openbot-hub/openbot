import type { EmailTag } from "@openbot/contracts/ipc";
import { Typography } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { memo, useRef, useState } from "react";
import { Pressable, View } from "react-native";
import ReanimatedSwipeable, { type SwipeableMethods } from "react-native-gesture-handler/ReanimatedSwipeable";
import { useCSSVariable, useUniwind } from "uniwind";
import { HueDot, TagChip } from "@/features/email/components/email-marks";
import { type EmailListItem, emailRowTime, senderName } from "@/features/email/model/email-model";
import { type MenuAction, type MenuComponentRef, MenuView } from "@/shared/components/menu-view";
import { haptics } from "@/shared/lib/haptics";
import { isAndroid, longPressDelay } from "@/shared/lib/platform";
import { useText } from "@/shared/lib/text";
import { END_X, MIRROR_IN_RTL } from "@/shared/lib/text-direction";
import { typeScale } from "@/shared/lib/type-scale";
import { Archive, ChevronRight, Ellipsis, Mail, MailOpen, type OpenBotIcon, Paperclip, Star } from "@/shared/ui/icons";

const ACTION_WIDTH = 76;

export interface EmailThreadRowProps {
  item: EmailListItem;
  accountHue: number | null;
  accountAddress: string | null;
  tags: EmailTag[];
  draft: boolean;
  width: number | undefined;
  actions: MenuAction[];
  onOpen: (item: EmailListItem) => void;
  onAction: (item: EmailListItem, id: string) => void;
}

export const EmailThreadRow = memo(
  EmailThreadRowContent,
  (previous, next) =>
    previous.item === next.item &&
    previous.accountHue === next.accountHue &&
    previous.accountAddress === next.accountAddress &&
    previous.draft === next.draft &&
    previous.width === next.width &&
    previous.onOpen === next.onOpen &&
    previous.onAction === next.onAction &&
    previous.tags.map((tag) => `${tag.id}:${tag.name}:${tag.hue}`).join("|") ===
      next.tags.map((tag) => `${tag.id}:${tag.name}:${tag.hue}`).join("|") &&
    JSON.stringify(previous.actions) === JSON.stringify(next.actions),
);

function SwipeAction({
  label,
  icon: Icon,
  background,
  foreground,
  onPress,
}: {
  label: string;
  icon: OpenBotIcon;
  background: string;
  foreground: string;
  onPress?: () => void;
}) {
  const content = (
    <View
      className="flex-1 items-center justify-center gap-1"
      style={{ width: ACTION_WIDTH, backgroundColor: background }}
    >
      <Icon color={foreground} size={20} />
      <Typography.Paragraph type="body-xs" weight="semibold" style={{ color: foreground }}>
        {label}
      </Typography.Paragraph>
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={({ pressed }) => ({ opacity: pressed ? 0.72 : 1 })}
    >
      {content}
    </Pressable>
  );
}

function EmailThreadRowContent({
  item,
  accountHue,
  accountAddress,
  tags,
  draft,
  width,
  actions,
  onOpen,
  onAction,
}: EmailThreadRowProps) {
  const { t, format } = useText();
  const { theme } = useUniwind();
  const swipeable = useRef<SwipeableMethods>(null);
  const menuRef = useRef<MenuComponentRef | null>(null);
  const [measured, setMeasured] = useState<number>();
  const rowWidth = width ?? measured;
  const [accent, accentForeground, foreground, muted, background] = useThemeColor([
    "accent",
    "accent-foreground",
    "foreground",
    "muted",
    "background",
  ]);
  const [control, warning, sheet] = useCSSVariable(["--openbot-bg-control", "--openbot-warning", "--openbot-bg-sheet"]);
  const name = senderName(item.from);
  const time = emailRowTime(item.at, format);
  const run = (id: string) => {
    swipeable.current?.close();
    onAction(item, id);
  };
  const toggleRead = () => {
    void haptics.selection();
    run(item.unread ? "read" : "unread");
  };
  const archive = () => {
    void haptics.impact("light");
    run("archive");
  };
  const colorScheme = theme === "dark" ? ("dark" as const) : ("light" as const);
  const label = [
    item.unread ? t("mobile.email.row.unread") : null,
    draft ? t("mobile.email.row.draft") : null,
    name,
    item.subject,
    item.preview,
    time,
    item.starred ? t("mobile.email.place.starred") : null,
    item.attachments ? t("mobile.email.row.attachments") : null,
    item.count > 1 ? t("mobile.email.row.count", { count: item.count }) : null,
    accountAddress,
    ...tags.map((tag) => tag.name),
  ]
    .filter((part): part is string => Boolean(part))
    .join(", ");

  const renderLeading = () => (
    <SwipeAction
      label={item.unread ? t("mobile.email.swipe.read") : t("mobile.email.swipe.unread")}
      icon={item.unread ? MailOpen : Mail}
      background={String(accent)}
      foreground={String(accentForeground)}
      onPress={toggleRead}
    />
  );
  const renderTrailing = () => (
    <View className="flex-row">
      <MenuView colorScheme={colorScheme} actions={actions} onPressAction={(event) => run(event.nativeEvent.event)}>
        <View accessible accessibilityRole="button" accessibilityLabel={t("mobile.email.swipe.more")}>
          <SwipeAction
            label={t("mobile.email.swipe.more")}
            icon={Ellipsis}
            background={String(control)}
            foreground={String(foreground)}
          />
        </View>
      </MenuView>
      <SwipeAction
        label={t("mobile.email.action.archive")}
        icon={Archive}
        background={String(warning)}
        foreground={String(accentForeground)}
        onPress={archive}
      />
    </View>
  );

  const row = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityActions={[
        {
          name: item.unread ? "read" : "unread",
          label: t(item.unread ? "mobile.email.action.markRead" : "mobile.email.action.markUnread"),
        },
        {
          name: item.starred ? "unstar" : "star",
          label: t(item.starred ? "mobile.email.action.unstar" : "mobile.email.action.star"),
        },
        { name: "archive", label: t("mobile.email.action.archive") },
      ]}
      onAccessibilityAction={(event) => onAction(item, event.nativeEvent.actionName)}
      className="flex-row gap-2 py-2.5 pr-4 pl-2"
      style={({ pressed }) => ({ width: rowWidth, opacity: pressed ? 0.6 : 1, backgroundColor: String(sheet) })}
      onPress={() => {
        void haptics.selection();
        onOpen(item);
      }}
      delayLongPress={longPressDelay}
      onLongPress={() => {
        void haptics.longPress();
        if (isAndroid) menuRef.current?.show();
      }}
    >
      <View
        className="w-4 items-center gap-1.5 pt-1.5"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        {item.unread ? <View className="size-2.5 rounded-full" style={{ backgroundColor: String(accent) }} /> : null}
        {item.starred ? <Star size={12} color={String(warning)} fill={String(warning)} /> : null}
      </View>
      <View
        className="min-w-0 flex-1 gap-0.5"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <View className="flex-row items-center gap-1.5">
          <View className="min-w-0 shrink flex-row items-center gap-1.5">
            {draft ? (
              <Typography.Paragraph className="text-danger-text" style={typeScale.body}>
                {t("mobile.email.row.draft")}
              </Typography.Paragraph>
            ) : null}
            <Typography.Paragraph
              className={item.unread ? "shrink font-semibold" : "shrink"}
              numberOfLines={1}
              style={typeScale.body}
            >
              {name}
            </Typography.Paragraph>
            {item.count > 1 ? (
              <View className="rounded-full bg-control px-1.5">
                <Typography.Paragraph className="text-muted" style={typeScale.small}>
                  {format.number(item.count)}
                </Typography.Paragraph>
              </View>
            ) : null}
          </View>
          <View className="flex-1" />
          {item.attachments ? <Paperclip size={13} color={String(muted)} /> : null}
          <Typography.Paragraph className="text-muted" numberOfLines={1} style={typeScale.caption}>
            {time}
          </Typography.Paragraph>
          <ChevronRight size={14} color={String(muted)} style={MIRROR_IN_RTL} />
        </View>
        <View className="flex-row items-center gap-1.5">
          {accountHue !== null ? <HueDot hue={accountHue} size={8} /> : null}
          <Typography.Paragraph className="min-w-0 shrink" numberOfLines={1} style={typeScale.preview}>
            {item.subject}
          </Typography.Paragraph>
        </View>
        {item.preview ? (
          <Typography.Paragraph className="text-muted" numberOfLines={2} style={typeScale.preview}>
            {item.preview}
          </Typography.Paragraph>
        ) : null}
        {tags.length > 0 ? (
          <View className="flex-row flex-wrap gap-1 pt-1">
            {tags.map((tag) => (
              <TagChip key={tag.id} tag={tag} />
            ))}
          </View>
        ) : null}
      </View>
    </Pressable>
  );

  return (
    <View onLayout={width === undefined ? (event) => setMeasured(event.nativeEvent.layout.width) : undefined}>
      <ReanimatedSwipeable
        ref={swipeable}
        friction={1}
        overshootLeft={false}
        overshootRight={false}
        leftThreshold={ACTION_WIDTH / 2}
        rightThreshold={ACTION_WIDTH / 2}
        containerStyle={{ backgroundColor: String(background) }}
        childrenContainerStyle={{ backgroundColor: String(sheet) }}
        renderLeftActions={END_X === 1 ? renderLeading : renderTrailing}
        renderRightActions={END_X === 1 ? renderTrailing : renderLeading}
      >
        {rowWidth === undefined ? (
          row
        ) : (
          <MenuView
            {...(isAndroid ? { ref: menuRef, colorScheme } : null)}
            shouldOpenOnLongPress
            actions={actions}
            onPressAction={(event) => onAction(item, event.nativeEvent.event)}
          >
            {row}
          </MenuView>
        )}
      </ReanimatedSwipeable>
    </View>
  );
}
