import { sourceText } from "@openbot/i18n/source";
import type { RemoteFileUpload } from "@openbot/team-client/remote-peer";
import type { ChatMessage } from "./chat-messages";

const UNEXPLAINED_HOST_REFUSALS = new Set([
  sourceText("error.team.requestFailed"),
  sourceText("error.remote.serverRequestFailed"),
]);

function mayBeGoneDraft(error: unknown): boolean {
  return error instanceof Error && UNEXPLAINED_HOST_REFUSALS.has(error.message);
}

export class ChatUploadCancelledError extends Error {
  constructor() {
    super("Attachment upload cancelled.");
  }
}

export async function uploadChatAttachments<T extends RemoteFileUpload, R = string>(
  files: T[],
  actions: {
    upload: (file: T, onProgress: (fraction: number) => void) => Promise<{ id: string }>;
    discard: (id: string) => Promise<void>;
    send: (ids: string[]) => Promise<R>;
    signal?: AbortSignal;
    progress?: (completed: number) => void;
    fileProgress?: (fraction: number) => void;
    uploaded?: readonly string[];
    keepUploaded?: (ids: readonly string[]) => void;
  },
): Promise<R> {
  const reused = actions.uploaded?.slice(0, files.length) ?? [];
  const ids = [...reused];
  let sending = false;
  try {
    actions.progress?.(ids.length);
    for (const file of files.slice(ids.length)) {
      if (actions.signal?.aborted) throw new ChatUploadCancelledError();
      actions.fileProgress?.(0);
      const upload = actions.upload(file, (fraction) => actions.fileProgress?.(fraction));
      ids.push((await untilCancelled(upload, actions)).id);
      actions.progress?.(ids.length);
    }
    if (actions.signal?.aborted) throw new ChatUploadCancelledError();
    sending = true;
    return await actions.send(ids);
  } catch (error) {
    if (actions.signal?.aborted) {
      void Promise.allSettled(ids.map(actions.discard));
      throw new ChatUploadCancelledError();
    }
    if (!sending && actions.keepUploaded) {
      actions.keepUploaded(ids);
      throw error;
    }
    await Promise.allSettled(ids.map(actions.discard));
    if (sending && reused.length && mayBeGoneDraft(error))
      return uploadChatAttachments(files, { ...actions, uploaded: [] });
    throw error;
  }
}

function untilCancelled(
  upload: Promise<{ id: string }>,
  { signal, discard }: { signal?: AbortSignal; discard: (id: string) => Promise<void> },
): Promise<{ id: string }> {
  if (!signal) return upload;
  return new Promise((resolve, reject) => {
    const cancel = () => reject(new ChatUploadCancelledError());
    signal.addEventListener("abort", cancel);
    upload
      .then((uploaded) => {
        if (signal.aborted) void discard(uploaded.id).catch(() => undefined);
        else resolve(uploaded);
      }, reject)
      .finally(() => signal.removeEventListener("abort", cancel));
  });
}

export function retainConfirmedAttachments(
  messages: ChatMessage[],
  receiptId: string,
  files: (RemoteFileUpload & { uri?: string })[],
  retain: (id: string, file: RemoteFileUpload & { localUri?: string }) => void,
): boolean {
  const message = messages.find((candidate) => candidate.id === receiptId);
  if (!message || message.kind !== "message") return false;
  for (const [index, attachment] of (message.attachments ?? []).entries()) {
    const file = files[index];
    if (file && !file.file)
      retain(attachment.id, { name: file.name, mimeType: file.mimeType, base64: file.base64, localUri: file.uri });
  }
  return true;
}
