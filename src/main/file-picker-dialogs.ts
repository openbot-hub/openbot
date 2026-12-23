import {
  type BrowserWindow,
  dialog,
  type OpenDialogOptions,
  type OpenDialogReturnValue,
  type SaveDialogOptions,
  type SaveDialogReturnValue,
} from "electron";

const openFilePickers = new WeakMap<BrowserWindow, number>();

export function hasOpenFilePicker(window: BrowserWindow): boolean {
  return (openFilePickers.get(window) ?? 0) > 0;
}

async function countWhileOpen<Result>(parent: BrowserWindow, open: () => Promise<Result>): Promise<Result> {
  openFilePickers.set(parent, (openFilePickers.get(parent) ?? 0) + 1);
  try {
    return await open();
  } finally {
    openFilePickers.set(parent, (openFilePickers.get(parent) ?? 1) - 1);
  }
}

export function showOpenDialog(
  parent: BrowserWindow | null,
  options: OpenDialogOptions,
): Promise<OpenDialogReturnValue> {
  if (!parent) return dialog.showOpenDialog(options);
  return countWhileOpen(parent, () => dialog.showOpenDialog(parent, options));
}

export function showSaveDialog(
  parent: BrowserWindow | null,
  options: SaveDialogOptions,
): Promise<SaveDialogReturnValue> {
  if (!parent) return dialog.showSaveDialog(options);
  return countWhileOpen(parent, () => dialog.showSaveDialog(parent, options));
}
