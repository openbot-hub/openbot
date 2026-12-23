const GLIDE_LISTENING_CHANNEL = "openbot.glide.listening";

interface MutableConversation {
  muted: () => boolean;
  toggleMute: () => void;
}

function openChannel(): BroadcastChannel | undefined {
  return typeof BroadcastChannel === "function" ? new BroadcastChannel(GLIDE_LISTENING_CHANNEL) : undefined;
}

export function announceGlideListening(): () => void {
  const channel = openChannel();
  channel?.postMessage(true);
  return () => {
    channel?.postMessage(false);
    channel?.close();
  };
}

export function muteWhileGlideListens(conversation: MutableConversation): () => void {
  const channel = openChannel();
  let mutedForGlide = false;
  if (channel)
    channel.onmessage = ({ data }: MessageEvent<unknown>) => {
      if (data === true && !conversation.muted()) {
        mutedForGlide = true;
        conversation.toggleMute();
      } else if (data === false && mutedForGlide) {
        mutedForGlide = false;
        if (conversation.muted()) conversation.toggleMute();
      }
    };
  return () => channel?.close();
}
