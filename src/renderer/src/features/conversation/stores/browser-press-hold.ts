import type { BrowserDesktopApi, BrowserTab } from "@openbot/contracts/ipc";
import { createEffect, onCleanup } from "solid-js";

type ControlRuntime = Pick<BrowserDesktopApi, "takeControl" | "releaseControl">;

interface BrowserPressHoldDeps {
  offered: () => boolean;
  tab: () => BrowserTab | undefined;
  toolTurn: (tab: BrowserTab) => string | undefined;
  activeTurnId: () => string | null | undefined;
  asksForPage: (tab: BrowserTab) => boolean;
  runtime: () => ControlRuntime;
}

export function createBrowserPressHold(deps: BrowserPressHoldDeps) {
  const toolTurns = new Map<string, string>();
  const held = new Map<string, ControlRuntime>();
  let cursorTabId: string | null = null;

  const canHold = (tab: BrowserTab) =>
    deps.offered() && !tab.userControl && !tab.elementNotes?.picking && !held.has(tab.id) && !deps.asksForPage(tab);

  const release = (tabId: string, runtime: ControlRuntime) => {
    held.delete(tabId);
    void runtime.releaseControl(tabId).catch(() => undefined);
  };

  const releaseExcept = (shownTabId: string | null) => {
    for (const [tabId, runtime] of [...held]) if (tabId !== shownTabId) release(tabId, runtime);
  };

  async function hold(tabId: string) {
    const runtime = deps.runtime();
    held.set(tabId, runtime);
    try {
      await runtime.takeControl(tabId);
    } catch {
      held.delete(tabId);
      return;
    }
    if (!held.has(tabId)) release(tabId, runtime);
  }

  createEffect(
    () => {
      const tab = deps.offered() ? deps.tab() : undefined;
      return {
        tabId: tab?.id ?? null,
        turnId: tab ? deps.toolTurn(tab) : undefined,
        controlled: tab?.userControl === true,
        asked: tab !== undefined && deps.asksForPage(tab),
        available: tab !== undefined && canHold(tab),
      };
    },
    ({ tabId, turnId, controlled, asked, available }, previous) => {
      if (tabId !== null && previous?.tabId === tabId && previous.controlled && !controlled) held.delete(tabId);
      releaseExcept(asked ? null : tabId);
      if (asked) cursorTabId = null;
      if (tabId === null || turnId === undefined) return;
      toolTurns.set(tabId, turnId);
      if (cursorTabId !== tabId) return;
      cursorTabId = null;
      if (available) void hold(tabId);
    },
  );
  onCleanup(() => releaseExcept(null));

  return {
    press() {
      const tab = deps.tab();
      if (!tab || !canHold(tab)) return;
      const usedIn = toolTurns.get(tab.id);
      if (deps.toolTurn(tab) !== undefined || (usedIn !== undefined && usedIn === deps.activeTurnId()))
        void hold(tab.id);
      else cursorTabId = tab.id;
    },
    leave() {
      cursorTabId = null;
    },
    keep(tabId: string) {
      held.delete(tabId);
    },
  };
}
