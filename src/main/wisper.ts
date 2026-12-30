import {
  type GlobalShortcutStatus,
  IPC_ENDPOINTS,
  isGlobalShortcutKey,
  WISPER_OVERLAY_BOUNDS,
  type WisperConfiguration,
  type WisperPasteInput,
  type WisperPasteResult,
  type WisperStateEvent,
} from "@openbot/contracts/ipc";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import type { BrowserWindow, Display, Point, Rectangle } from "electron";
import { DesktopShortcut, type DesktopShortcutOptions } from "./desktop-shortcut";
import { type RendererIpcWindow, sendToRenderer } from "./renderer-ipc";
import type { ShortcutHold } from "./shortcut-key-state";

const logger = createOpenBotLogger("wisper");

const POLL_INTERVAL_MS = 15;
const DEBOUNCE_TICKS = 1;
const SOLO_MODIFIER_DEBOUNCE_TICKS = 12;
const HOLD_LIMIT_MS = 120_000;
const DISMISS_FALLBACK_MS = 2_000;

type WisperDisplay = Pick<Display, "id" | "bounds" | "workArea">;

interface WisperMainWindow extends RendererIpcWindow {
  once(event: "closed", listener: () => void): unknown;
  webContents: RendererIpcWindow["webContents"] & {
    on(
      event: "did-start-navigation",
      listener: (details: { isMainFrame: boolean; isSameDocument: boolean }) => void,
    ): unknown;
    on(event: "render-process-gone", listener: () => void): unknown;
  };
}

export interface WisperOptions extends DesktopShortcutOptions {
  available: boolean;
  screen: {
    getCursorScreenPoint(): Point;
    getDisplayNearestPoint(point: Point): WisperDisplay;
  };
  watchTalkKey: (talkKey: WisperConfiguration["talkKey"], excludeCode?: string | null) => ShortcutHold | null;
  watchKeyDown: (code: string) => ShortcutHold | null;
  watchAnyNonModifierKeyDown: () => ShortcutHold | null;
  isGlideActive: () => boolean;
  getMainWindow: () => WisperMainWindow | null;
  createWindow: (bounds: Rectangle) => BrowserWindow;
  loadWindow: (window: BrowserWindow) => Promise<void>;
  pasteText: (input: { text: string; pressEnter: boolean; keepInClipboard: boolean }) => Promise<WisperPasteResult>;
}

function bottomInsetFor({ bounds, workArea }: WisperDisplay): number {
  return Math.max(0, bounds.y + bounds.height - (workArea.y + workArea.height));
}

function overlayBoundsFor(display: WisperDisplay): Rectangle {
  const { bounds, workArea } = display;
  const inset = bottomInsetFor(display);
  const width = Math.min(WISPER_OVERLAY_BOUNDS.width, workArea.width);
  const height = WISPER_OVERLAY_BOUNDS.height + inset;
  return {
    x: workArea.x + Math.round((workArea.width - width) / 2),
    y: bounds.y + bounds.height - height,
    width,
    height,
  };
}

export class WisperController {
  readonly #options: WisperOptions;
  readonly #shortcut: DesktopShortcut;
  readonly #suspended = new Set<"lock" | "sleep">();
  readonly #followed = new WeakSet<WisperMainWindow>();
  #config: WisperConfiguration | null = null;
  #shortcutSuspended = false;
  #window: BrowserWindow | null = null;
  #windowReady = false;
  #pendingStart: WisperStateEvent | null = null;
  #pollTimer: ReturnType<typeof setInterval> | null = null;
  #holdWatcher: ShortcutHold | null = null;
  #escapeWatcher: ShortcutHold | null = null;
  #anyNonModifierWatcher: ShortcutHold | null = null;
  #downTicks = 0;
  #keyActive = false;
  #pendingToggle = false;
  #waitForRelease = false;
  #recording = false;
  #activeId = 0;
  #pasteableId = 0;
  #nextId = 0;
  #startedAt = 0;
  #dismissTimer: ReturnType<typeof setTimeout> | null = null;
  #destroyed = false;

  constructor(options: WisperOptions) {
    this.#options = options;
    this.#shortcut = new DesktopShortcut(options, () => this.#onFallbackShortcut());
  }

  get overlayRendererId(): number | undefined {
    return this.#window && !this.#window.isDestroyed() ? this.#window.webContents.id : undefined;
  }

