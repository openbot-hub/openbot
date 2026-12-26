import type { BrowserWindow } from "electron";
import { usesX11Windows } from "./linux-wayland-output";

export function onceReadyToShow(window: BrowserWindow, show: () => void): void {
  let handled = false;
  const showOnce = () => {
    if (handled || window.isDestroyed()) return;
    handled = true;
    show();
  };
  window.once("ready-to-show", showOnce);
  const readyEventCanBeMissing = process.platform === "linux" && !usesX11Windows();
  if (readyEventCanBeMissing) window.webContents.once("did-finish-load", showOnce);
}
