import type { AttachmentSummary } from "@openbot/contracts/ipc";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useAnimatedReaction, useSharedValue } from "react-native-reanimated";
import { useText } from "@/shared/lib/text";
import { Files } from "@/shared/ui/icons";
import { FRAME_RADIUS } from "../model/attachment-frame";
import { storeImageGallery } from "../model/image-gallery-store";
import { type CardPoint, ChatCardStack, STACK_CARD_HEIGHT } from "./chat-card-stack";
import { chatVideo, FileCover, type PlayedVideo, touchesFileControl, useFileCover } from "./chat-file-cover";
import { ChatStackCount } from "./chat-stack-count";
import { isStackVideo, isUnsent } from "./use-file-transfer";
import { useListSettled } from "./use-list-settled";

const PAGE_HEIGHT = 116;

type TapCard = (point: CardPoint | null) => void;

export function useVideoPlayback(originRadius: number) {
  const [played, setPlayed] = useState<PlayedVideo | null>(null);
  const hiddenSource = useSharedValue(false);
  const viewer =
    chatVideo && played ? (
      <chatVideo.VideoFileViewer
        {...played}
        originRadius={originRadius}
        hiddenSource={hiddenSource}
        onDismissed={() => setPlayed(null)}
      />
    ) : null;
  return { played, play: setPlayed, hiddenSource, viewer };
}

export function ChatFileStack({
  attachments,
  uploads,
  serverId,
  alignment,
}: {
  attachments: readonly AttachmentSummary[];
  uploads?: readonly (number | undefined)[];
  serverId: string;
  alignment: "left" | "right";
}) {
  const { t, format } = useText();
  const settled = useListSettled();
  const { played, play, hiddenSource, viewer } = useVideoPlayback(FRAME_RADIUS);
  const hiddenCard = useSharedValue<string | null>(null);
  const playedId = played?.attachment.id ?? null;
  const taps = useRef(new Map<number, TapCard>());
  useAnimatedReaction(
    () => hiddenSource.get(),
    (hidden) => hiddenCard.set(hidden ? playedId : null),
    [playedId],
  );
  const total = attachments.reduce((bytes, attachment) => bytes + attachment.size, 0);

  return (
    <View className="gap-1">
      <ChatCardStack
        keys={attachments.map((attachment) => attachment.id)}
        alignment={alignment}
        busy={uploads !== undefined}
        label={(slot) => {
          const attachment = attachments[slot];
          const name = attachment?.name ?? "";
          return attachment && isStackVideo(attachment)
            ? t("mobile.chat.video.play", { name })
            : t("mobile.chat.attachment.preview", { name });
        }}
        hiddenSource={hiddenCard}
        onTap={(slot, point) => taps.current.get(slot)?.(point)}
      >
        {(slot, held) => {
          const attachment = attachments[slot];
          return attachment ? (
            <FileCard
              attachment={attachment}
              serverId={serverId}
              slot={slot}
              held={held}
              settled={settled}
              upload={uploads?.[slot]}
              taps={taps.current}
              onPlay={play}
            />
          ) : null;
        }}
      </ChatCardStack>
      <ChatStackCount
        icon={Files}
        alignment={alignment}
        disabled={attachments.some(isUnsent)}
        label={`${t("mobile.chat.fileGallery.count", { count: attachments.length })} · ${format.fileSize(total)}`}
        onPress={() => {
          const galleryId = storeImageGallery({ serverId, kind: "files", images: attachments });
          router.push({ pathname: "/image-gallery/[galleryId]", params: { galleryId } });
        }}
      />
      {viewer}
    </View>
  );
}

function FileCard({
  attachment,
  serverId,
  slot,
  held,
  settled,
  upload,
  taps,
  onPlay,
}: {
  attachment: AttachmentSummary;
  serverId: string;
  slot: number;
  held: boolean;
  settled: boolean;
  upload?: number;
  taps: Map<number, TapCard>;
  onPlay: (video: PlayedVideo) => void;
}) {
  const cover = useFileCover(serverId, attachment, { automatic: held && settled, upload, onPlay });
  useEffect(() => {
    taps.set(slot, (point) => {
      if (cover.transfer.state !== "loading") cover.open();
      else if (point && touchesFileControl(attachment, point, STACK_CARD_HEIGHT)) cover.transfer.cancel();
    });
    return () => {
      taps.delete(slot);
    };
  });
  return held ? (
    <FileCover
      serverId={serverId}
      attachment={attachment}
      cover={cover}
      radius={FRAME_RADIUS}
      pageHeight={PAGE_HEIGHT}
    />
  ) : null;
}
