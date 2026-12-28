import type { ServerSummary } from "@openbot/contracts/ipc";
import {
  MESSAGE_ATTACHMENTS_CAPABILITY,
  messageAttachmentLimit,
} from "@openbot/contracts/team-protocol/message-attachments-v1";

export function serverAttachmentLimit(server: ServerSummary | null | undefined): number {
  return messageAttachmentLimit(
    server?.kind !== "remote" || Boolean(server.compatibility?.capabilities.includes(MESSAGE_ATTACHMENTS_CAPABILITY)),
  );
}
