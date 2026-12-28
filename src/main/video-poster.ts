import { randomUUID } from "node:crypto";
import { ATTACHMENT_PREVIEW_EDGE } from "@openbot/contracts/team-protocol/attachment-preview-v1";
import { Effect, Schema, Semaphore } from "effect";
import { BrowserWindow, session as electronSession, type Session } from "electron";
import { runCauseEffect } from "../backend/effect-boundary";
import type { PreviewFile } from "./attachment-previews";
import { fileResponse } from "./file-response";

const POSTER_PARTITION = "openbot-video-poster";
const VIDEO_SCHEME = "openbot-video";
const POSTER_TIMEOUT = "10 seconds";
const JPEG_QUALITY = 0.82;
const JPEG_DATA_URL = "data:image/jpeg;base64,";
const PAGE_POLICY = `default-src 'none'; media-src ${VIDEO_SCHEME}:`;

const PosterResult = Schema.NullOr(Schema.String);

class VideoPosterFailed extends Schema.TaggedError<VideoPosterFailed>()("VideoPosterFailed", {
  cause: Schema.Defect(),
}) {}

function firstFrameScript(url: string): string {
  return `new Promise((resolve) => {
  const video = document.createElement("video");
  video.muted = true;
  video.preload = "auto";
  video.onerror = () => resolve(null);
  video.onloadeddata = () => {
    const longSide = Math.max(video.videoWidth, video.videoHeight);
    if (longSide === 0) return resolve(null);
    const scale = Math.min(1, ${ATTACHMENT_PREVIEW_EDGE} / longSide);
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
    canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
    canvas.getContext("2d").drawImage(video, 0, 0, canvas.width, canvas.height);
    resolve(canvas.toDataURL("image/jpeg", ${JPEG_QUALITY}));
  };
  video.src = ${JSON.stringify(url)};
})`;
}

export class VideoPosterMaker {
  readonly #lock = Semaphore.makeUnsafe(1);
  readonly #videos = new Map<string, PreviewFile>();
  #session: Session | null = null;

  readonly make = Effect.fn("VideoPosterMaker.make")(function* (this: VideoPosterMaker, video: PreviewFile) {
    return yield* this.#lock.withPermit(
      Effect.acquireUseRelease(
        Effect.try({
          try: () => {
            this.#posterSession();
            const window = new BrowserWindow({
              show: false,
              width: 320,
              height: 240,
              webPreferences: {
                sandbox: true,
                contextIsolation: true,
                nodeIntegration: false,
                backgroundThrottling: false,
                partition: POSTER_PARTITION,
              },
            });
            const token = randomUUID().replaceAll("-", "");
            this.#videos.set(token, video);
            return { token, window };
          },
          catch: (cause) => new VideoPosterFailed({ cause }),
        }),
        ({ token, window }) => this.#firstFrame(window, `${VIDEO_SCHEME}://${token}`),
        ({ token, window }) =>
          Effect.sync(() => {
            this.#videos.delete(token);
            if (!window.isDestroyed()) window.destroy();
          }),
      ),
    );
  });

  readonly #firstFrame = Effect.fn("VideoPosterMaker.firstFrame")(function* (window: BrowserWindow, origin: string) {
    const contents = window.webContents;
    contents.setWindowOpenHandler(() => ({ action: "deny" }));
    contents.on("will-navigate", (event) => event.preventDefault());
    contents.on("will-redirect", (event) => event.preventDefault());
    const frame = yield* Effect.tryPromise({
      try: () =>
        contents.loadURL(`${origin}/page`).then(() => contents.executeJavaScript(firstFrameScript(`${origin}/video`))),
      catch: (cause) => new VideoPosterFailed({ cause }),
    }).pipe(
      Effect.flatMap((value) => Schema.decodeUnknownEffect(PosterResult)(value)),
      Effect.mapError((cause) => new VideoPosterFailed({ cause })),
      Effect.timeoutOrElse({
        duration: POSTER_TIMEOUT,
        orElse: () => Effect.fail(new VideoPosterFailed({ cause: new Error("The video gave no frame in time.") })),
      }),
    );
    return frame?.startsWith(JPEG_DATA_URL) ? Buffer.from(frame.slice(JPEG_DATA_URL.length), "base64") : null;
  });

  #posterSession(): Session {
    if (this.#session) return this.#session;
    const session = electronSession.fromPartition(POSTER_PARTITION);
    session.protocol.handle(VIDEO_SCHEME, async (request) => {
      const url = new URL(request.url);
      const video = this.#videos.get(url.hostname);
      if (!video) return new Response("Not found", { status: 404 });
      if (url.pathname === "/page")
        return new Response("<!doctype html><meta charset=utf-8><title>Video</title>", {
          headers: {
            "Content-Type": "text/html; charset=utf-8",
            "Content-Security-Policy": PAGE_POLICY,
            "Cache-Control": "no-store",
          },
        });
      if (url.pathname !== "/video") return new Response("Not found", { status: 404 });
      try {
        return await runCauseEffect(
          fileResponse(
            video.path,
            { "Content-Type": video.mimeType, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
            request.headers.get("Range"),
          ),
        );
      } catch {
        return new Response("Not found", { status: 404 });
      }
    });
    session.webRequest.onBeforeRequest((details, callback) =>
      callback({ cancel: !details.url.startsWith(`${VIDEO_SCHEME}:`) }),
    );
    session.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
    session.setPermissionCheckHandler(() => false);
    session.on("will-download", (event) => event.preventDefault());
    this.#session = session;
    return session;
  }
}