  configure(config: WisperConfiguration | null): GlobalShortcutStatus {
    if (this.#destroyed || !this.#options.available) return "unavailable";
    if (!config) {
      this.#config = null;
      this.#activeId = 0;
      this.#pasteableId = 0;
      this.#stopWatching();
      this.#destroyWindow();
      return "off";
    }

    const mainWindow = this.#options.getMainWindow();
    if (!mainWindow || mainWindow.isDestroyed()) return "unavailable";
    this.#followMainWindow(mainWindow);

    const prev = this.#config;
    this.#config = config;
    const status = this.#restartWatching();
    if (status !== "on") {
      this.#destroyWindow();
      return status;
    }
    this.#ensureWindow();

    if (this.#windowReady) {
      this.#syncOverlayConfig(prev?.idleBehavior !== config.idleBehavior);
    }
    return status;
  }

  overlayReady(): void {
    this.#windowReady = true;
    if (this.#config) {
      this.#syncOverlayConfig(true);
    }
    if (this.#pendingStart) {
      const next = this.#pendingStart;
      this.#pendingStart = null;
      this.#sendEvent(next);
    }
  }

  async paste(input: WisperPasteInput): Promise<WisperPasteResult> {
    if (
      this.#destroyed ||
      this.#suspended.size > 0 ||
      this.#pasteableId === 0 ||
      input.id !== this.#pasteableId ||
      !this.#config
    ) {
      return { ok: false, reason: "empty" };
    }
    this.#pasteableId = 0;
    const text = input.text.trim();
    if (!text) return { ok: false, reason: "empty" };
    const { pressEnter, keepInClipboard } = this.#config;
    return this.#options.pasteText({ text, pressEnter, keepInClipboard });
  }

  dismissed(id: number): void {
    if (this.#activeId !== 0 && id !== this.#activeId) return;
    this.#clearDismissTimer();
    this.#recording = false;
    if (this.#config?.idleBehavior === "ambient" && !this.#suspended.size) return;
    if (this.#window && !this.#window.isDestroyed() && this.#window.isVisible()) {
      this.#window.hide();
    }
  }

  setSuspended(suspended: boolean): void {
    if (this.#destroyed || this.#shortcutSuspended === suspended) return;
    this.#shortcutSuspended = suspended;
    if (suspended && this.#recording) this.#cancelSession();
    this.#restartWatching();
  }

  suspend(reason: "lock" | "sleep"): void {
    this.#suspended.add(reason);
    if (this.#recording) this.#cancelSession();
    this.#activeId = 0;
    this.#pasteableId = 0;
    this.#pendingStart = null;
    this.#stopWatching();
    if (this.#windowReady) this.#sendEvent({ kind: "suspend", suspended: true });
    if (this.#window && !this.#window.isDestroyed() && this.#window.isVisible()) {
      this.#window.hide();
    }
  }

  resume(reason: "lock" | "sleep"): void {
    this.#suspended.delete(reason);
    if (!this.#suspended.size && this.#config) {
      const status = this.#restartWatching();
      if (status === "on" && this.#windowReady) {
        this.#sendEvent({ kind: "suspend", suspended: false });
        this.#syncOverlayConfig(true);
      }
    }
  }

  destroy(): void {
    this.#destroyed = true;
    this.#config = null;
    this.#activeId = 0;
    this.#pasteableId = 0;
    this.#stopWatching();
    this.#destroyWindow();
  }

  #syncOverlayConfig(repositionAmbient: boolean): void {
    const config = this.#config;
    const window = this.#window;
    if (!config || !window || window.isDestroyed()) return;
    const display = this.#options.screen.getDisplayNearestPoint(this.#options.screen.getCursorScreenPoint());
    const bottomInset = bottomInsetFor(display);
    if (config.idleBehavior === "ambient" && !this.#suspended.size && repositionAmbient) {
      window.setBounds(overlayBoundsFor(display), false);
      window.setIgnoreMouseEvents(true);
      if (!window.isVisible()) window.showInactive();
    }
    this.#sendEvent({
      kind: "config",
      overlayStyle: config.overlayStyle,
      idleBehavior: config.idleBehavior,
      doneHoldMs: config.doneHoldMs,
      keepMicWarm: config.keepMicWarm,
      bottomInset,
    });
    if (config.idleBehavior === "hide" && !this.#recording && window.isVisible()) {
      this.#clearDismissTimer();
      const current = this.#activeId;
      this.#dismissTimer = setTimeout(() => {
        if (this.#config?.idleBehavior === "hide" && !this.#recording && this.#activeId === current) {
          if (this.#window && !this.#window.isDestroyed() && this.#window.isVisible()) this.#window.hide();
        }
      }, DISMISS_FALLBACK_MS);
    }
  }

  #followMainWindow(window: WisperMainWindow): void {
    if (this.#followed.has(window)) return;
    this.#followed.add(window);
    const reset = () => {
      const main = this.#options.getMainWindow();
      if (!main || main === window) this.configure(null);
    };
    window.webContents.on("did-start-navigation", (details) => {
      if (details.isMainFrame && !details.isSameDocument) reset();
    });
    window.webContents.on("render-process-gone", reset);
    window.once("closed", reset);
  }

  #ensureWindow(): void {
    if (this.#window && !this.#window.isDestroyed()) return;
    const display = this.#options.screen.getDisplayNearestPoint(this.#options.screen.getCursorScreenPoint());
    const bounds = overlayBoundsFor(display);
    const window = this.#options.createWindow(bounds);
    window.setIgnoreMouseEvents(true);
    this.#window = window;
    this.#windowReady = false;
    window.once("closed", () => {
      if (this.#window === window) {
        this.#window = null;
        this.#windowReady = false;
        this.#recording = false;
      }
    });
    window.webContents.once("render-process-gone", () => {
      if (this.#window === window) this.#destroyWindow();
    });
    void this.#options.loadWindow(window).catch((error) => {
      logger.warn("Unable to load Wisper overlay window:", toLogValue(error));
    });
  }

  #destroyWindow(): void {
    this.#clearDismissTimer();
    this.#pendingStart = null;
    this.#recording = false;
    this.#windowReady = false;
    const window = this.#window;
    this.#window = null;
    if (window && !window.isDestroyed()) window.destroy();
  }

  #stopWatching(): void {
    if (this.#pollTimer !== null) {
      clearInterval(this.#pollTimer);
      this.#pollTimer = null;
    }
    this.#holdWatcher = null;
    this.#escapeWatcher = null;
    this.#anyNonModifierWatcher = null;
    this.#downTicks = 0;
    this.#keyActive = false;
    this.#pendingToggle = false;
    this.#waitForRelease = false;
    this.#shortcut.configure(null);
  }

  #restartWatching(): GlobalShortcutStatus {
    this.#stopWatching();
    if (this.#destroyed || !this.#config) return "off";
    if (this.#shortcutSuspended || this.#suspended.size > 0) return "on";

    const watcher = this.#options.watchTalkKey(this.#config.talkKey, null);
    if (watcher) {
      this.#holdWatcher = watcher;
      this.#escapeWatcher = this.#options.watchKeyDown("Escape");
      this.#anyNonModifierWatcher =
        this.#config.talkKey.code === null ? this.#options.watchAnyNonModifierKeyDown() : null;
      this.#waitForRelease = watcher();
      this.#pollTimer = setInterval(() => this.#pollKey(), POLL_INTERVAL_MS);
      return "on";
    }

    if (isGlobalShortcutKey(this.#config.talkKey)) {
      return this.#shortcut.configure(this.#config.talkKey);
    }
    return "taken";
  }

  #onFallbackShortcut(): void {
    if (!this.#config || this.#shortcutSuspended || this.#suspended.size > 0 || this.#options.isGlideActive()) return;
    if (this.#recording) this.#stopSession();
    else this.#startSession();
  }

  #pollKey(): void {
    const config = this.#config;
    const watcher = this.#holdWatcher;
    if (!config || !watcher) {
      this.#stopWatching();
      return;
    }

    const modifierOnly = config.talkKey.code === null;
    const otherKeyDown = modifierOnly && (this.#anyNonModifierWatcher?.() ?? false);

    if (this.#recording) {
      if (this.#escapeWatcher?.() || (modifierOnly && config.mode === "hold" && otherKeyDown)) {
        this.#cancelSession();
        this.#waitForRelease = true;
        this.#pendingToggle = false;
        return;
      }
      if (Date.now() - this.#startedAt >= HOLD_LIMIT_MS) {
        this.#stopSession();
        this.#waitForRelease = true;
        this.#pendingToggle = false;
        return;
      }
    }

    if (this.#options.isGlideActive()) {
      if (this.#recording) this.#cancelSession();
      this.#downTicks = 0;
      this.#keyActive = false;
      this.#pendingToggle = false;
      return;
    }

    const down = watcher();
    if (this.#waitForRelease) {
      if (!down) this.#waitForRelease = false;
      this.#downTicks = 0;
      this.#pendingToggle = false;
      return;
    }

    if (modifierOnly && otherKeyDown) {
      if (down || this.#pendingToggle) {
        this.#waitForRelease = down;
        this.#downTicks = 0;
        this.#pendingToggle = false;
      }
      return;
    }

    if (down) {
      if (modifierOnly && config.mode === "toggle") {
        this.#pendingToggle = true;
        return;
      }
      const requiredTicks = modifierOnly ? SOLO_MODIFIER_DEBOUNCE_TICKS : DEBOUNCE_TICKS;
      if (!this.#keyActive && ++this.#downTicks >= requiredTicks) {
        this.#keyActive = true;
        if (config.mode === "hold") {
          this.#startSession();
        } else if (this.#recording) {
          this.#stopSession();
        } else {
          this.#startSession();
        }
      }
      return;
    }

    this.#downTicks = 0;
    if (this.#pendingToggle) {
      this.#pendingToggle = false;
      if (this.#recording) this.#stopSession();
      else this.#startSession();
      return;
    }
    if (this.#keyActive) {
      this.#keyActive = false;
      if (config.mode === "hold" && this.#recording) {
        this.#stopSession();
      }
    }
  }

  #startSession(): void {
    const config = this.#config;
    if (!config) return;
    this.#ensureWindow();
    const window = this.#window;
    if (!window || window.isDestroyed()) return;

    this.#clearDismissTimer();
    const id = ++this.#nextId;
    this.#activeId = id;
    this.#pasteableId = id;
    this.#recording = true;
    this.#startedAt = Date.now();

    const display = this.#options.screen.getDisplayNearestPoint(this.#options.screen.getCursorScreenPoint());
    const bottomInset = bottomInsetFor(display);
    window.setBounds(overlayBoundsFor(display), false);
    window.setIgnoreMouseEvents(true);
    if (!window.isVisible()) window.showInactive();

    const event: WisperStateEvent = {
      kind: "start",
      id,
      overlayStyle: config.overlayStyle,
      mode: config.mode,
      bottomInset,
    };
    if (!this.#windowReady) {
      this.#pendingStart = event;
      return;
    }
    this.#sendEvent(event);
  }

  #stopSession(): void {
    if (!this.#recording) return;
    this.#recording = false;
    if (!this.#windowReady) {
      this.#pendingStart = null;
      if (
        this.#config?.idleBehavior !== "ambient" &&
        this.#window &&
        !this.#window.isDestroyed() &&
        this.#window.isVisible()
      ) {
        this.#window.hide();
      }
      return;
    }
    this.#sendEvent({ kind: "stop", id: this.#activeId });
  }

  #cancelSession(): void {
    if (!this.#recording) return;
    this.#recording = false;
    this.#pasteableId = 0;
    if (!this.#windowReady) {
      this.#pendingStart = null;
      if (
        this.#config?.idleBehavior !== "ambient" &&
        this.#window &&
        !this.#window.isDestroyed() &&
        this.#window.isVisible()
      ) {
        this.#window.hide();
      }
      return;
    }
    const id = this.#activeId;
    this.#sendEvent({ kind: "cancel", id });
    if (this.#config?.idleBehavior === "hide") {
      this.#clearDismissTimer();
      this.#dismissTimer = setTimeout(() => this.dismissed(id), DISMISS_FALLBACK_MS);
    }
  }

  #clearDismissTimer(): void {
    if (this.#dismissTimer !== null) {
      clearTimeout(this.#dismissTimer);
      this.#dismissTimer = null;
    }
  }

  #sendEvent(event: WisperStateEvent): void {
    const window = this.#window;
    if (!window || window.isDestroyed()) return;
    sendToRenderer(window, IPC_ENDPOINTS.wisper.state, event);
  }
}
