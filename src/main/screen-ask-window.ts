import {
  type ChatWindowTarget,
  GLIDE_ENTRY_HEIGHT,
  GLIDE_TOOLBAR_HEIGHT,
  type GlideTarget,
  type GlideWorkspace,
  type GlobalShortcutKey,
  type GlobalShortcutStatus,
  IPC_ENDPOINTS,
  isScreenAskImage,
  type ScreenAskChat,
  type ScreenAskConfiguration,
  type ScreenAskDraft,
  type ScreenAskImage,
  type ScreenAskLaunch,
  type ScreenAskPanelSize,
  type ScreenAskReplies,
  type ScreenAskSession,
  type ScreenAskTarget,
  type ScreenAskWorkspace,
  type ScreenAssistantCommand,
  type ScreenShortcutStatuses,
  screenAskPanel,
} from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { createOpenBotLogger } from "@openbot/logging";
import { Deferred, Effect } from "effect";
import type { BrowserWindow, Display, Point, Rectangle } from "electron";
import type { ScreenCaptureFailed } from "../backend/agent/screen-capture";
import { DesktopShortcut, type DesktopShortcutOptions } from "./desktop-shortcut";
import { forceActivateX11Window } from "./linux-x11-activation";
import { letPointerThrough } from "./pointer-forwarding-gate";
import { sendToRenderer } from "./renderer-ipc";
import type { AssistantPanel, AssistantSession } from "./screen-assistant-bridge";
import { sameRectangle } from "./screen-geometry";
import { insideScreen, screenSessionImage, selectionBounds } from "./screen-session-image";
import type { ShortcutHold } from "./shortcut-key-state";

const logger = createOpenBotLogger("screen-ask");
const STARTUP_LIMIT_MS = 15_000;
const STANDBY_DELAY_MS = 1_500;
const GLIDE_STANDBY_DELAY_MS = 260;
const GLIDE_CLOSE_LIMIT_MS = 750;
const GLIDE_REOPEN_LIMIT_MS = 3_000;
const DRAFT_LIFETIME_MS = 60_000;
const HOLD_CHECK_MS = 30;
const SHORT_PRESS_MS = 300;
const HOLD_LIMIT_MS = 120_000;
const SESSION_PANEL = { width: 432, height: 360 };
const COMPACT_PANEL = { width: 380, height: 128 };
const QUICK_PANEL = { width: 336, height: GLIDE_TOOLBAR_HEIGHT };
const QUICK_CONTROLS = { width: 336, height: 180 };

type ScreenAskDisplay = Pick<Display, "id" | "label" | "scaleFactor" | "bounds" | "workArea">;

interface ScreenAskOptions extends DesktopShortcutOptions {
  available: boolean;
  onShortcutRecording: (recording: boolean) => void;
  holdShortcut: (shortcut: GlobalShortcutKey) => ShortcutHold | null;
  assistantSupported: (serverId: string) => boolean;
  createAssistant: (panel: AssistantPanel) => AssistantSession;
  screen: {
    getCursorScreenPoint(): Point;
    getDisplayNearestPoint(point: Point): ScreenAskDisplay;
  };
  captureDisplay: (displayId: string, live?: boolean) => Effect.Effect<ScreenAskImage, ScreenCaptureFailed>;
  confirmSession: (
    window: BrowserWindow,
    agent: string | null,
    server: string,
    source: { area: Rectangle } | { display: string },
  ) => Effect.Effect<boolean>;
  stopControl: (target: ChatWindowTarget) => Effect.Effect<void>;
  getMainWindow: () => BrowserWindow | null;
  presentMainWindow: (window: BrowserWindow) => void;
  createWindow: (bounds: Rectangle) => BrowserWindow;
  loadWindow: (window: BrowserWindow) => Promise<void>;
  showInDock: (target: ScreenAskTarget, displayId: number) => boolean;
  reportFailure: (reason: ScreenAskFailure) => void;
}

export type ScreenAskFailure = "permission" | "denied" | "capture" | "monitor" | "send" | "window";

interface SelectionWindow {
  window: BrowserWindow;
  display: ScreenAskDisplay;
  snapshot: Deferred.Deferred<ScreenAskLaunch, Error> | null;
  shortcutPreview: "recording" | "active" | null;
  claimed: boolean;
  sending: boolean;
  closeAfterSend: boolean;
  abort: AbortController;
  target: ScreenAskTarget | null;
  imageSize?: Pick<ScreenAskImage, "width" | "height">;
  session?:
    | (ScreenAskSession & { kind: "area" })
    | { kind: "quick"; serverId: string; workspace: GlideWorkspace; includeScreen: boolean };
  assistant?: ReturnType<ScreenAskOptions["createAssistant"]> | undefined;
  confirming: boolean;
  capturing: boolean;
  pendingCompact?: ScreenAskPanelSize | undefined;
  panelSize?: ScreenAskPanelSize;
  ignoringPointer?: boolean;
  shown: boolean;
  deadline: ReturnType<typeof setTimeout> | undefined;
}

interface TalkHold {
  held: ShortcutHold;
  startedAt: number;
  opened: boolean;
  timer: ReturnType<typeof setInterval>;
}

interface ClosingPanel {
  window: BrowserWindow;
  id: number;
  hidden: boolean;
  deadline: ReturnType<typeof setTimeout>;
}

function selectionWindow(window: BrowserWindow, display: ScreenAskDisplay, claimed = false): SelectionWindow {
  return {
    window,
    display,
    snapshot: claimed ? null : Deferred.makeUnsafe<ScreenAskLaunch, Error>(),
    shortcutPreview: null,
    claimed,
    sending: false,
    closeAfterSend: false,
    abort: new AbortController(),
    target: null,
    confirming: false,
    capturing: false,
    shown: false,
    deadline: undefined,
  };
}

