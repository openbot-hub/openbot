import { randomUUID } from "node:crypto";
import {
  GLIDE_USAGE_ID,
  type GlideWorkspace,
  IPC_ENDPOINTS,
  LOCAL_SERVER_ID,
  SCREEN_INK_LIMIT,
  type ScreenAskImage,
  type ScreenAssistantView,
  type ScreenInkMark,
} from "@openbot/contracts/ipc";
import {
  decodeScreenAssistantAnswer,
  GLIDE_CAPABILITY,
  SCREEN_ASSISTANT_CANCEL_ROUTE,
  SCREEN_ASSISTANT_IMAGE_LIMIT,
  SCREEN_ASSISTANT_INK_ROUTE,
  SCREEN_ASSISTANT_PREPARE_ROUTE,
  SCREEN_ASSISTANT_ROUTE,
  type ScreenAssistantPreparation,
  type ScreenAssistantPreviewEvent,
} from "@openbot/contracts/team-protocol/screen-assistant-v1";
import type { AppTranslate } from "@openbot/i18n";
import { sourceText } from "@openbot/i18n/source";
import { createOpenBotLogger, redactSecrets, toLogValue } from "@openbot/logging";
import { Effect } from "effect";
import { type BrowserWindow, nativeImage, type Point, type Rectangle } from "electron";
import { screenInkSnapshot } from "../backend/agent/screen-assistant-ink";
import type { AgentService } from "../backend/agent-service";
import type { RemoteComputerUse } from "./client-computer-use";
import { acceptEmpty } from "./remote-host-decoding";
import type { RemoteServerManager } from "./remote-server-manager";
import { sendToRenderer } from "./renderer-ipc";
import { ScreenAssistant } from "./screen-assistant";
import { ScreenAssistantDesktop } from "./screen-assistant-desktop";
import { publicFailure } from "./screen-assistant-failure";
import type { ScreenFrameHistory } from "./screen-assistant-frames";
import { observeInk, safeReplyPreview } from "./screen-assistant-ink-stream";

export interface AssistantPanel {
  workspace: GlideWorkspace;
  display: Rectangle;
  workArea: Rectangle;
  panel: BrowserWindow;
  panelBounds: () => Rectangle;
  cursor: () => Point;
  capture: () => Effect.Effect<ScreenAskImage, Error>;
  sharing: () => boolean;
}

interface AssistantBridgeOptions extends AssistantPanel {
  observe: () => boolean;
  service: Pick<AgentService, "prepareScreenAssistant" | "screenAssistantStep">;
  remote: Pick<RemoteServerManager, "supportsCapability" | "request" | "on" | "off">;
  driver: RemoteComputerUse;
  windows: () => Effect.Effect<unknown, unknown>;
  toDesktop: (rect: Rectangle) => Rectangle;
  coveringWindows: () => Set<number>;
  translate: AppTranslate;
  createInk: (bounds: Rectangle) => BrowserWindow;
  loadInk: (window: BrowserWindow) => Promise<void>;
  linkBrowser: () => string;
  openPage: (url: string) => Effect.Effect<void, unknown>;
}

const logger = createOpenBotLogger("screen-assistant");
const REPLY_CLOSE_MS = 400;
const CURSOR_REST_MS = 2_000;

function encodeDisplay(image: ScreenAskImage, history: ScreenFrameHistory) {
  const { bgra, width, height } = history.appendTo(image);
  try {
    const source = nativeImage.createFromBitmap(Buffer.from(bgra.buffer, bgra.byteOffset, bgra.byteLength), {
      width,
      height,
    });
    for (const [limit, quality] of [
      [1440, 75],
      [1280, 56],
      [960, 42],
    ] as const) {
      const resize = width > height ? { width: limit } : { height: limit };
      const scaled = Math.max(width, height) > limit ? source.resize({ ...resize, quality: "good" }) : source;
      const bytes = scaled.toJPEG(quality);
      if (bytes.length > 0 && bytes.length * 4 <= SCREEN_ASSISTANT_IMAGE_LIMIT * 3) {
        const size = scaled.getSize();
        return {
          jpeg: bytes.toString("base64"),
          size: { width: size.width, height: Math.round((size.height * image.height) / height) },
        };
      }
    }
    throw new Error(sourceText("error.agent.screenCaptureFailed"));
  } finally {
    if (image.bgra !== bgra) bgra.fill(0);
  }
}

export interface AssistantSession extends Pick<ScreenAssistant, "command" | "close" | "stop" | "prepareOverlay"> {
  readonly inkRendererId: number | undefined;
  readonly cursor?: { agentId: string; onInk: boolean };
  takeInk(): ScreenAssistantView;
}

