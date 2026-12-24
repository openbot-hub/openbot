import { splitTransferredItems } from "@openbot/ui/features/conversation/transferred-items";

export function droppedFiles(transfer: DataTransfer | null): File[] {
  const { files, folderNames } = splitTransferredItems(transfer);
  return folderNames.length > 0 ? [] : files;
}
