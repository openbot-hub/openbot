import type { HostPersonality, OpenBotDesktopApi, ResponseStyle, ServerSummary } from "@openbot/contracts/ipc";
import { createEffect, createSignal } from "solid-js";

export type HostPersonalityCalls = Pick<OpenBotDesktopApi["hostAdmin"], "getPersonality" | "setPersonality">;

const [styles, setStyles] = createSignal<ReadonlyMap<string, ResponseStyle>>(new Map());
const reading = new Set<string>();
const readAgain = new Set<string>();

interface ServerPersonalityRead {
  serverId: string;
  occasion: string;
}

export function serverResponseStyle(serverId: string): ResponseStyle | undefined {
  return styles().get(serverId);
}

export function rememberServerPersonality(serverId: string, personality: HostPersonality): void {
  if (styles().get(serverId) === personality.responseStyle) return;
  setStyles((current) => new Map(current).set(serverId, personality.responseStyle));
}

function loadServerPersonality(serverId: string, calls: HostPersonalityCalls): void {
  if (reading.has(serverId)) {
    readAgain.add(serverId);
    return;
  }
  reading.add(serverId);
  const settle = () => {
    reading.delete(serverId);
    if (readAgain.delete(serverId)) loadServerPersonality(serverId, calls);
  };
  calls.getPersonality(serverId).then((personality) => {
    rememberServerPersonality(serverId, personality);
    settle();
  }, settle);
}

export function readServerPersonalityOnChange(
  read: () => ServerPersonalityRead | undefined,
  calls: HostPersonalityCalls,
): void {
  let lastRead: string | undefined;
  createEffect(read, (next) => {
    const key = next && `${next.serverId}\0${next.occasion}`;
    if (key === lastRead) return;
    lastRead = key;
    if (next) loadServerPersonality(next.serverId, calls);
  });
}

export function createServerResponseStyle(
  server: () => ServerSummary | undefined,
  calls: HostPersonalityCalls,
  chatId: () => string | undefined = () => undefined,
): () => ResponseStyle | undefined {
  readServerPersonalityOnChange(() => {
    const current = server();
    if (!current || (current.kind !== "local" && current.compatibility?.negotiatedProtocol == null)) return undefined;
    return { serverId: current.id, occasion: `${current.connectionSequence ?? 0}\0${chatId() ?? ""}` };
  }, calls);
  return () => {
    const serverId = server()?.id;
    return serverId ? serverResponseStyle(serverId) : undefined;
  };
}
