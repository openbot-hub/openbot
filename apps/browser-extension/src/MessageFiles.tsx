import { attachmentMimeTypeForName, playableMediaKind } from "@openbot/contracts/attachment-files";
import { attachmentReferenceIds } from "@openbot/contracts/attachment-references";
import type { AttachmentSummary } from "@openbot/contracts/ipc";
import {
  AttachmentCards,
  type AttachmentMediaSource,
  thumbnailLimitFor,
} from "@openbot/ui/features/conversation/AttachmentCards";
import { ImageGeneration } from "@openbot/ui/features/conversation/ImageGeneration";
import { ImageGallery, isLightboxImage } from "@openbot/ui/features/conversation/ImageLightbox";
import { IMAGE_LOAD_RETRY_DELAYS_MS } from "@openbot/ui/features/conversation/image-load-retry";
import { createEffect, createMemo, createSignal, For, Match, onCleanup, Show, Switch } from "solid-js";
import type { AttachmentMedia } from "./attachment-media";

export function openAttachment(media: AttachmentMedia, attachment: AttachmentSummary): void {
  const url = media.url(attachment.id);
  if (url) window.open(url, "_blank", "noopener");
  else saveAttachment(media, attachment);
}

function saveAttachment(media: AttachmentMedia, attachment: AttachmentSummary): void {
  void media.save(attachment).catch(() => undefined);
}

function isPlayableMedia(attachment: AttachmentSummary): boolean {
  return playableMediaKind(attachment.mimeType || attachmentMimeTypeForName(attachment.name)) !== null;
}

function isImage(attachment: AttachmentSummary): boolean {
  return attachment.kind === "image" || attachment.previewKind === "image";
}

function decodes(url: string): Promise<boolean> {
  const image = new Image();
  image.src = url;
  return image.decode().then(
    () => true,
    () => false,
  );
}

export function MessageFiles(props: {
  text: string;
  attachments: AttachmentSummary[];
  media: AttachmentMedia;
  mine: boolean;
}) {
  const [unloaded, setUnloaded] = createSignal<ReadonlySet<string>>(new Set());
  const markUnloaded = (id: string) => setUnloaded((current) => (current.has(id) ? current : new Set(current).add(id)));
  const shownBefore = new Set<string>();
  const loading = new Set<string>();
  const retryTimers = new Set<ReturnType<typeof setTimeout>>();
  let disposed = false;
  onCleanup(() => {
    disposed = true;
    for (const timer of retryTimers) clearTimeout(timer);
    retryTimers.clear();
  });
  const loadedCopies = new Map<string, AttachmentSummary>();
  const withUrl = (attachment: AttachmentSummary) => {
    if (attachment.previewUrl || attachment.previewKind !== "image") return attachment;
    const url = props.media.url(attachment.id);
    if (!url) return attachment;
    const known = loadedCopies.get(attachment.id);
    if (known?.previewUrl === url) return known;
    const copy = { ...attachment, previewUrl: url };
    loadedCopies.set(attachment.id, copy);
    return copy;
  };
  const referencedIds = createMemo(() => attachmentReferenceIds(props.text));
  const standalone = createMemo(() =>
    props.attachments.filter(
      (attachment) => !referencedIds().has(attachment.id) || isImage(attachment) || isPlayableMedia(attachment),
    ),
  );
  const shownImages = createMemo(() => standalone().filter(isImage).map(withUrl));
  const arriving = (attachment: AttachmentSummary) =>
    attachment.previewKind === "image" &&
    !attachment.previewUrl &&
    attachment.size <= thumbnailLimitFor(props.media, attachment) &&
    !unloaded().has(attachment.id);
  const pictures = createMemo(() => {
    const ready = shownImages().filter((attachment) => isLightboxImage(attachment) && !unloaded().has(attachment.id));
    const waiting = shownImages().filter(arriving);
    return ready.length + waiting.length === 1 ? [...ready, ...waiting] : ready;
  });
  const files = createMemo(() => {
    const inPictures = new Set(pictures().map((attachment) => attachment.id));
    const shownInReply = (attachment: AttachmentSummary) =>
      !props.mine && referencedIds().has(attachment.id) && !isPlayableMedia(attachment);
    return standalone().filter((attachment) => !inPictures.has(attachment.id) && !shownInReply(attachment));
  });
  const load = (attachment: AttachmentSummary, attempt = 0): void => {
    void props.media
      .load(attachment)
      .catch(() => false)
      .then((loaded) => {
        if (disposed) return;
        const url = loaded ? props.media.url(attachment.id) : undefined;
        if (url) {
          loading.delete(attachment.id);
          void decodes(url).then((shown) => {
            if (!shown && !disposed) markUnloaded(attachment.id);
          });
          return;
        }
        const delay = loaded ? undefined : IMAGE_LOAD_RETRY_DELAYS_MS[attempt];
        if (delay === undefined) {
          loading.delete(attachment.id);
          markUnloaded(attachment.id);
          return;
        }
        const timer = setTimeout(() => {
          retryTimers.delete(timer);
          load(attachment, attempt + 1);
        }, delay);
        retryTimers.add(timer);
      });
  };
  createEffect(shownImages, (images) => {
    for (const attachment of images) {
      if (attachment.previewUrl) shownBefore.add(attachment.id);
      else if (shownBefore.has(attachment.id)) markUnloaded(attachment.id);
    }
  });
  createEffect(
    () => shownImages().filter(arriving),
    (waiting) => {
      for (const attachment of waiting) {
        if (shownBefore.has(attachment.id) || loading.has(attachment.id)) continue;
        loading.add(attachment.id);
        load(attachment);
      }
    },
  );
  const cardMedia: AttachmentMediaSource = {
    url: (id) => props.media.url(id),
    load: (attachment, limit) => props.media.load(attachment, limit),
    thumbnailLimit: props.media.thumbnailLimit,
    thumbnailLimitFor: (attachment) =>
      unloaded().has(attachment.id) ? -1 : thumbnailLimitFor(props.media, attachment),
    generatedImageLimit: props.media.generatedImageLimit,
    mediaLimit: props.media.mediaLimit,
  };
  const open = (attachment: AttachmentSummary) => openAttachment(props.media, attachment);
  const save = (attachment: AttachmentSummary) => saveAttachment(props.media, attachment);

  return (
    <>
      <Show when={pictures().length > 0}>
        <div class={props.mine ? "ch-pictures ch-pictures-user" : "ch-pictures"}>
          <Switch>
            <Match when={pictures().length > 1}>
              <ImageGallery images={pictures()} onOpen={open} onDownload={save} />
            </Match>
            <Match when={pictures().length === 1}>
              <div class="message-image-attachments">
                <For each={pictures()} keyed={false}>
                  {(attachment) => (
                    <ImageGeneration
                      presentation="attachment"
                      status="completed"
                      prompt={attachment().name}
                      aspectRatio="square"
                      attachment={attachment()}
                      loading={!attachment().previewUrl}
                      onPreview={open}
                      onDownload={save}
                    />
                  )}
                </For>
              </div>
            </Match>
          </Switch>
        </div>
      </Show>
      <Show when={files().length > 0}>
        <div class={props.mine ? "ch-files ch-files-user" : "ch-files"}>
          <AttachmentCards attachments={files()} mediaSource={cardMedia} onPreview={open} onAction={save} />
        </div>
      </Show>
    </>
  );
}
