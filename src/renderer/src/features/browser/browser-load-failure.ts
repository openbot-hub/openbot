import type { BrowserTab } from "@openbot/contracts/ipc";

export async function tabShowsLoadFailure(
  browser: { listTabs: () => Promise<BrowserTab[]> },
  tabId: string,
): Promise<boolean> {
  try {
    const tabs = await browser.listTabs();
    return tabs.some((tab) => tab.id === tabId && tab.loadFailure !== undefined);
  } catch {
    return false;
  }
}
