import type { BrowserWindow } from "electron";
import { drawsWithoutGpu } from "./gpu-compositing";
import { usesX11Windows } from "./linux-wayland-output";

export function onceReadyToShow(window: BrowserWindow, show: () => void): void {
  let handled = false;
  const showOnce = () => {
    if (handled || window.isDestroyed()) return;
    handled = true;
    show();
  };
  window.once("ready-to-show", showOnce);
  if (process.platform !== "linux" || usesX11Windows()) return;
  window.webContents.once("did-finish-load", () => {
    if (drawsWithoutGpu()) showOnce();
  });
}
