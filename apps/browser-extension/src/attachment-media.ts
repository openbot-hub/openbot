import { attachmentMimeTypeForName, playableMediaKind } from "@openbot/contracts/attachment-files";
import type { AttachmentSummary } from "@openbot/contracts/ipc";
import {
  ATTACHMENT_PREVIEW_SOURCE_BYTES,
  ATTACHMENT_PREVIEW_SOURCE_TYPES,
} from "@openbot/contracts/team-protocol/attachment-preview-v1";
import { TEAM_PROTOCOL_V2_MAX_FILE_BYTES } from "@openbot/contracts/team-protocol/v2";
import { base64ToBytes, bytesToBase64 } from "@openbot/team-client/base64";
import { MOBILE_ATTACHMENT_BYTES, type RemoteDownloadWatch } from "@openbot/team-client/remote-peer";
import type {
  AttachmentDownloadState,
  AttachmentDownloads,
  AttachmentMediaSource,
} from "@openbot/ui/features/conversation/AttachmentCards";
import { createSignal, createStore } from "solid-js";

export interface HostFile {
  name: string;
  mimeType: string;
  base64: string;
}

export interface HostFiles {
  download: (attachmentId: string, watch?: RemoteDownloadWatch) => Promise<HostFile>;
  downloadPreview: (attachmentId: string) => Promise<HostFile>;
}

const THUMBNAIL_BYTES = 2 * 1024 * 1024;
const GENERATED_IMAGE_BYTES = 20 * 1024 * 1024;
const MEDIA_BYTES = TEAM_PROTOCOL_V2_MAX_FILE_BYTES;
const CACHE_BYTES = MEDIA_BYTES + 64 * 1024 * 1024;
const CONCURRENT_DOWNLOADS = 2;

const MEDIA_TYPES: ReadonlySet<string> = new Set([
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "image/avif",
  "audio/mpeg",
  "audio/mp4",
  "audio/wav",
  "audio/aac",
  "audio/ogg",
  "audio/flac",
  "video/quicktime",
  "video/mp4",
]);
const SVG_TYPE = "image/svg+xml";

interface Entry {
  url: string;
  bytes: number;
  object: boolean;
  copy: boolean;
}

export interface AttachmentMedia extends AttachmentMediaSource {
  downloads: AttachmentDownloads;
  open(attachment: AttachmentSummary): void;
  save(attachment: AttachmentSummary): Promise<void>;
  dispose(): void;
}

