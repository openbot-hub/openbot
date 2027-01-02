import type { EventEmitter } from "node:events";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { BrowserWindow } from "electron";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { createdContents, resetCreated } = vi.hoisted(() => {
  const list: Array<EventEmitter> = [];
  return {
    createdContents: list,
    resetCreated: () => {
      list.length = 0;
    },
  };
});

vi.mock("electron", async () => {
  const { EventEmitter: NodeEventEmitter } = await import("node:events");
  const makeWebContents = () => {
    const emitter = new NodeEventEmitter();
    const contents = Object.assign(emitter, {
      setWindowOpenHandler: vi.fn(),
      setZoomMode: vi.fn(),
      setZoomFactor: vi.fn(),
      postMessage: vi.fn(),
      loadURL: vi.fn(async () => undefined),
      executeJavaScript: vi.fn(async () => undefined),
      close: vi.fn(),
      isDestroyed: () => false,
      send: vi.fn(),
    });
    createdContents.push(contents);
    return contents;
  };
  class FakeBrowserWindow extends NodeEventEmitter {
    webContents = makeWebContents();
    contentView = { addChildView: vi.fn(), removeChildView: vi.fn() };
    setAlwaysOnTop = vi.fn();
    setVisibleOnAllWorkspaces = vi.fn();
    setIgnoreMouseEvents = vi.fn();
    setBackgroundColor = vi.fn();
    setTitle = vi.fn();
    setFocusable = vi.fn();
    setContentProtection = vi.fn();
    getBounds = () => ({ x: 0, y: 0, width: 800, height: 600 });
    getNormalBounds = () => ({ x: 0, y: 0, width: 800, height: 600 });
    getContentBounds = () => ({ x: 0, y: 0, width: 800, height: 600 });
    isDestroyed = () => false;
    isVisible = () => true;
    show = vi.fn();
    showInactive = vi.fn();
    moveTop = vi.fn();
    focus = vi.fn();
    hide = vi.fn();
    close = vi.fn();
    destroy = vi.fn();
    loadURL = vi.fn(async () => undefined);
    getNativeWindowHandle = () => Buffer.alloc(8);
  }
  class FakeWebContentsView {
    webContents = makeWebContents();
    setBackgroundColor = vi.fn();
    setBounds = vi.fn();
    setVisible = vi.fn();
  }
  class FakePort extends NodeEventEmitter {
    start = vi.fn(() => {
      queueMicrotask(() => this.emit("message", { data: { type: "bridge-ready" } }));
    });
    close = vi.fn();
    postMessage = vi.fn();
  }
  class FakeMessageChannelMain {
    port1 = new FakePort();
    port2 = new FakePort();
  }
  return {
    app: {
      name: "OpenBot",
      isPackaged: true,
      commandLine: { getSwitchValue: () => "" },
      dock: { show: vi.fn(), hide: vi.fn() },
      getPath: () => "/tmp",
      on: vi.fn(),
      off: vi.fn(),
    },
    BrowserWindow: FakeBrowserWindow,
    WebContentsView: FakeWebContentsView,
    View: class {},
    MessageChannelMain: FakeMessageChannelMain,
    nativeTheme: Object.assign(new NodeEventEmitter(), { shouldUseDarkColors: true }),
    screen: {
      getAllDisplays: () => [{ workArea: { x: 0, y: 0, width: 1440, height: 900 } }],
      getPrimaryDisplay: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } }),
      getDisplayMatching: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } }),
      getDisplayNearestPoint: () => ({ workArea: { x: 0, y: 0, width: 1440, height: 900 } }),
      getCursorScreenPoint: () => ({ x: 0, y: 0 }),
    },
    ipcMain: { handle: vi.fn(), on: vi.fn(), off: vi.fn() },
    shell: { openExternal: vi.fn() },
    webContents: { getAllWebContents: () => [] },
  };
});

import { BrowserPictureInPicture } from "./browser-picture-in-picture";
import { DetachedBrowserWindow } from "./detached-browser-window";
import { createAgentDockWindow, createDynamicIslandWindow, createSelectionSpeechWindow } from "./main-window";
import { TeamWebRtcBridge } from "./team-webrtc-bridge";

