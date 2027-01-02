import { createWriteStream } from "node:fs";
import { stat } from "node:fs/promises";
import { extname } from "node:path";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { VOICE_AUDIO_LIMITS } from "@openbot/contracts/ipc";
import { downloadMediaMessage, extractMessageContent, getContentType, type WAMessage } from "@openbot/whatsapp/baileys";
import { Effect } from "effect";
import type { VoiceWaveformReader } from "../voice-notes";
import { createWhatsAppFetchProxy, WHATSAPP_MEDIA_PROXY_URL } from "./whatsapp-proxy";
import type { WhatsAppSession } from "./whatsapp-session";

const OGG_EXTENSIONS: ReadonlySet<string> = new Set([".ogg", ".oga", ".opus"]);

export const playsAsVoiceMessage = Effect.fn("WhatsAppMedia.playsAsVoiceMessage")(function* (file: {
  name: string;
  path: string;
}) {
  if (!OGG_EXTENSIONS.has(extname(file.name).toLowerCase())) return false;
  return yield* Effect.tryPromise(async () => {
    const { parseFile } = await import("music-metadata");
    const { format } = await parseFile(file.path, { duration: false, skipCovers: true });
    return format.container === "Ogg" && format.codec === "Opus" && format.numberOfChannels === 1;
  }).pipe(Effect.orElseSucceed(() => false));
});

export const recordingWaveform = Effect.fn("WhatsAppMedia.recordingWaveform")(
  function* (path: string, read: VoiceWaveformReader) {
    const short = yield* Effect.tryPromise(async () => {
      const { size } = await stat(path);
      if (size > VOICE_AUDIO_LIMITS.maximumRecordingBytes) return false;
      const { parseFile } = await import("music-metadata");
      const { format } = await parseFile(path, { duration: true, skipCovers: true });
      return (format.duration ?? 0) <= VOICE_AUDIO_LIMITS.maximumSeconds;
    });
    return short ? yield* read(path) : null;
  },
  Effect.orElseSucceed(() => null),
);

export async function downloadWhatsAppMedia(
  session: WhatsAppSession,
  message: WAMessage,
  destination: string,
  maxBytes: number,
  signal?: AbortSignal,
): Promise<void> {
  const socket = session.socket();
  const proxyUrl = await session.resolveProxyUrl(mediaProxyTarget(message), signal);
  signal?.throwIfAborted();
  const dispatcher = proxyUrl ? createWhatsAppFetchProxy(proxyUrl) : undefined;
  const requestOptions: RequestInit = {
    ...(signal ? { signal } : {}),
    ...(dispatcher ? { dispatcher } : {}),
  };
  try {
    const stream = await downloadMediaMessage(
      message,
      "stream",
      signal || dispatcher ? { options: requestOptions } : {},
      {
        logger: silentLogger,
        reuploadRequest: (stale) =>
          socket ? socket.updateMediaMessage(stale) : Promise.reject(new Error("not_connected")),
      },
    );
    let total = 0;
    const limit = new Transform({
      transform(chunk: Buffer, _encoding, done) {
        total += chunk.byteLength;
        done(total > maxBytes ? new Error("file_too_large") : null, chunk);
      },
    });
    const file = createWriteStream(destination, { mode: 0o600 });
    await (signal ? pipeline(stream, limit, file, { signal }) : pipeline(stream, limit, file));
  } finally {
    await dispatcher?.destroy().catch(() => undefined);
  }
}

const silentLogger = {
  level: "silent",
  child: () => silentLogger,
  trace: () => undefined,
  debug: () => undefined,
  info: () => undefined,
  warn: () => undefined,
  error: () => undefined,
};

function mediaProxyTarget(message: WAMessage): string {
  const content = extractMessageContent(message.message);
  const type = getContentType(content);
  const media = content && type ? content[type] : undefined;
  if (media && typeof media === "object" && "url" in media && typeof media.url === "string") {
    const parsed = URL.parse(media.url);
    if (parsed && (parsed.protocol === "https:" || parsed.protocol === "http:")) return parsed.toString();
  }
  return WHATSAPP_MEDIA_PROXY_URL;
}