export function createAttachmentMedia(files: HostFiles, hostMakesCopies: boolean): AttachmentMedia {
  const entries = new Map<string, Entry>();
  const [shown, setShown] = createSignal<ReadonlyMap<string, string>>(new Map());
  const loading = new Map<string, Promise<boolean>>();
  const [downloads, setDownloads] = createStore<Record<string, AttachmentDownloadState>>({});
  const saving = new Set<string>();
  const waitingSaves: (() => void)[] = [];
  const waitingPreviews: (() => void)[] = [];
  let active = 0;
  let total = 0;
  let disposed = false;

  const store = (id: string, entry: Entry) => {
    entries.set(id, entry);
    total += entry.bytes;
    for (const [oldId, old] of entries) {
      if (total <= CACHE_BYTES || oldId === id) break;
      entries.delete(oldId);
      total -= old.bytes;
      if (old.object) URL.revokeObjectURL(old.url);
    }
    setShown(new Map([...entries].map(([key, value]) => [key, value.url])));
  };
  const slot = async (waiting: (() => void)[]) => {
    while (active >= CONCURRENT_DOWNLOADS) await new Promise<void>((resolve) => waiting.push(resolve));
    active += 1;
  };
  const countsTowardReceiveLimit = (attachment: AttachmentSummary) => attachment.size <= MOBILE_ATTACHMENT_BYTES;
  const release = () => {
    active -= 1;
    (waitingSaves.shift() ?? waitingPreviews.shift())?.();
  };
  const limitFor = (type: string, size: "thumbnail" | "generated") =>
    playableMediaKind(type) ? MEDIA_BYTES : size === "generated" ? GENERATED_IMAGE_BYTES : THUMBNAIL_BYTES;

  const loadsCopy = (attachment: AttachmentSummary) =>
    hostMakesCopies &&
    attachment.size > THUMBNAIL_BYTES &&
    attachment.size <= ATTACHMENT_PREVIEW_SOURCE_BYTES &&
    ATTACHMENT_PREVIEW_SOURCE_TYPES.has(mediaType(attachment) ?? "");

  async function fetchInto(attachment: AttachmentSummary, type: string, limit: number, copy: boolean) {
    const queued = copy || countsTowardReceiveLimit(attachment);
    if (queued) await slot(waitingPreviews);
    try {
      if (disposed) return false;
      const file = await (copy ? files.downloadPreview(attachment.id) : files.download(attachment.id));
      const bytes = base64ToBytes(file.base64);
      if (disposed || bytes.byteLength > limit) return false;
      store(
        attachment.id,
        type === SVG_TYPE
          ? { url: `data:${SVG_TYPE};base64,${bytesToBase64(bytes)}`, bytes: bytes.byteLength, object: false, copy }
          : {
              url: URL.createObjectURL(
                new Blob([bytes], { type: copy && MEDIA_TYPES.has(file.mimeType) ? file.mimeType : type }),
              ),
              bytes: bytes.byteLength,
              object: true,
              copy,
            },
      );
      return true;
    } catch {
      return false;
    } finally {
      if (queued) release();
    }
  }

  async function save(attachment: AttachmentSummary): Promise<void> {
    const { id, name, size } = attachment;
    if (saving.has(id)) return;
    saving.add(id);
    setDownloads((draft) => {
      draft[id] = { phase: "downloading", received: 0, total: size };
    });
    const queued = countsTowardReceiveLimit(attachment);
    if (queued) await slot(waitingSaves);
    try {
      if (disposed) return;
      const file = await files.download(id, {
        size,
        onProgress: (received, total) =>
          setDownloads((draft) => {
            if (draft[id]?.phase === "downloading") draft[id] = { phase: "downloading", received, total };
          }),
      });
      saveFile(name, base64ToBytes(file.base64));
      setDownloads((draft) => {
        delete draft[id];
      });
    } catch {
      setDownloads((draft) => {
        draft[id] = { phase: "failed" };
      });
    } finally {
      if (queued) release();
      saving.delete(id);
    }
  }

  return {
    thumbnailLimit: THUMBNAIL_BYTES,
    thumbnailLimitFor: (attachment) => (loadsCopy(attachment) ? ATTACHMENT_PREVIEW_SOURCE_BYTES : THUMBNAIL_BYTES),
    generatedImageLimit: GENERATED_IMAGE_BYTES,
    mediaLimit: MEDIA_BYTES,
    url: (id) => (disposed ? undefined : shown().get(id)),
    load(attachment, size = "thumbnail") {
      if (entries.has(attachment.id)) return Promise.resolve(true);
      const running = loading.get(attachment.id);
      if (running) return running;
      const type = mediaType(attachment);
      if (!type) return Promise.resolve(false);
      const limit = limitFor(type, size);
      const copy = size === "thumbnail" && loadsCopy(attachment);
      if (attachment.size > limit && !copy) return Promise.resolve(false);
      const job = fetchInto(attachment, type, limit, copy).finally(() => loading.delete(attachment.id));
      loading.set(attachment.id, job);
      return job;
    },
    downloads: { state: (id) => downloads[id], retry: (attachment) => void save(attachment) },
    open(attachment) {
      const entry = entries.get(attachment.id);
      if (entry && !entry.copy) window.open(entry.url, "_blank", "noopener");
      else void save(attachment);
    },
    save,
    dispose() {
      disposed = true;
      for (const entry of entries.values()) if (entry.object) URL.revokeObjectURL(entry.url);
      entries.clear();
    },
  };
}

function saveFile(name: string, bytes: Uint8Array<ArrayBuffer>): void {
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function mediaType(attachment: AttachmentSummary): string | null {
  const declared =
    attachment.mimeType.split(";")[0]?.trim().toLowerCase() || attachmentMimeTypeForName(attachment.name);
  return MEDIA_TYPES.has(declared) || declared === SVG_TYPE ? declared : null;
}