function showFocused(window: BrowserWindow): void {
  window.show();
  window.focus();
  if (process.platform === "linux") forceActivateX11Window(window);
}

function sameDisplay(a: ScreenAskDisplay, b: ScreenAskDisplay): boolean {
  return a.id === b.id && a.scaleFactor === b.scaleFactor && sameRectangle(a.bounds, b.bounds);
}

function relativeWorkArea({ bounds, workArea }: ScreenAskDisplay): Rectangle {
  return { ...workArea, x: Math.max(0, workArea.x - bounds.x), y: Math.max(0, workArea.y - bounds.y) };
}

function menuBarHeight({ bounds, workArea }: ScreenAskDisplay) {
  return process.platform === "darwin" ? Math.max(0, workArea.y - bounds.y) : 0;
}

function glideBounds(display: ScreenAskDisplay, layout: ScreenAskPanelSize): Rectangle {
  const { workArea } = display;
  const size = layout === true || layout === "typing" ? QUICK_PANEL : QUICK_CONTROLS;
  const height = size.height + (typeof layout === "string" ? GLIDE_ENTRY_HEIGHT : 0);
  const width = Math.min(size.width, workArea.width);
  const inset = menuBarHeight(display);
  return {
    x: workArea.x + Math.round((workArea.width - width) / 2),
    y: workArea.y - inset,
    width,
    height: Math.min(height, workArea.height) + inset,
  };
}

function panelBounds(entry: SelectionWindow): Rectangle {
  const bounds = entry.window.getBounds();
  const inset = entry.session?.kind === "quick" ? menuBarHeight(entry.display) : 0;
  return { ...bounds, y: bounds.y + inset, height: bounds.height - inset };
}

function keepMenuBarAccessible(entry: SelectionWindow, y: number) {
  const inset = menuBarHeight(entry.display);
  const overMenu = inset > 0 && y < inset;
  if (entry.ignoringPointer === overMenu) return;
  entry.ignoringPointer = overMenu;
  letPointerThrough(null, entry.window, overMenu);
}

function cancelSnapshot(entry: SelectionWindow) {
  if (!entry.snapshot) return;
  Deferred.doneUnsafe(entry.snapshot, Effect.fail(new Error(sourceText("error.backend.windowUnavailable"))));
  entry.snapshot = null;
}

function rendererId(entry: SelectionWindow | ClosingPanel | null) {
  return entry && !entry.window.isDestroyed() ? entry.window.webContents.id : undefined;
}

function failureReason(reason: string): ScreenAskFailure {
  if (reason === sourceText("error.agent.screenCapturePermissionMissing")) return "permission";
  if (reason === sourceText("error.agent.screenCaptureDenied")) return "denied";
  return reason === sourceText("error.agent.screenCaptureMonitorUnknown") ? "monitor" : "capture";
}

export class ScreenAskWindowController {
  readonly #options: ScreenAskOptions;
  #workspace: ScreenAskConfiguration | null = null;
  #selection: SelectionWindow | null = null;
  #closing: ClosingPanel | null = null;
  #closeNumber = 0;
  #waiting: SelectionWindow | null = null;
  #draft: ScreenAskDraft | null = null;
  #expiry: ReturnType<typeof setTimeout> | undefined;
  readonly #shortcut: DesktopShortcut;
  readonly #modeShortcut: DesktopShortcut;
  readonly #shortcutListeners = new Set<() => void>();
  #standby: ReturnType<typeof setTimeout> | undefined;
  #used = false;
  #modeShown = true;
  #talkHold: TalkHold | null = null;
  #standbyFailed = false;
  #destroyed = false;
  readonly #followed = new WeakSet<BrowserWindow>();
  #permissionShown = false;

  constructor(options: ScreenAskOptions) {
    this.#options = options;
    this.#shortcut = new DesktopShortcut(options, () => this.#activate("askScreen"));
    this.#modeShortcut = new DesktopShortcut(options, () => this.#activate("screenMode"));
    this.#shortcut.onChange(() => this.#shortcutChanged());
    this.#modeShortcut.onChange(() => this.#shortcutChanged());
  }

