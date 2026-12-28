import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { createEffect } from "solid-js";
import type { RemoteChatContent } from "./remote-chat-content";

const STORAGE_KEY = "openbot:backdrop-remote-content";

function readSettings(): Record<string, boolean> {
  try {
    const saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (!isDynamicRecord(saved)) return {};
    return Object.fromEntries(
      Object.entries(saved).flatMap(([id, enabled]) => (typeof enabled === "boolean" ? [[id, enabled]] : [])),
    );
  } catch {
    return {};
  }
}

export function backdropRemoteContent(serverIds: readonly string[], content: RemoteChatContent): boolean {
  const saved = readSettings();
  return serverIds.every((id) => content.enabled(id) || (content.known(id) === undefined && saved[id] === true));
}

export function clearBackdropRemoteContent(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {}
}

export function trackBackdropRemoteContent(
  listedIds: () => readonly string[] | null,
  content: RemoteChatContent,
): void {
  createEffect(
    () => listedIds()?.map((id) => ({ id, enabled: content.known(id) })) ?? null,
    (servers) => {
      if (!servers) return;
      const saved = readSettings();
      const settings = Object.fromEntries(
        servers.flatMap(({ id, enabled = saved[id] }) => (enabled === undefined ? [] : [[id, enabled]])),
      );
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
      } catch {}
    },
  );
}
