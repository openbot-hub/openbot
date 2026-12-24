import type { AttachmentImportFile } from "@openbot/contracts/ipc";
import type { ComposerUploadFile } from "@openbot/ui/features/conversation/ComposerAttachmentRow";
import { createStore, onCleanup } from "solid-js";
import { composerDraftKey } from "../conversation-keys";
import type { ConversationTarget } from "../conversation-types";
import { isMissingAttachmentUpload } from "../restored-draft-attachments";

export interface AttachmentUpload {
  requestId: string;
  target: ConversationTarget;
  draftKey: string;
  files: AttachmentImportFile[];
  sent: number | null;
  stalled: boolean;
  error: string | null;
}

const STALL_WARNING_MS = 60_000;

interface StallWatch {
  sent: number;
  timer: ReturnType<typeof setTimeout> | undefined;
}

export function composerUploadFiles(uploads: readonly AttachmentUpload[]): ComposerUploadFile[] {
  return uploads.flatMap((upload) =>
    upload.files.map((file, index) => ({
      key: `${upload.requestId}:${index}`,
      uploadId: upload.requestId,
      preview: file.preview,
      name: file.name,
      size: file.size,
      sent: upload.files.length === 1 ? upload.sent : null,
      stalled: upload.stalled,
      error: upload.error,
      reattach: isMissingAttachmentUpload(upload.requestId),
    })),
  );
}

export function createAttachmentUploadStore() {
  const [state, setState] = createStore<{ uploads: AttachmentUpload[] }>({ uploads: [] });
  const started = new Set<string>();
  const stallWatches = new Map<string, StallWatch>();
  const find = (requestId: string) => state.uploads.find((upload) => upload.requestId === requestId);
  const setStalled = (requestId: string, stalled: boolean) =>
    setState((draft) => {
      const upload = draft.uploads.find((candidate) => candidate.requestId === requestId);
      if (upload) upload.stalled = stalled;
    });
  const stopStallWatch = (requestId: string) => {
    clearTimeout(stallWatches.get(requestId)?.timer);
    stallWatches.delete(requestId);
  };
  const watchStall = (requestId: string, sent: number, total: number) => {
    const watch = stallWatches.get(requestId);
    if (watch && sent <= watch.sent) {
      watch.sent = sent;
      return;
    }
    stopStallWatch(requestId);
    setStalled(requestId, false);
    const timer = sent < total ? setTimeout(() => setStalled(requestId, true), STALL_WARNING_MS) : undefined;
    stallWatches.set(requestId, { sent, timer });
  };
  onCleanup(() => {
    for (const requestId of [...stallWatches.keys()]) stopStallWatch(requestId);
  });

  return {
    list: (key: string) => state.uploads.filter((upload) => upload.draftKey === key),
    get: find,
    has: (requestId: string) => started.has(requestId),
    hasFailed: (key: string) => state.uploads.some((upload) => upload.error !== null && upload.draftKey === key),
    start(
      requestId: string,
      target: ConversationTarget,
      files: AttachmentImportFile[],
      draftKey = composerDraftKey(target),
    ) {
      started.add(requestId);
      stopStallWatch(requestId);
      setState((draft) => {
        const upload = draft.uploads.find((candidate) => candidate.requestId === requestId);
        if (upload) {
          upload.files = files;
          upload.sent = null;
          upload.stalled = false;
          upload.error = null;
        } else draft.uploads.push({ requestId, target, draftKey, files, sent: null, stalled: false, error: null });
      });
    },
    progress(requestId: string, sent: number, total: number) {
      if (!started.has(requestId)) return;
      watchStall(requestId, sent, total);
      setState((draft) => {
        const upload = draft.uploads.find((candidate) => candidate.requestId === requestId);
        if (upload) upload.sent = sent;
      });
    },
    fail(requestId: string, error: string) {
      stopStallWatch(requestId);
      setState((draft) => {
        const upload = draft.uploads.find((candidate) => candidate.requestId === requestId);
        if (!upload) return;
        upload.stalled = false;
        upload.error = error;
      });
    },
    remove(requestId: string) {
      started.delete(requestId);
      stopStallWatch(requestId);
      setState((draft) => {
        draft.uploads = draft.uploads.filter((upload) => upload.requestId !== requestId);
      });
    },
  };
}

export type AttachmentUploadStore = ReturnType<typeof createAttachmentUploadStore>;