function dispatchRedirect(
  contents: EventEmitter,
  targetUrl: string,
  isMainFrame: boolean,
): { defaultPrevented: boolean } {
  const event = {
    isMainFrame,
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  contents.emit("will-redirect", event, targetUrl);
  return event;
}

function dispatchNavigate(contents: EventEmitter, targetUrl: string): { defaultPrevented: boolean } {
  const event = {
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
  contents.emit("will-navigate", event, targetUrl);
  return event;
}

describe("window redirect policy", () => {
  beforeEach(() => {
    resetCreated();
  });

  it("blocks untrusted main-frame redirects while allowing subframe iframe redirects", async () => {
    const mainWindow = new BrowserWindow();

    createDynamicIslandWindow({ x: 0, y: 0, width: 320, height: 80 }, sourceText);
    const islandContents = createdContents.at(-1);
    createAgentDockWindow({ x: 0, y: 0, width: 320, height: 80 }, sourceText);
    const dockContents = createdContents.at(-1);
    createSelectionSpeechWindow({ x: 0, y: 0, width: 320, height: 80 }, sourceText);
    const speechContents = createdContents.at(-1);

    const detached = new DetachedBrowserWindow({
      mainWindow,
      browser: { setPictureInPictureWindow: vi.fn() },
      preloadPath: "/tmp/preload.cjs",
      iconPath: "/tmp/icon.png",
      title: () => "Browser",
      developmentUrl: "http://127.0.0.1:5173",
      onEvent: vi.fn(),
      onModel: vi.fn(),
    });
    await Effect.runPromise(detached.open());
    const detachedContents = createdContents.at(-1);

    const pip = new BrowserPictureInPicture({
      mainWindow,
      browser: {
        setPictureInPictureWindow: vi.fn(),
        setPictureInPictureOverlayView: vi.fn(),
      },
      preloadPath: "/tmp/preload.cjs",
      iconPath: "/tmp/icon.png",
      developmentUrl: "http://127.0.0.1:5173",
      onEvent: vi.fn(),
    });
    await Effect.runPromise(pip.open());
    const pipWindowContents = createdContents.at(-2);
    const pipControlsContents = createdContents.at(-1);

    const bridge = new TeamWebRtcBridge({ developmentUrl: "http://127.0.0.1:5173" });
    await Effect.runPromise(bridge.start());
    const bridgeContents = createdContents.at(-1);

    expect(islandContents).toBeDefined();
    expect(dockContents).toBeDefined();
    expect(speechContents).toBeDefined();
    expect(detachedContents).toBeDefined();
    expect(pipWindowContents).toBeDefined();
    expect(pipControlsContents).toBeDefined();
    expect(bridgeContents).toBeDefined();
    if (
      !islandContents ||
      !dockContents ||
      !speechContents ||
      !detachedContents ||
      !pipWindowContents ||
      !pipControlsContents ||
      !bridgeContents
    ) {
      throw new Error("Expected created webContents.");
    }

    expect(dispatchRedirect(islandContents, "https://evil.example/", true).defaultPrevented).toBe(true);
    expect(dispatchRedirect(islandContents, "https://shared.example/app/", false).defaultPrevented).toBe(false);

    expect(dispatchRedirect(dockContents, "openbot-app://app/index.html", true).defaultPrevented).toBe(false);
    expect(dispatchRedirect(dockContents, "https://evil.example/", true).defaultPrevented).toBe(true);
    expect(dispatchRedirect(dockContents, "https://shared.example/app/", false).defaultPrevented).toBe(false);

    expect(dispatchRedirect(speechContents, "openbot-app://app/index.html", true).defaultPrevented).toBe(true);
    expect(dispatchRedirect(speechContents, "https://shared.example/app/", false).defaultPrevented).toBe(false);

    for (const contents of [detachedContents, pipWindowContents, pipControlsContents, bridgeContents]) {
      expect(dispatchRedirect(contents, "http://127.0.0.1:5173/browser-window.html", true).defaultPrevented).toBe(
        false,
      );
      expect(dispatchRedirect(contents, "https://evil.example/", true).defaultPrevented).toBe(true);
      expect(dispatchRedirect(contents, "https://shared.example/app/", false).defaultPrevented).toBe(false);
    }

    expect(dispatchNavigate(bridgeContents, "http://127.0.0.1:5173/team-webrtc.html").defaultPrevented).toBe(false);
    expect(dispatchNavigate(bridgeContents, "https://evil.example/").defaultPrevented).toBe(true);
    pip.close();
    detached.close();
    await Effect.runPromise(bridge.stop());
  });
});