  get rendererId(): number | undefined {
    return rendererId(this.#selection);
  }

  get glideRendererId(): number | undefined {
    return this.#selection?.session?.kind === "quick" ? rendererId(this.#selection) : undefined;
  }

  get waitingRendererId(): number | undefined {
    return rendererId(this.#waiting);
  }

  get closingRendererId(): number | undefined {
    return rendererId(this.#closing);
  }

  get assistantCursor() {
    return this.#selection?.assistant?.cursor;
  }

  get hasWorkspace(): boolean {
    return this.#workspace !== null;
  }

  get hasAgent(): boolean {
    return !!this.#workspace?.agentId;
  }

  get accelerator(): string | null {
    return this.#shortcut.accelerator;
  }

  get modeAvailable(): boolean {
    return this.available && (!this.#workspace || this.#options.assistantSupported(this.#workspace.serverId));
  }

  get modeAccelerator(): string | null {
    return this.#modeShortcut.accelerator;
  }

  onShortcutChange(listener: () => void): () => void {
    this.#shortcutListeners.add(listener);
    return () => this.#shortcutListeners.delete(listener);
  }

  get available(): boolean {
    return this.#options.available && !this.#destroyed;
  }

  configure(workspace: ScreenAskConfiguration | null): ScreenShortcutStatuses {
    if (!this.available) return { askScreen: "unavailable", screenMode: "unavailable" };
    if (
      this.#draft &&
      (workspace?.serverId !== this.#draft.serverId ||
        !workspace.agents.some((agent) => agent.id === this.#draft?.agentId))
    )
      this.#clearDraft();
    if (this.#selection) {
      const current = this.#selection.session ?? this.#selection.target;
      const agents = new Set(workspace?.agents.map((agent) => agent.id));
      const removed =
        current && "agentId" in current
          ? !agents.has(current.agentId)
          : !current && this.#workspace?.agents.some((agent) => !agents.has(agent.id));
      const screenTurnedOff = this.#workspace?.glide.screen && !workspace?.glide.screen;
      const seesScreen = this.#selection.session?.kind === "quick" && this.#selection.session.workspace.glide.screen;
      if (workspace?.serverId !== this.#workspace?.serverId || removed || (screenTurnedOff && seesScreen)) this.close();
    }
    if (workspace?.serverId !== this.#workspace?.serverId) {
      this.#discardWaiting();
      this.#discardClosing();
    }
    this.#workspace = workspace;
    if (!this.modeAvailable) this.#discardClosing();
    if (!this.modeAvailable && this.#selection?.session?.kind === "quick") this.close();
    const main = this.#options.getMainWindow();
    if (main && !this.#followed.has(main)) {
      this.#followed.add(main);
      const reset = () => {
        if (main === this.#options.getMainWindow() || !this.#options.getMainWindow()) this.configure(null);
      };
      main.webContents.on("did-start-navigation", (details) => {
        if (details.isMainFrame && !details.isSameDocument) reset();
      });
      main.webContents.on("render-process-gone", reset);
      main.once("closed", reset);
    }
    const previewing = this.#selection?.shortcutPreview === "recording";
    if (previewing && !workspace?.shortcut && this.#selection) {
      this.#selection.shortcutPreview = null;
      this.#options.onShortcutRecording(false);
    }
    const askScreen = this.#shortcut.configure(previewing ? null : (workspace?.shortcut ?? null));
    const registeredMode = this.#modeShortcut.configure(
      previewing || !this.modeAvailable ? null : (workspace?.modeShortcut ?? null),
    );
    const screenMode = this.modeAvailable ? registeredMode : "unavailable";
    if (this.#modeShown !== this.modeAvailable) {
      this.#modeShown = this.modeAvailable;
      this.#shortcutChanged();
    }
    this.#scheduleStandby();
    return { askScreen, screenMode };
  }

  previewShortcut(shortcut: GlobalShortcutKey | null): GlobalShortcutStatus {
    const entry = this.#selection;
    if (
      !this.available ||
      !entry ||
      entry.snapshot ||
      entry.target ||
      entry.session ||
      entry.confirming ||
      entry.sending ||
      !this.#workspace?.shortcut
    )
      return "unavailable";
    this.#options.onShortcutRecording(shortcut === null);
    entry.shortcutPreview = shortcut ? "active" : "recording";
    this.#modeShortcut.configure(shortcut && this.modeAvailable ? (this.#workspace.modeShortcut ?? null) : null);
    return this.#shortcut.configure(shortcut);
  }

  #activate(command: keyof ScreenShortcutStatuses): void {
    const current = this.#selection;
    if (this.#talkHold || current?.sending || current?.confirming) return;
    const quick = current?.session?.kind === "quick";
    if (command === "screenMode") {
      if (this.#startTalkHold(quick)) return;
      if (quick) this.dismissMode();
      else this.openMode();
    } else if (current && !quick && (current.session || !current.target)) this.close();
    else this.open();
  }

  #startTalkHold(quick: boolean): boolean {
    const shortcut = this.#workspace?.modeShortcut;
    const held = this.#workspace?.glide.input === "push" && shortcut ? this.#options.holdShortcut(shortcut) : null;
    if (!held) return false;
    if (!quick) this.openMode();
    if (this.#selection?.session?.kind !== "quick") return true;
    this.#talkHold = {
      held,
      startedAt: Date.now(),
      opened: !quick,
      timer: setInterval(() => this.#checkTalkHold(), HOLD_CHECK_MS),
    };
    if (quick && this.#selection.shown) this.#sendTalk(true);
    return true;
  }

  #checkTalkHold(): void {
    const hold = this.#talkHold;
    if (!hold) return;
    const heldMs = Date.now() - hold.startedAt;
    if (hold.held() && heldMs < HOLD_LIMIT_MS) return;
    this.#endTalkHold();
    if (heldMs >= SHORT_PRESS_MS) {
      this.#sendTalk(false);
      return;
    }
    if (!hold.opened) {
      this.dismissMode();
      return;
    }
    this.#sendTalk(false);
    const entry = this.#selection;
    if (entry?.shown && entry.window.isVisible()) showFocused(entry.window);
  }

  #endTalkHold(): void {
    clearInterval(this.#talkHold?.timer);
    this.#talkHold = null;
  }

  #sendTalk(held: boolean): void {
    const entry = this.#selection;
    if (entry?.shown && entry.session?.kind === "quick")
      sendToRenderer(entry.window, IPC_ENDPOINTS.screenAsk.modeChange, { mode: "talk", held });
  }

  #shortcutChanged(): void {
    for (const listener of this.#shortcutListeners) listener();
  }

  open(target?: ChatWindowTarget): void {
    this.#open(target, false);
  }

  openMode(target?: GlideTarget): void {
    if (target && target.serverId !== this.#workspace?.serverId) return;
    if (target?.agentId && !this.#workspace?.agents.some((agent) => agent.id === target.agentId)) return;
    this.#open(undefined, true);
  }

  #open(target: ChatWindowTarget | undefined, quick: boolean): void {
    const workspace = this.#workspace;
    if (!this.available || !workspace || (quick ? !this.modeAvailable : !workspace.agentId)) return;
    if (
      target &&
      (target.serverId !== workspace.serverId || !workspace.agents.some((agent) => agent.id === target.agentId))
    )
      return;
    const current = this.#selection;
    if (current?.sending || current?.confirming) return;
    const sameAgent =
      !target || !current?.session || current.session.kind === "quick" || current.session.agentId === target.agentId;
    if (current && sameAgent && (current.session?.kind === "quick") === quick && (current.session || !current.target)) {
      if (current.window.isVisible()) current.window.focus();
      return;
    }
    if (current) this.close();
    try {
      this.#start(!quick && target && workspace.agentId ? { ...workspace, agentId: target.agentId } : workspace, quick);
    } catch {
      this.close();
      this.#options.reportFailure("window");
    }
  }

  #start(workspace: ScreenAskConfiguration, quick: boolean): void {
    if (!quick && (this.#draft?.serverId !== workspace.serverId || this.#draft.agentId !== workspace.agentId))
      this.#clearDraft();
    this.#used = true;
    this.#standbyFailed = false;
    const { screen } = this.#options;
    const cursor = screen.getCursorScreenPoint();
    const display = screen.getDisplayNearestPoint(cursor);
    if (!quick) this.#discardClosing();
    const resume = this.#takeClosing();
    if (!resume) this.#cancelStandby();
    if (!quick && this.#waiting && !sameDisplay(this.#waiting.display, display)) this.#discardWaiting();
    const entry = resume ? selectionWindow(resume, display, true) : (this.#waiting ?? this.#prepare(display));
    if (!resume) this.#waiting = null;
    this.#selection = entry;
    entry.display = display;
    entry.deadline = setTimeout(() => this.#fail(entry, "window"), STARTUP_LIMIT_MS);
    if (quick) {
      const topInset = menuBarHeight(display);
      const { serverId, serverName, modeShortcut, glide } = workspace;
      const activeWorkspace = {
        serverId,
        serverName,
        ...(modeShortcut && this.modeAccelerator && { modeShortcut }),
        glide,
      };
      entry.session = { kind: "quick", serverId, workspace: activeWorkspace, includeScreen: false };
      entry.panelSize = glide.input === "type" ? "typing" : true;
      entry.window.setBounds(glideBounds(display, entry.panelSize), false);
      entry.window.setMovable(false);
      if (topInset || resume) keepMenuBarAccessible(entry, cursor.y - entry.window.getBounds().y);
      const launch = { mode: "quick" as const, workspace: activeWorkspace, ...(topInset && { topInset }) };
      if (entry.snapshot) Deferred.doneUnsafe(entry.snapshot, Effect.succeed(launch));
      else if (!sendToRenderer(entry.window, IPC_ENDPOINTS.screenAsk.modeChange, launch))
        throw new Error(sourceText("error.backend.windowUnavailable"));
      return;
    }
    if (workspace.agentId === null) {
      this.close();
      return;
    }
    void Effect.runPromise(this.#capture(entry, workspace), { signal: entry.abort.signal }).catch(() =>
      this.#fail(entry, "capture"),
    );
  }

  #prepare(display: ScreenAskDisplay): SelectionWindow {
    const { createWindow, loadWindow } = this.#options;
    const window = createWindow(display.bounds);
    const entry = selectionWindow(window, display);
    this.#watchWindow(window);
    void loadWindow(window).catch(() => this.#fail(entry, "window"));
    return entry;
  }

  #watchWindow(window: BrowserWindow): void {
    const active = () => (this.#selection?.window === window ? this.#selection : null);
    if (process.platform === "darwin") {
      window.webContents.on("before-mouse-event", (_event, mouse) => {
        const entry = active();
        if (entry?.session?.kind === "quick" && (mouse.type === "mouseMove" || mouse.type === "mouseEnter"))
          keepMenuBarAccessible(entry, mouse.y);
      });
    }
    window.on("show", () => {
      const current = active();
      if (current) this.#shown(current);
    });
    window.once("closed", () => {
      if (this.#closing?.window === window) return this.#discardClosing();
      if (this.#waiting?.window === window) return this.#discardWaiting();
      const current = active();
      if (!current) return;
      this.#forget();
      if (!current.shown) this.#options.reportFailure("window");
    });
    window.webContents.once("render-process-gone", () => {
      if (this.#closing?.window === window) return this.#discardClosing();
      const current = active() ?? (this.#waiting?.window === window ? this.#waiting : null);
      if (current) this.#fail(current, "window");
    });
    window.on("hide", () => {
      if (active()?.session) this.close();
    });
    window.webContents.on("did-start-navigation", (details) => {
      if (!details.isMainFrame || details.isSameDocument) return;
      if (active()?.shown || this.#closing?.window === window) this.close();
    });
    window.on("blur", () => {
      const current = active();
      if (!current || current.target || current.session || current.confirming || !window.isVisible()) return;
      if (current.sending) window.hide();
      else this.#dismiss();
    });
  }

  #shown(entry: SelectionWindow): void {
    clearTimeout(entry.deadline);
    entry.shown = true;
    if (entry.session?.kind !== "quick") return;
    if (this.#talkHold) this.#sendTalk(true);
    this.#scheduleStandby(GLIDE_STANDBY_DELAY_MS);
  }

  dismissMode(): void {
    const entry = this.#selection;
    if (entry?.session?.kind !== "quick") return;
    if (entry.snapshot) {
      this.close();
      return;
    }
    const { window } = entry;
    const id = ++this.#closeNumber;
    this.#forget();
    window.setIgnoreMouseEvents(true);
    this.#closing = {
      window,
      id,
      hidden: false,
      deadline: setTimeout(() => this.#discardClosing(), GLIDE_CLOSE_LIMIT_MS),
    };
    if (!sendToRenderer(window, IPC_ENDPOINTS.screenAsk.modeChange, { mode: "closing", id })) this.#discardClosing();
  }

  modeClosed(id: number): void {
    const panel = this.#closing;
    if (panel?.id !== id || panel.hidden) return;
    if (this.#waiting?.claimed) {
      this.#discardClosing();
      return;
    }
    clearTimeout(panel.deadline);
    panel.hidden = true;
    panel.window.hide();
    panel.deadline = setTimeout(() => this.#discardClosing(), GLIDE_REOPEN_LIMIT_MS);
  }

  #takeClosing(): BrowserWindow | undefined {
    const panel = this.#closing;
    if (!panel) return;
    this.#closing = null;
    clearTimeout(panel.deadline);
    if (!panel.window.isDestroyed()) return panel.window;
  }

  #discardClosing(): void {
    this.#takeClosing()?.destroy();
  }

  #cancelStandby(): void {
    clearTimeout(this.#standby);
    this.#standby = undefined;
  }

  #discardWaiting(): void {
    const entry = this.#waiting;
    if (!entry) return;
    this.#waiting = null;
    cancelSnapshot(entry);
    if (!entry.window.isDestroyed()) entry.window.destroy();
  }

  #scheduleStandby(delay = STANDBY_DELAY_MS): void {
    if (this.#standby !== undefined || !this.#wantsStandby()) return;
    this.#standby = setTimeout(() => {
      this.#standby = undefined;
      if (!this.#wantsStandby()) return;
      const { screen } = this.#options;
      try {
        this.#waiting = this.#prepare(screen.getDisplayNearestPoint(screen.getCursorScreenPoint()));
      } catch {
        this.#standbyFailed = true;
        logger.warn("Could not prepare the screen selection window.");
      }
    }, delay);
  }

  #wantsStandby(): boolean {
    return (
      process.platform === "darwin" &&
      this.available &&
      !this.#standbyFailed &&
      !this.#waiting &&
      (!this.#selection || (this.#selection.session?.kind === "quick" && this.#selection.shown)) &&
      this.#workspace !== null &&
      (this.#used || this.#shortcut.accelerator !== null || this.#modeShortcut.accelerator !== null)
    );
  }

  #fail(entry: SelectionWindow, reason: ScreenAskFailure): void {
    if (this.#waiting === entry) {
      this.#standbyFailed = true;
      this.#discardWaiting();
      return;
    }
    if (this.#selection !== entry) return;
    this.close();
    this.#options.reportFailure(reason);
  }

  readonly #capture = Effect.fn("ScreenAsk.capture")(function* (
    this: ScreenAskWindowController,
    entry: SelectionWindow,
    workspace: ScreenAskWorkspace,
  ) {
    const { screen, captureDisplay } = this.#options;
    const { display } = entry;
    const result = yield* captureDisplay(String(display.id)).pipe(Effect.result);
    if (entry !== this.#selection || !entry.snapshot) return;
    if (result._tag === "Failure") {
      this.#fail(entry, failureReason(result.failure.reason));
      return;
    }
    const point = screen.getCursorScreenPoint();
    const { bounds } = display;
    entry.imageSize = { width: result.success.width, height: result.success.height };
    yield* Deferred.succeed(entry.snapshot, {
      workspace,
      ...(this.#draft ? { draft: this.#draft.text } : {}),
      image: result.success,
      workArea: relativeWorkArea(display),
      cursor: {
        x: Math.max(0, Math.min(bounds.width - 1, point.x - bounds.x)),
        y: Math.max(0, Math.min(bounds.height - 1, point.y - bounds.y)),
      },
    });
  });

  takeSnapshot(rendererId: number): Effect.Effect<ScreenAskLaunch, Error> {
    const entry =
      rendererId === this.rendererId ? this.#selection : rendererId === this.waitingRendererId ? this.#waiting : null;
    if (!entry?.snapshot || entry.claimed) return Effect.fail(new Error("No screen selection is waiting."));
    entry.claimed = true;
    if (entry === this.#waiting && this.#closing?.hidden) this.#discardClosing();
    return Deferred.await(entry.snapshot).pipe(
      Effect.tap(() => {
        if (entry !== this.#selection) return Effect.fail(new Error(sourceText("error.backend.windowUnavailable")));
        entry.snapshot = null;
        return Effect.void;
      }),
    );
  }

  ready(): void {
    const entry = this.#selection;
    if (!entry || entry.snapshot || entry.target || entry.sending || entry.shown) return;
    if (entry.session?.kind === "quick") {
      if (entry.window.isVisible()) {
        this.#shown(entry);
        if (!this.#workspace?.glide.screen) this.#assistantFor({ kind: "prepare" })?.prepareOverlay();
        return;
      }
      if (!this.#workspace?.glide.screen) {
        this.#onceShown(entry, () => this.#assistantFor({ kind: "prepare" })?.prepareOverlay());
        const input = entry.session.workspace.glide.input;
        if (!this.#talkHold && (input === "push" || input === "type")) showFocused(entry.window);
        else entry.window.showInactive();
        return;
      }
      if (this.#talkHold) {
        entry.window.showInactive();
        return;
      }
    }
    showFocused(entry.window);
  }

  readonly startSession = Effect.fn("ScreenAsk.startSession")(function* (
    this: ScreenAskWindowController,
    session: ScreenAskSession,
  ) {
    const entry = this.#selection;
    const workspace = this.#workspace;
    const agent = workspace?.agents.find((item) => item.id === session.agentId);
    if (
      !entry?.shown ||
      !entry.imageSize ||
      entry.snapshot ||
      entry.session ||
      entry.confirming ||
      entry.target ||
      entry.sending ||
      !entry.window.isVisible() ||
      !entry.window.isFocused() ||
      !agent ||
      workspace?.serverId !== session.serverId ||
      !insideScreen(session.area, entry.imageSize) ||
      !session.covers.every((rect) => entry.imageSize && insideScreen(rect, entry.imageSize))
    )
      return false;
    const approved = yield* this.#confirm(entry, agent.name, workspace.serverName, session.area);
    if (!approved) return false;
    const { bounds } = entry.display;
    const selection = selectionBounds(session.area, entry.imageSize, bounds);
    const panel = screenAskPanel(relativeWorkArea(entry.display), selection, SESSION_PANEL);
    this.#clearDraft();
    entry.session = { ...session, kind: "area" };
    entry.window.setBounds({ ...panel, x: bounds.x + panel.x, y: bounds.y + panel.y }, false);
    entry.window.setMovable(true);
    return true;
  }).bind(this);

  #confirm(entry: SelectionWindow, agent: string | null, server: string, area: Rectangle | null) {
    entry.confirming = true;
    const source = area ? { area } : { display: entry.display.label || String(entry.display.id) };
    return this.#options.confirmSession(entry.window, agent, server, source).pipe(
      Effect.map((approved) => approved && entry === this.#selection && entry.window.isVisible()),
      Effect.ensuring(
        Effect.sync(() => {
          entry.confirming = false;
        }),
      ),
    );
  }

  takeInk(rendererId: number) {
    const assistant = this.#selection?.assistant;
    if (!assistant || assistant.inkRendererId !== rendererId)
      throw new Error(sourceText("error.backend.windowUnavailable"));
    return assistant.takeInk();
  }

  assistantCommand(command: ScreenAssistantCommand): void {
    const entry = this.#selection;
    if (command.kind === "prepare" && entry?.session?.kind === "quick" && !entry.shown && !entry.snapshot) {
      this.#onceShown(entry, () => this.#assistantFor(command)?.command(command));
      return;
    }
    this.#assistantFor(command)?.command(command);
  }

  #onceShown(entry: SelectionWindow, run: () => void): void {
    entry.window.once("show", () => {
      if (this.#selection === entry && entry.window.isVisible() && this.modeAvailable) run();
    });
  }

  #assistantFor(command: ScreenAssistantCommand): AssistantSession | undefined {
    const entry = this.#selection;
    const session = entry?.session;
    const workspace = this.#workspace;
    if (
      !entry?.shown ||
      !entry.window.isVisible() ||
      entry.confirming ||
      entry.snapshot ||
      session?.kind !== "quick" ||
      !workspace ||
      workspace.serverId !== session.serverId ||
      !this.modeAvailable ||
      (command.kind === "accept" && !entry.window.isFocused())
    )
      throw new Error(sourceText("error.backend.windowUnavailable"));
    if (command.kind === "speech" && !session.includeScreen) return;
    if (command.kind === "say" && command.utteranceId !== undefined && !session.includeScreen)
      throw new Error(sourceText("error.backend.windowUnavailable"));
    if (!entry.assistant) {
      if (command.kind !== "say" && command.kind !== "prepare") return;
      entry.assistant = this.#options.createAssistant({
        panel: entry.window,
        panelBounds: () => panelBounds(entry),
        workspace: session.workspace,
        display: entry.display.bounds,
        workArea: relativeWorkArea(entry.display),
        cursor: () => this.#options.screen.getCursorScreenPoint(),
        capture: () => this.#captureFrame(session),
        sharing: () =>
          entry === this.#selection &&
          entry.session === session &&
          session.includeScreen &&
          !entry.window.isDestroyed() &&
          entry.window.isVisible() &&
          this.modeAvailable,
      });
    }
    return entry.assistant;
  }

  readonly setIncludeScreen = Effect.fn("ScreenAsk.setIncludeScreen")(function* (
    this: ScreenAskWindowController,
    enabled: boolean,
  ) {
    const entry = this.#selection;
    if (entry && !entry.shown && enabled) yield* untilShown(entry.window);
    if (
      !entry?.shown ||
      entry !== this.#selection ||
      entry.session?.kind !== "quick" ||
      entry.snapshot ||
      !entry.window.isVisible()
    )
      return false;
    const session = entry.session;
    if (!enabled) {
      entry.assistant?.close();
      entry.assistant = undefined;
      entry.session = { ...session, includeScreen: false };
      return false;
    }
    const workspace = this.#workspace;
    const savedApproval = workspace?.glide.screen === true;
    if (
      !this.modeAvailable ||
      workspace?.serverId !== session.serverId ||
      entry.confirming ||
      (!savedApproval && !entry.window.isFocused())
    )
      return false;
    if (session.includeScreen) return true;
    const approved = savedApproval || (yield* this.#confirm(entry, null, workspace.serverName, null));
    if (!approved || entry !== this.#selection || entry.session !== session || !this.modeAvailable) return false;
    entry.assistant?.close();
    entry.assistant = undefined;
    entry.session = { ...session, includeScreen: true };
    this.assistantCommand({ kind: "prepare" });
    return true;
  }).bind(this);

  captureSession(): Effect.Effect<ScreenAskImage, Error> {
    return this.#captureFrame(undefined);
  }

  readonly #captureFrame = Effect.fn("ScreenAsk.captureFrame")(function* (
    this: ScreenAskWindowController,
    expected: SelectionWindow["session"],
  ) {
    const entry = this.#selection;
    if (
      !entry?.session ||
      (expected ? expected !== entry.session || !this.modeAvailable : entry.session.kind !== "area") ||
      entry.capturing ||
      entry.confirming ||
      !entry.window.isVisible() ||
      (entry.session.kind === "quick" ? !entry.session.includeScreen : !entry.imageSize)
    )
      return yield* Effect.fail(new Error(sourceText("error.backend.windowUnavailable")));
    const { session, imageSize, display, window } = entry;
    const panel = panelBounds(entry);
    entry.capturing = true;
    return yield* Effect.acquireUseRelease(
      this.#options.captureDisplay(String(display.id), session.kind === "quick").pipe(
        Effect.mapError((error) => new Error(this.#captureText(session.kind, error.reason))),
        Effect.interruptible,
      ),
      (image) => {
        if (entry !== this.#selection || entry.session !== session || !window.isVisible())
          return Effect.fail(new Error(sourceText("error.backend.windowUnavailable")));
        this.#permissionShown = false;
        const current = panelBounds(entry);
        if (
          !isScreenAskImage(image) ||
          (imageSize && (image.width !== imageSize.width || image.height !== imageSize.height)) ||
          !sameRectangle(current, panel)
        )
          return Effect.fail(new Error(sourceText("error.agent.screenCaptureFailed")));
        const region =
          session.kind === "quick"
            ? { area: { x: 0, y: 0, width: image.width, height: image.height }, covers: [] }
            : session;
        return Effect.sync(() => screenSessionImage(image, region, display.bounds, panel));
      },
      (image) =>
        Effect.sync(() => {
          image.bgra.fill(0);
        }),
    ).pipe(
      Effect.ensuring(
        Effect.sync(() => {
          entry.capturing = false;
          const compact = entry.pendingCompact;
          entry.pendingCompact = undefined;
          if (compact !== undefined && entry === this.#selection && !window.isDestroyed() && window.isVisible())
            this.setCompact(compact);
        }),
      ),
    );
  }).bind(this);

  #captureText(kind: "area" | "quick", reason: string): string {
    if (kind !== "quick" || failureReason(reason) !== "permission") return reason;
    if (!this.#permissionShown) {
      this.#permissionShown = true;
      this.#options.reportFailure("permission");
    }
    return sourceText("error.agent.screenPermissionForUser");
  }

  setCompact(compact: ScreenAskPanelSize): void {
    const entry = this.#selection;
    if (!entry?.session || !entry.window.isVisible()) throw new Error(sourceText("error.backend.windowUnavailable"));
    if (entry.session.kind !== "quick" && typeof compact !== "boolean")
      throw new Error(sourceText("error.backend.windowUnavailable"));
    if (entry.capturing) {
      entry.pendingCompact = compact;
      return;
    }
    if (entry.session.kind === "quick") {
      entry.panelSize = compact;
      entry.window.setBounds(glideBounds(entry.display, compact), false);
      return;
    }
    const bounds = entry.window.getBounds();
    const center = { x: bounds.x + Math.round(bounds.width / 2), y: bounds.y + Math.round(bounds.height / 2) };
    const { workArea } = this.#options.screen.getDisplayNearestPoint(center);
    const size = compact ? COMPACT_PANEL : SESSION_PANEL;
    const width = Math.min(size.width, workArea.width);
    const height = Math.min(size.height, workArea.height);
    const x = Math.max(workArea.x, Math.min(center.x - Math.round(width / 2), workArea.x + workArea.width - width));
    const y = Math.max(workArea.y, Math.min(bounds.y, workArea.y + workArea.height - height));
    entry.window.setBounds({ x, y, width, height }, false);
  }

  stopControl(): Effect.Effect<void, Error> {
    const entry = this.#selection;
    if (!entry?.session || !entry.window.isVisible())
      return Effect.fail(new Error(sourceText("error.backend.windowUnavailable")));
    if (entry.session.kind === "quick") return entry.assistant?.stop() ?? Effect.void;
    return this.#options.stopControl(entry.session);
  }

  #clearDraft(): void {
    clearTimeout(this.#expiry);
    this.#expiry = undefined;
    this.#draft = null;
  }

  #dismiss(): void {
    const draft = this.#draft;
    this.close();
    if (draft) {
      this.#draft = draft;
      this.#expiry = setTimeout(() => this.#clearDraft(), DRAFT_LIFETIME_MS);
    }
  }

  displayChanged(displayId: number, changed: readonly string[]): void {
    const entry = this.#selection;
    if (entry?.session?.kind === "quick") {
      if (entry.display.id !== displayId) return;
      if (changed.every((metric) => metric === "workArea")) {
        this.#followWorkArea(entry);
        return;
      }
    }
    this.interrupt();
  }

  #followWorkArea(entry: SelectionWindow): void {
    const { bounds } = entry.display;
    const display = this.#options.screen.getDisplayNearestPoint({
      x: bounds.x + Math.round(bounds.width / 2),
      y: bounds.y + Math.round(bounds.height / 2),
    });
    if (!sameDisplay(display, entry.display)) return;
    entry.display = display;
    const size = entry.pendingCompact ?? entry.panelSize;
    if (size === undefined || entry.window.isDestroyed()) return;
    if (entry.capturing) entry.pendingCompact = size;
    else entry.window.setBounds(glideBounds(display, size), false);
  }

  interrupt(): void {
    this.#discardClosing();
    const entry = this.#selection;
    if (!entry) {
      this.#clearDraft();
      return;
    }
    if (entry.sending) {
      this.#clearDraft();
      entry.closeAfterSend = true;
      entry.window.hide();
    } else this.close();
  }

  setSending(sending: boolean): void {
    const entry = this.#selection;
    if (!entry || entry.target || entry.session || entry.confirming || entry.snapshot || entry.sending === sending)
      return;
    entry.sending = sending;
    if (!sending && !entry.window.isVisible()) {
      this.#dismiss();
      this.#options.reportFailure("send");
    }
  }

  rememberDraft({ serverId, agentId, text }: ScreenAskDraft): void {
    const entry = this.#selection;
    if (!entry || entry.target || entry.session || entry.closeAfterSend || this.#workspace?.serverId !== serverId)
      return;
    if (!this.#workspace.agents.some((agent) => agent.id === agentId)) return;
    this.#clearDraft();
    if (text) this.#draft = { serverId, agentId, text };
  }

  showChat({ serverId, agentId, messageId, selection }: ScreenAskChat): void {
    const entry = this.#selection;
    const workspace = this.#workspace;
    if (
      !entry ||
      entry.target ||
      entry.confirming ||
      entry.session?.kind === "quick" ||
      (entry.session && (entry.session.agentId !== agentId || entry.session.serverId !== serverId)) ||
      (!entry.window.isVisible() && !entry.sending) ||
      workspace?.serverId !== serverId ||
      !workspace.agents.some((agent) => agent.id === agentId)
    ) {
      throw new Error(sourceText("error.backend.windowUnavailable"));
    }
    const { bounds } = entry.display;
    if (
      selection === null ||
      (selection && (selection.x + selection.width > bounds.width || selection.y + selection.height > bounds.height))
    ) {
      throw new Error("The selection is outside the display.");
    }
    if (entry.closeAfterSend) {
      this.close();
      return;
    }
    this.#clearDraft();
    entry.sending = false;
    const target = { serverId, agentId, messageId };
    if (
      !entry.session &&
      workspace.agents.some((agent) => agent.id === agentId && agent.mainChat) &&
      this.#options.showInDock(target, entry.display.id)
    ) {
      this.close();
      return;
    }
    entry.target = target;
    if (!entry.session && selection) {
      const panel = screenAskPanel(relativeWorkArea(entry.display), selection, { width: 424, height: 384 });
      entry.window.setBounds({ ...panel, x: panel.x + bounds.x, y: panel.y + bounds.y }, false);
      entry.window.setMovable(true);
    }
    if (!sendToRenderer(this.#options.getMainWindow(), IPC_ENDPOINTS.screenAsk.watch, target)) {
      throw new Error(sourceText("error.backend.windowTemporarilyUnavailable"));
    }
    if (!entry.window.isVisible()) entry.window.showInactive();
  }

  openMainChat(): void {
    const main = this.#options.getMainWindow();
    const target = this.#selection?.target;
    if (!target || !main || !sendToRenderer(main, IPC_ENDPOINTS.screenAsk.focusChat, target)) {
      throw new Error(sourceText("error.backend.windowTemporarilyUnavailable"));
    }
    this.#options.presentMainWindow(main);
  }

  publishReplies(replies: ScreenAskReplies): void {
    const entry = this.#selection;
    const target = entry?.target;
    if (
      !entry ||
      !target ||
      target.serverId !== replies.serverId ||
      target.agentId !== replies.agentId ||
      target.messageId !== replies.messageId
    )
      return;
    sendToRenderer(entry.window, IPC_ENDPOINTS.screenAsk.replies, replies);
  }

  #forget(): void {
    const entry = this.#selection;
    this.#clearDraft();
    this.#endTalkHold();
    this.#selection = null;
    clearTimeout(entry?.deadline);
    entry?.abort.abort();
    if (entry?.shortcutPreview === "recording") this.#options.onShortcutRecording(false);
    entry?.assistant?.close();
    if (entry?.shortcutPreview && this.available) {
      const restored = this.#shortcut.configure(this.#workspace?.shortcut ?? null);
      if (restored === "taken") this.#shortcut.configure(null);
      this.#modeShortcut.configure(this.modeAvailable ? (this.#workspace?.modeShortcut ?? null) : null);
    }
    if (entry) cancelSnapshot(entry);
    if (entry?.target) sendToRenderer(this.#options.getMainWindow(), IPC_ENDPOINTS.screenAsk.watch, null);
    this.#scheduleStandby();
  }

  close(): void {
    this.#discardClosing();
    const window = this.#selection?.window;
    this.#forget();
    if (window && !window.isDestroyed()) window.destroy();
  }

  destroy(): void {
    this.#destroyed = true;
    this.#cancelStandby();
    this.#discardWaiting();
    this.#workspace = null;
    this.#shortcut.destroy();
    this.#modeShortcut.destroy();
    this.#shortcutListeners.clear();
    this.close();
  }
}

function untilShown(window: BrowserWindow): Effect.Effect<void> {
  return Effect.callback<void>((resume) => {
    const done = () => resume(Effect.void);
    window.once("show", done);
    window.once("closed", done);
    return Effect.sync(() => {
      window.off("show", done);
      if (!window.isDestroyed()) window.off("closed", done);
    });
  });
}
