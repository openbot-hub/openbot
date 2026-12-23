export function droppedFiles(transfer: DataTransfer | null): File[] {
  if (!transfer) return [];
  const items = Array.from(transfer.items).filter((item) => item.kind === "file");
  if (items.some((item) => item.webkitGetAsEntry()?.isDirectory === true)) return [];
  return items.flatMap((item) => {
    const file = item.getAsFile();
    return file ? [file] : [];
  });
}
