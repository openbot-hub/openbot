import { z } from "zod";

const tabId = z.string().min(1).nullable();
const studioTabs = z.object({ tabs: z.array(tabId), projectId: tabId });

export type StudioTabs = z.infer<typeof studioTabs>;

export function studioTabsKey(serverId: string | undefined, accountId: string | undefined) {
  return serverId ? `openbot:studio-tabs:v1:${JSON.stringify([accountId, serverId])}` : undefined;
}

export function readStudioTabs(key: string | undefined): StudioTabs {
  const empty = { tabs: [], projectId: null };
  if (!key) return empty;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return empty;
    const saved = studioTabs.safeParse(JSON.parse(raw));
    if (!saved.success) return empty;
    const tabs = [...new Set(saved.data.tabs)];
    const projectId = tabs.includes(saved.data.projectId) ? saved.data.projectId : (tabs[0] ?? null);
    return { tabs, projectId };
  } catch {
    return empty;
  }
}

export function writeStudioTabs(key: string, tabs: readonly (string | null)[], projectId: string | null) {
  try {
    if (tabs.length) window.localStorage.setItem(key, JSON.stringify({ tabs, projectId }));
    else window.localStorage.removeItem(key);
  } catch {}
}
