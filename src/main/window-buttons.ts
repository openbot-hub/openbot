import { type LayoutDirection, localeDirection } from "@openbot/i18n";
import { app, type BrowserWindow } from "electron";

export const WINDOW_BUTTON_INSET = { x: 12, y: 13 } as const;
const WINDOW_BUTTON_GROUP_WIDTH = 59;

const placements = new WeakMap<BrowserWindow, () => void>();

function chromiumDirection(): LayoutDirection {
  return localeDirection(app.getLocale());
}

export function followWindowButtonSide(window: BrowserWindow, direction: () => LayoutDirection): void {
  if (process.platform !== "darwin") return;
  let mirrored = false;
  const place = (): void => {
    if (window.isDestroyed()) return;
    const mirror = direction() !== chromiumDirection();
    if (!mirror && !mirrored) return;
    mirrored = mirror;
    const x = mirror
      ? window.getBounds().width - WINDOW_BUTTON_INSET.x - WINDOW_BUTTON_GROUP_WIDTH
      : WINDOW_BUTTON_INSET.x;
    window.setWindowButtonPosition({ x, y: WINDOW_BUTTON_INSET.y });
  };
  placements.set(window, place);
  window.on("resize", place);
  place();
}

export function placeWindowButtons(windows: readonly BrowserWindow[]): void {
  for (const window of windows) placements.get(window)?.();
}
