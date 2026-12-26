import { attachmentMimeTypeForName } from "@openbot/contracts/attachment-files";
import { type AttachmentSummary, filePreviewKindForFile } from "@openbot/contracts/ipc";
import { TEAM_API_ROUTES } from "@openbot/contracts/team-api-routes";
import { matchingSourceKeys } from "@openbot/i18n/source";
import { base64ToBytes } from "@openbot/team-client/base64";
import { currentText } from "@openbot/ui/text";
import { createSignal } from "solid-js";
import { type AttachmentMedia, type HostFile, SVG_TYPE, saveBytes } from "./attachment-media";

export interface FileNotice {
  tone: "info" | "danger";
  text: string;
}

export type FileOpener = ReturnType<typeof createFileOpener>;

const OPENING_NOTICE_DELAY_MS = 400;
const PLAIN_TEXT = "text/plain;charset=utf-8";
const SHARED_FOLDER_PATH = /^Shared[/\\]/u;
const TAB_TYPES: ReadonlySet<string> = new Set([
  "application/pdf",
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
  "video/mp4",
  "video/webm",
]);
const MISSING_FILE_KEYS: ReadonlySet<string> = new Set([
  "error.backend.workspacePathMissing",
  "error.backend.workspacePathMissingForMember",
]);
const NO_REASON_KEY = "error.team.requestFailed";
const UNCLEAR_KEYS: ReadonlySet<string> = new Set([...MISSING_FILE_KEYS, NO_REASON_KEY]);

export function createFileOpener(
  media: AttachmentMedia,
  download: (attachmentId: string) => Promise<HostFile>,
  readFile: (route: string) => Promise<HostFile>,
) {
  const [notice, setNotice] = createSignal<FileNotice | null>(null);
  const running = new Set<string>();
  let chat = 0;
  let disposed = false;

  function noticesHere(): (next: FileNotice) => void {
    const startedIn = chat;
    setNotice(null);
    return (next) => {
      if (!disposed && startedIn === chat) setNotice(next);
    };
  }

  async function run(key: string, name: string, work: () => Promise<FileNotice | null>): Promise<void> {
    if (running.has(key)) return;
    running.add(key);
    const show = noticesHere();
    const opening: FileNotice = { tone: "info", text: currentText().t("extension.file.opening", { name }) };
    const timer = setTimeout(() => show(opening), OPENING_NOTICE_DELAY_MS);
    const result = await work().catch((error: unknown): FileNotice => failure(error, name));
    clearTimeout(timer);
    running.delete(key);
    if (result) show(result);
    else setNotice((shown) => (shown === opening ? null : shown));
  }

  async function openInTab(file: HostFile, name: string, mimeType: string): Promise<FileNotice | null> {
    if (disposed) return null;
    const bytes = base64ToBytes(file.base64);
    const type = tabType(name, mimeType);
    if (!type) {
      saveBytes(name, bytes);
      return { tone: "info", text: currentText().t("extension.file.downloads", { name }) };
    }
    const url = URL.createObjectURL(new Blob([bytes], { type }));
    try {
      const tab = await chrome.tabs.create({ url });
      if (tab.id !== undefined) revokeWhenClosed(tab.id, url);
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
    return null;
  }

  function openLinked(key: string, path: string, routes: string[]): void {
    const name = linkedFileName(path);
    void run(key, name, async () => {
      const file = await firstFile(routes, readFile);
      return openInTab(file, file.name, attachmentMimeTypeForName(file.name));
    });
  }

  function openAttachment(attachment: AttachmentSummary): void {
    const loaded = media.url(attachment.id);
    if (loaded?.startsWith("blob:")) {
      setNotice(null);
      window.open(loaded, "_blank", "noopener");
      return;
    }
    void run(attachment.id, attachment.name, async () => {
      const mimeType = baseMimeType(attachment.mimeType) || attachmentMimeTypeForName(attachment.name);
      return openInTab(await download(attachment.id), attachment.name, mimeType);
    });
  }

  function saveAttachment(attachment: AttachmentSummary): void {
    const show = noticesHere();
    void media.save(attachment).catch((error: unknown) => show(failure(error, attachment.name)));
  }

  return {
    notice,
    clearNotice: () => setNotice(null),
    leaveChat() {
      chat += 1;
      setNotice(null);
    },
    openAttachment,
    attachmentAction(attachment: AttachmentSummary, action: string): void {
      if (action === "download") saveAttachment(attachment);
      else openAttachment(attachment);
    },
    openShared(agentId: string | null, path: string, asWritten?: string, cutPath?: string): void {
      const routes = [sharedRoute(path)];
      if (agentId && asWritten) routes.push(workspaceRoute(agentId, asWritten));
      if (cutPath) routes.push(sharedRoute(cutPath));
      openLinked(`shared:${path}`, path, routes);
    },
    openWorkspace(agentId: string, path: string, asWritten?: string): void {
      const routes = [workspaceRoute(agentId, path)];
      if (asWritten) routes.push(workspaceRoute(agentId, asWritten));
      if (SHARED_FOLDER_PATH.test(path)) routes.push(sharedRoute(decodedPath(path)));
      openLinked(`${agentId}:${path}`, path, routes);
    },
    dispose() {
      disposed = true;
    },
  };
}

async function firstFile(routes: string[], readFile: (route: string) => Promise<HostFile>): Promise<HostFile> {
  let refusal: unknown;
  for (const route of routes) {
    try {
      return await readFile(route);
    } catch (error) {
      if (refusal === undefined || (hasKey(refusal, MISSING_FILE_KEYS) && !hasKey(error, UNCLEAR_KEYS)))
        refusal = error;
    }
  }
  throw refusal;
}

function sharedRoute(path: string): string {
  return `${TEAM_API_ROUTES.sharedFiles}?${new URLSearchParams({ path })}`;
}

function workspaceRoute(agentId: string, path: string): string {
  return `${TEAM_API_ROUTES.workspaceFiles}?${new URLSearchParams({ botId: agentId, path })}`;
}

function tabType(name: string, mimeType: string): string | null {
  if (TAB_TYPES.has(mimeType)) return mimeType;
  const kinds = [mimeType, attachmentMimeTypeForName(name)].map((type) => filePreviewKindForFile(name, type));
  return kinds.includes("markdown") || kinds.includes("text") || mimeType === SVG_TYPE ? PLAIN_TEXT : null;
}

function baseMimeType(mimeType: string): string {
  return mimeType.split(";")[0]?.trim().toLowerCase() ?? "";
}

function decodedPath(path: string): string {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
}

function linkedFileName(path: string): string {
  return decodedPath(path).split(/[/\\]/u).filter(Boolean).at(-1) ?? path;
}

function hasKey(error: unknown, keys: ReadonlySet<string>): boolean {
  return error instanceof Error && matchingSourceKeys(error.message).some((key) => keys.has(key));
}

function failure(error: unknown, name: string): FileNotice {
  const { t, errorMessage } = currentText();
  if (hasKey(error, MISSING_FILE_KEYS)) return { tone: "danger", text: t("attachment.error.fileNotFound", { name }) };
  const fallback = t("attachment.error.openFile");
  return { tone: "danger", text: hasKey(error, UNCLEAR_KEYS) ? fallback : errorMessage(error, fallback) };
}

function revokeWhenClosed(tabId: number, url: string): void {
  const closed = (closedId: number) => {
    if (closedId !== tabId) return;
    chrome.tabs.onRemoved.removeListener(closed);
    URL.revokeObjectURL(url);
  };
  chrome.tabs.onRemoved.addListener(closed);
}
