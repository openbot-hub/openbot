import { type EventEmitter, once } from "node:events";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import type { Rectangle } from "electron";
import type { AppMenus } from "../src/main/mac-app-menu";
import { type AssistantDesktopOptions, ScreenAssistantDesktop } from "../src/main/screen-assistant-desktop";

export interface FixtureInput {
  tool: string;
  args: DynamicRecord;
  at: number;
}

export async function untilEvent(events: EventEmitter, event: string, ready: () => boolean, waitMs: number) {
  const signal = AbortSignal.timeout(waitMs);
  while (!ready()) await once(events, event, { signal });
}

export function desktopWithoutInput(unexpected: () => never) {
  return {
    pageOnOtherDisplay: false,
    stopped: () => false,
    stop: () => Effect.void,
    finish: () => undefined,
    buttons: unexpected,
    checkButton: unexpected,
    navigationWithoutField: unexpected,
    appAction: unexpected,
    menuCommand: () => Effect.succeed(null),
    containsPoints: unexpected,
    promptCovers: unexpected,
    focusAt: unexpected,
    returnToWindow: unexpected,
    inputWindow: unexpected,
    besidePopover: unexpected,
    prepareClick: unexpected,
    perform: unexpected,
  };
}

export const noMenus: AppMenus = { find: () => Effect.succeed(null), press: () => Effect.succeed(false) };

export function fixtureDesktop({
  inputs,
  windowWidth,
  windowElements,
  ...options
}: Pick<
  AssistantDesktopOptions,
  "display" | "menus" | "nativeButtons" | "permitted" | "windows" | "openPage" | "linkBrowser"
> &
  Pick<AssistantDesktopOptions["driver"], "windowWidth" | "windowElements"> & { inputs: FixtureInput[] }) {
  return new ScreenAssistantDesktop({
    menus: noMenus,
    ...options,
    driver: {
      available: () => true,
      stopped: () => false,
      stop: () => Effect.succeed(true),
      finishActions: () => {},
      releaseSession: () => {},
      windowWidth,
      windowElements,
      launchApp: () => Effect.die("Unexpected app launch"),
      call: (_, tool, args) =>
        Effect.sync(() => {
          inputs.push({ tool, args, at: performance.now() });
          return { text: "OK", image: null };
        }),
    },
    coveringWindows: () => new Set(),
    toDesktop: (rect) => rect,
    target: { agentId: "test", serverId: "joined" },
    agentName: "Test",
    serverName: "Fixture",
  });
}

export const treeSnapshot = (revision: number) => `s${revision.toString(16).padStart(8, "0")}`;

export function buttonTree(window: {
  pid: number;
  windowId: number;
  title: string;
  bounds: Rectangle;
  revision: number;
  buttons: { title: string; enabled: boolean; frame: { x: number; y: number; w: number; h: number } }[];
}) {
  const snapshot = treeSnapshot(window.revision);
  const elements = window.buttons.map((button, index) => ({
    ...button,
    role: "AXButton",
    actions: ["AXPress"],
    element_index: index + 1,
    element_token: `${snapshot}:${index + 1}`,
  }));
  return {
    structuredContent: {
      pid: window.pid,
      window_id: window.windowId,
      window_title: window.title,
      window_bounds: window.bounds,
      snapshot_id: snapshot,
      ui_tree_revision: window.revision,
      truncated: false,
      elements,
      returned_element_count: elements.length,
      total_element_count: elements.length,
    },
  };
}
