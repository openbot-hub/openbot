import type { AttachmentSummary } from "@openbot/contracts/ipc";
import type { AgentMessage, MessageKind } from "@openbot/ui/data";
import { type MessageFile, messageFiles } from "@openbot/ui/features/conversation/MarkdownMessageText";
import { decodedPath } from "./message-image-files";
import type { createPanelsStore } from "./stores/panels-store";

type FileOpeners = Pick<
  ReturnType<typeof createPanelsStore>,
  "openSharedFile" | "openWorkspaceFile" | "openAttachedCopy"
>;

interface MessageFileSource {
  message: () => AgentMessage | undefined;
  messages: () => readonly AgentMessage[];
  agentId: () => string | undefined;
  inChannel: boolean;
}

function linkedFileName(path: string): string {
  const name = decodedPath(path.replace(/#.*$/u, "")).split(/[/\\]/u).pop() ?? "";
  return name.replace(/:\d+(?::\d+)?$/u, "");
}

export function createMessageFileLinks(source: MessageFileSource, open: FileOpeners) {
  const turnAttachmentsNamed = (path: string) => {
    const turnId = source.message()?.turnId;
    if (!turnId || /[/\\]/u.test(path)) return [];
    return source
      .messages()
      .filter((candidate) => candidate.turnId === turnId)
      .flatMap((candidate) => candidate.attachments ?? [])
      .filter((attachment) => attachment.name === path);
  };
  const linkedAttachment = (path: string) => onlyAttachment(turnAttachmentsNamed(linkedFileName(path)));
  const attachedCopy = (path: string) => {
    const attachment = linkedAttachment(path);
    return attachment ? () => open.openAttachedCopy(attachment, "tab") : undefined;
  };
  const chatAttachmentNamed = (path: string) => {
    const name = linkedFileName(path);
    const messages = source.messages();
    const clicked = messages.findIndex((candidate) => candidate.id === source.message()?.id);
    const sender = source.agentId();
    return onlyAttachment(
      messages
        .slice(0, clicked < 0 ? messages.length : clicked + 1)
        .filter(
          (candidate) =>
            candidate.author === "agent" &&
            !candidate.exchange &&
            (!source.inChannel || candidate.senderAgentId === sender),
        )
        .flatMap((candidate) => candidate.attachments ?? [])
        .filter((attachment) => attachment.name === name),
    );
  };
  const writtenFile = (asWritten: string | undefined, path: string) => {
    const agentId = source.agentId();
    if (!asWritten || !agentId) return undefined;
    return () =>
      open.openWorkspaceFile(
        asWritten,
        undefined,
        agentId,
        "tab",
        linkedAttachment(asWritten) ?? linkedAttachment(path),
        undefined,
        { copyWhenMissing: chatAttachmentNamed(asWritten) ?? chatAttachmentNamed(path) },
      );
  };
  const openShared = (path: string, asWritten?: string, cutPath?: string) =>
    open.openSharedFile(
      path,
      "tab",
      writtenFile(asWritten, path) ?? attachedCopy(path),
      cutPath,
      chatAttachmentNamed(path),
    );
  const openWorkspace = (path: string, asWritten?: string) =>
    open.openWorkspaceFile(
      path,
      undefined,
      source.agentId(),
      "tab",
      linkedAttachment(path),
      writtenFile(asWritten, path),
      { copyWhenMissing: chatAttachmentNamed(path) },
    );
  return { turnAttachmentsNamed, openShared, openWorkspace };
}

function onlyAttachment(attachments: readonly AttachmentSummary[]): AttachmentSummary | undefined {
  const matches = new Map(attachments.map((attachment) => [attachment.id, attachment]));
  return matches.size === 1 ? matches.values().next().value : undefined;
}

const LISTED_KINDS: ReadonlySet<MessageKind> = new Set(["text", "question"]);
const LISTED_FILES_LIMIT = 50;

export type ChatMessageFile = { key: string; name: string; folder: boolean; message: AgentMessage } & (
  | { kind: "attachment"; attachment: AttachmentSummary }
  | { kind: "link"; link: MessageFile; agentId: string | undefined }
);

export function chatMessageFiles(
  messages: readonly AgentMessage[],
  workspaceAgentId: (message: AgentMessage) => string | undefined,
): ChatMessageFile[] {
  const files = new Map<string, ChatMessageFile>();
  const linkedInTurn = new Set<string>();
  const add = (file: ChatMessageFile) => {
    if (!files.has(file.key)) files.set(file.key, file);
  };
  for (const message of messages.toReversed()) {
    if (files.size >= LISTED_FILES_LIMIT) break;
    if (message.streaming || message.actionMarker || !LISTED_KINDS.has(message.kind ?? "text")) continue;
    const agentId = workspaceAgentId(message);
    for (const link of messageFiles(message.body, message.author === "agent")) {
      if (link.kind === "workspace" && !agentId) continue;
      linkedInTurn.add(turnFileName(message, link.name));
      const owner = link.kind === "workspace" ? `${agentId}:` : "";
      const { name, folder } = link;
      add({ key: `${link.kind}:${owner}${link.path}`, kind: "link", name, folder, message, link, agentId });
    }
    for (const attachment of message.attachments ?? []) {
      const { id, name } = attachment;
      add({ key: `attachment:${id}`, kind: "attachment", name, folder: false, message, attachment });
    }
  }
  return [...files.values()]
    .filter((file) => file.kind === "link" || !linkedInTurn.has(turnFileName(file.message, file.name)))
    .slice(0, LISTED_FILES_LIMIT);
}

function turnFileName(message: AgentMessage, name: string): string {
  return `${message.turnId ?? message.id}:${name}`;
}
