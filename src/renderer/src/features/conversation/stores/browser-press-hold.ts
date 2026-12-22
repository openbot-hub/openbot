import type { BrowserTab } from "@openbot/contracts/ipc";
import { createEffect } from "solid-js";

interface BrowserPressHoldDeps {
  offered: () => boolean;
  tab: () => BrowserTab | undefined;
  toolTurn: (tab: BrowserTab) => string | undefined;
  activeTurnId: () => string | null | undefined;
  asksForPage: (tab: BrowserTab) => boolean;
  take: (tabId: string) => Promise<void>;
  release: (tabId: string) => void;
}

export function createBrowserPressHold(deps: BrowserPressHoldDeps) {
  const toolTurns = new Map<string, string>();
  const held = new Set<string>();
  let cursorTabId: string | null = null;
  let shownTabId: string | null = null;

  const canHold = (tab: BrowserTab) =>
    deps.offered() && !tab.userControl && !tab.elementNotes?.picking && !held.has(tab.id) && !deps.asksForPage(tab);

  async function hold(tabId: string) {
    held.add(tabId);
    try {
      await deps.take(tabId);
    } catch {
      held.delete(tabId);
      return;
    }
    if (shownTabId === tabId) return;
    held.delete(tabId);
    deps.release(tabId);
  }

  createEffect(
    () => {
      const tab = deps.offered() ? deps.tab() : undefined;
      return {
        tabId: tab?.id ?? null,
        turnId: tab ? deps.toolTurn(tab) : undefined,
        controlled: tab?.userControl === true,
        available: tab !== undefined && canHold(tab),
      };
    },
    ({ tabId, turnId, controlled, available }, previous) => {
      shownTabId = tabId;
      if (tabId !== null && previous?.tabId === tabId && previous.controlled && !controlled) held.delete(tabId);
      for (const id of [...held]) {
        if (id === tabId) continue;
        held.delete(id);
        if (tabId !== null) deps.release(id);
      }
      if (tabId === null || turnId === undefined) return;
      toolTurns.set(tabId, turnId);
      if (cursorTabId !== tabId) return;
      cursorTabId = null;
      if (available) void hold(tabId);
    },
  );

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
  };
}
