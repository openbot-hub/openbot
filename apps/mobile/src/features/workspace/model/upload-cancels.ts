import type { RemoteFileUpload } from "@openbot/team-client/remote-peer";

const signals = new WeakMap<RemoteFileUpload, AbortSignal>();

export function withUploadSignal<T extends RemoteFileUpload>(input: T, signal: AbortSignal): T {
  const upload = { ...input };
  signals.set(upload, signal);
  return upload;
}

export function uploadSignal(upload: RemoteFileUpload): AbortSignal | undefined {
  return signals.get(upload);
}