export function createScreenAssistant(options: AssistantBridgeOptions): AssistantSession {
  const { workspace, display, panel, driver, windows, toDesktop, sharing, remote } = options;
  const { serverId, serverName, glide } = workspace;
  const name = options.translate("agent.screenAsk.live.title");
  const modelChoice: ScreenAssistantPreparation = {
    ...(glide.model && { model: glide.model }),
    fastMode: glide.fastMode,
  };
  const coveringWindows = () => {
    const ids = options.coveringWindows();
    if (!panel.isDestroyed()) ids.delete(Number(panel.getMediaSourceId().split(":")[1]));
    return ids;
  };
  const desktop = new ScreenAssistantDesktop({
    driver,
    windows,
    toDesktop,
    display,
    coveringWindows,
    target: { serverId, agentId: GLIDE_USAGE_ID },
    serverName,
    agentName: name,
    permitted: sharing,
    openPage: options.openPage,
    linkBrowser: options.linkBrowser,
  });
  let ink: BrowserWindow | null = null;
  let latest: ScreenAssistantView | null = null;
  let preview: ScreenInkMark | null = null;
  let previousMarks: ScreenAssistantView["marks"] | undefined;
  let loaded = false;
  let hiding: ReturnType<typeof setTimeout> | undefined;
  const keepInk = () => {
    clearTimeout(hiding);
    hiding = undefined;
  };
  const closeInk = () => {
    keepInk();
    if (ink && !ink.isDestroyed()) ink.destroy();
    ink = null;
    latest = null;
    preview = null;
    previousMarks = undefined;
  };
  const inkView = (source: ScreenAssistantView) => {
    const view = preview
      ? {
          ...source,
          marks: [...source.marks.filter((mark) => mark.kind !== "pointer"), preview].slice(-SCREEN_INK_LIMIT),
        }
      : source;
    if (!view.reply || panel.isDestroyed()) return view;
    const { x, y, width, height } = options.panelBounds();
    return {
      ...view,
      replyLayout: {
        panel: { x: Math.max(0, x - display.x), y: Math.max(0, y - display.y), width, height },
        workArea: options.workArea,
      },
    };
  };
  const hideInk = () => {
    hiding = undefined;
    if (ink && !ink.isDestroyed()) ink.hide();
  };
  const finishInk = () => {
    const window = ink;
    const view = latest;
    if (!window || window.isDestroyed() || !loaded || !view?.reply || !window.isVisible()) return closeInk();
    ink = null;
    closeInk();
    sendToRenderer(window, IPC_ENDPOINTS.screenAsk.assistantView, { ...view, reply: null, marks: [] });
    setTimeout(() => {
      if (!window.isDestroyed()) window.destroy();
    }, REPLY_CLOSE_MS);
  };
  const paint = () => {
    if (!loaded || !ink || ink.isDestroyed() || !latest) return;
    if (!preview && !latest.reply && !latest.marks.length) {
      sendToRenderer(ink, IPC_ENDPOINTS.screenAsk.assistantView, latest);
      if (ink.isVisible()) hiding ??= setTimeout(hideInk, latest.busy ? CURSOR_REST_MS : REPLY_CLOSE_MS);
      return;
    }
    keepInk();
    if (!ink.isVisible()) ink.showInactive();
    sendToRenderer(ink, IPC_ENDPOINTS.screenAsk.assistantView, inkView(latest));
  };
  const reposition = () => {
    if (latest?.reply) paint();
  };
  panel.on("resize", reposition);
  panel.on("move", reposition);
  const assistant = new ScreenAssistant({
    desktop,
    linkBrowser: options.linkBrowser,
    surface: { display, cursor: options.cursor, panel: options.panelBounds },
    translate: options.translate,
    sharing,
    observe: options.observe,
    replyStyle: { size: glide.replySize, color: glide.replyColor },
    dispose: () => {
      panel.off("resize", reposition);
      panel.off("move", reposition);
      finishInk();
    },
    capture: options.capture,
    encode: encodeDisplay,
    preview: (spot) => {
      preview = spot
        ? {
            id: "target",
            kind: "pointer",
            ...spot,
            text: name,
          }
        : null;
      paint();
    },
    prepare: () => {
      if (serverId === LOCAL_SERVER_ID) return options.service.prepareScreenAssistant(modelChoice);
      if (!remote.supportsCapability(serverId, GLIDE_CAPABILITY)) return Effect.void;
      return remote
        .request(serverId, SCREEN_ASSISTANT_PREPARE_ROUTE, acceptEmpty, {
          method: "POST",
          body: modelChoice,
          timeoutMs: 5_000,
        })
        .pipe(Effect.ignore);
    },
    step: (prompt, image, drawing) => {
      const input = { prompt, ...(image ? { image } : {}), ...modelChoice };
      if (serverId === LOCAL_SERVER_ID)
        return options.service
          .screenAssistantStep(input, drawing ? observeInk(drawing) : undefined)
          .pipe(Effect.mapError(publicFailure));
      if (!remote.supportsCapability(serverId, GLIDE_CAPABILITY))
        return Effect.fail(new Error(sourceText("error.team.hostUpdateRequired")));
      const requestId = randomUUID();
      const stopOnHost = () =>
        remote
          .request(serverId, SCREEN_ASSISTANT_CANCEL_ROUTE, acceptEmpty, {
            method: "POST",
            body: { requestId },
            timeoutMs: 5_000,
          })
          .pipe(Effect.ignore, Effect.forkDetach({ startImmediately: true }));
      if (drawing && (drawing.show || drawing.edits || drawing.reply)) {
        const { size, display, show, edits } = drawing;
        const receive = observeInk({ size: { width: 1000, height: 1000 }, show });
        const receiveEdits = observeInk({ size, display, edits });
        let sequence = 0;
        const onInk = (source: string, event: ScreenAssistantPreviewEvent) => {
          if (source !== serverId || event.requestId !== requestId || event.sequence <= sequence) return;
          if (event.type === "screen-assistant-reply") {
            sequence = event.sequence;
            drawing.reply?.(safeReplyPreview(event.preview, redactSecrets));
          } else {
            sequence = event.sequence;
            const prefix = screenInkSnapshot(event.text, redactSecrets);
            receive(prefix, redactSecrets);
            receiveEdits(prefix, redactSecrets);
          }
        };
        return Effect.acquireUseRelease(
          Effect.sync(() => remote.on("screenInk", onInk)),
          () =>
            remote.request(serverId, SCREEN_ASSISTANT_INK_ROUTE, decodeScreenAssistantAnswer, {
              method: "POST",
              body: { step: input, requestId, ...size },
              timeoutMs: 130_000,
            }),
          () => Effect.sync(() => remote.off("screenInk", onInk)),
        ).pipe(Effect.onError(stopOnHost), Effect.mapError(publicFailure));
      }
      return remote
        .request(serverId, SCREEN_ASSISTANT_ROUTE, decodeScreenAssistantAnswer, {
          method: "POST",
          body: { requestId, step: input },
          timeoutMs: 130_000,
        })
        .pipe(Effect.onError(stopOnHost), Effect.mapError(publicFailure));
    },
    publish: (view, prepare = false) => {
      if (panel.isDestroyed() || !panel.isVisible() || (prepare && ink)) return;
      if (!prepare) sendToRenderer(panel, IPC_ENDPOINTS.screenAsk.assistantView, view);
      if (ink && view.marks === previousMarks && latest?.reply === view.reply) return;
      previousMarks = view.marks;
      const marks = view.marks.map((mark) => (mark.kind === "pointer" ? { ...mark, text: name } : mark));
      latest = { ...view, marks, confirmation: null, error: null, queued: 0 };
      if (!ink && (prepare || view.busy || view.reply || view.marks.length)) {
        const window = options.createInk(display);
        if ((process.platform === "darwin" || process.platform === "win32") && sharing())
          window.setContentProtection(true);
        loaded = false;
        ink = window;
        window.once("closed", () => {
          if (ink === window) ink = null;
        });
        window.webContents.once("render-process-gone", () => {
          if (ink === window) closeInk();
        });
        void options
          .loadInk(window)
          .then(() => {
            if (ink !== window) return;
            loaded = true;
            paint();
          })
          .catch((error) => {
            logger.warn("Could not show the Glide drawing window.", { error: toLogValue(error) });
            if (ink === window) closeInk();
          });
      } else paint();
    },
  });
  return {
    command: (command) => assistant.command(command),
    prepareOverlay: () => assistant.prepareOverlay(),
    stop: () => assistant.stop(),
    close: () => assistant.close(),
    get cursor() {
      const visible = loaded && ink && !ink.isDestroyed() && ink.isVisible();
      const onInk =
        assistant.usesCanvasCursor ||
        Boolean(visible && (preview || latest?.marks.some((mark) => mark.kind === "pointer")));
      return { agentId: desktop.cursorAgentId, onInk };
    },
    get inkRendererId() {
      return ink && !ink.isDestroyed() ? ink.webContents.id : undefined;
    },
    takeInk: () => {
      if (!latest) throw new Error(sourceText("error.backend.windowUnavailable"));
      return inkView(latest);
    },
  };
}
