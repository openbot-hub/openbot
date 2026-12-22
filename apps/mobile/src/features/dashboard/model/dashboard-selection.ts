import { router } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { z } from "zod";
import { create } from "zustand";
import { haptics } from "@/shared/lib/haptics";

const key = "openbot.mobile.dashboard-view.v1";
const MAX_SERVERS = 20;
const viewsSchema = z.array(z.tuple([z.string().min(1), z.string().min(1)]));

type SelectedViews = readonly (readonly [serverId: string, view: string])[];

function read(): SelectedViews {
  try {
    const parsed = viewsSchema.safeParse(JSON.parse(SecureStore.getItem(key) ?? "[]"));
    return parsed.success ? parsed.data.slice(-MAX_SERVERS) : [];
  } catch {
    return [];
  }
}

const useSelectedViews = create<{ views: SelectedViews }>(() => ({ views: read() }));

export function useDashboardView(serverId: string): string | null {
  return useSelectedViews((state) => state.views.find(([server]) => server === serverId)?.[1] ?? null);
}

export function selectDashboardView(serverId: string, view: string | null): void {
  const rest = useSelectedViews.getState().views.filter(([server]) => server !== serverId);
  const views: SelectedViews = view === null ? rest : [...rest, [serverId, view] as const].slice(-MAX_SERVERS);
  useSelectedViews.setState({ views });
  SecureStore.setItemAsync(key, JSON.stringify(views)).catch(() => undefined);
}

export function leaveDashboardPage(serverId: string, pageId: string): void {
  const shown = useSelectedViews.getState().views.find(([server]) => server === serverId)?.[1];
  if (shown === pageId) selectDashboardView(serverId, null);
}

export function openDashboardPage(serverId: string, pageId: string): void {
  void haptics.selection();
  selectDashboardView(serverId, pageId);
  router.push({ pathname: "/server-dashboard", params: { serverId, pageId } });
}
