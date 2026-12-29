import type { AgentTaskQueuedMessage } from "@openbot/contracts/ipc";
import { Typography } from "heroui-native";
import { Pressable, View } from "react-native";
import { ExpandChevron, useActivityColors } from "@/features/chat/components/chat-activity-line";
import { ChatFoldPanel, useChatFold } from "@/features/chat/components/chat-fold";
import { DisclosureItem } from "@/shared/components/disclosure";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { lineDirectionStyle } from "@/shared/lib/text-direction";
import { Clock } from "@/shared/ui/icons";

type QueuedMessages = readonly AgentTaskQueuedMessage[];

export function ThreadQueuedMessages({ messages }: { messages: QueuedMessages }) {
  const { t } = useText();
  const [first, second] = messages;
  if (!first) return null;
  if (second) return <FoldedMessages messages={messages} foldKey={`queued:${first.deliveryId}`} />;
  return (
    <View className="gap-2">
      <Typography.Paragraph type="body-xs" weight="semibold" className="px-1 text-text-secondary">
        {t("mobile.server.threads.queued")}
      </Typography.Paragraph>
      <QueuedMessageBubble text={first.text} />
    </View>
  );
}

function FoldedMessages({ messages, foldKey }: { messages: QueuedMessages; foldKey: string }) {
  const { t } = useText();
  const colors = useActivityColors();
  const { open, toggle } = useChatFold(foldKey, false);
  const label = t("mobile.server.threads.queuedCount", { count: messages.length });
  const preview = newestMessage(messages).text.trim();
  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={open ? label : `${label}. ${preview}`}
        accessibilityState={{ expanded: open }}
        className="min-h-11 flex-row items-center gap-2 rounded-[22px] bg-control/40 px-4 py-2"
        style={({ pressed }) => ({ borderCurve: "continuous", opacity: pressed ? 0.55 : 1 })}
        onPress={() => {
          void haptics.selection();
          toggle();
        }}
      >
        <Clock size={16} color={colors.muted} />
        <Typography.Paragraph type="body-xs" weight="semibold" className="shrink text-text-secondary">
          {label}
        </Typography.Paragraph>
        <View className="min-w-0 flex-1">
          {open ? null : (
            <Typography.Paragraph
              type="body-xs"
              numberOfLines={1}
              className="text-text-secondary"
              style={lineDirectionStyle(preview)}
            >
              {preview}
            </Typography.Paragraph>
          )}
        </View>
        <ExpandChevron open={open} />
      </Pressable>
      <ChatFoldPanel open={open} className="gap-2 pt-2">
        {messages.map((message, index) => (
          <DisclosureItem key={message.deliveryId} index={index}>
            <QueuedMessageBubble text={message.text} />
          </DisclosureItem>
        ))}
      </ChatFoldPanel>
    </View>
  );
}

function QueuedMessageBubble({ text }: { text: string }) {
  return (
    <View className="max-w-[92%] self-end rounded-[30px] bg-control/40 px-4 py-3" style={{ borderCurve: "circular" }}>
      <Typography.Paragraph numberOfLines={3} className="text-text-secondary">
        {text}
      </Typography.Paragraph>
    </View>
  );
}

function newestMessage(messages: QueuedMessages): AgentTaskQueuedMessage {
  return messages.reduce((newest, message) => (message.createdAt >= newest.createdAt ? message : newest));
}
