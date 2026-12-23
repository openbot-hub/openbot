import type { AttachmentSummary } from "@openbot/contracts/ipc";
import { Pressable } from "react-native";
import Animated, { type SharedValue, useAnimatedStyle } from "react-native-reanimated";
import { useText } from "@/shared/lib/text";
import { FILL } from "../model/attachment-frame";
import type { GalleryTile } from "../model/image-gallery-layout";
import { FileCover, type PlayedVideo, useFileCover } from "./chat-file-cover";

const PAGE_SHARE = 0.5;

export function ChatFileTile({
  attachment,
  serverId,
  tile,
  radius,
  playedId,
  hiddenSource,
  onPlay,
}: {
  attachment: AttachmentSummary;
  serverId: string;
  tile: GalleryTile;
  radius: number;
  playedId: string | null;
  hiddenSource: SharedValue<boolean>;
  onPlay: (video: PlayedVideo) => void;
}) {
  const { t } = useText();
  const cover = useFileCover(serverId, attachment, { automatic: true, onPlay });
  const { state, video, progress } = cover.transfer;
  const played = playedId === attachment.id;
  const hiddenStyle = useAnimatedStyle(() => ({ opacity: played && hiddenSource.get() ? 0 : 1 }), [played]);
  const { name } = attachment;
  return (
    <Animated.View
      style={[
        { position: "absolute", left: tile.left, top: tile.top, width: tile.width, height: tile.height },
        hiddenStyle,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={
          video ? t("mobile.chat.video.play", { name }) : t("mobile.chat.attachment.preview", { name })
        }
        accessibilityState={{ disabled: state === "desktop", busy: state === "loading" }}
        accessibilityValue={state === "loading" ? { min: 0, max: 100, now: Math.round(progress * 100) } : undefined}
        disabled={state === "desktop"}
        onPress={cover.open}
        style={FILL}
      />
      <FileCover
        serverId={serverId}
        attachment={attachment}
        cover={cover}
        radius={radius}
        pageHeight={Math.round(tile.height * PAGE_SHARE)}
        cancelButton
      />
    </Animated.View>
  );
}
