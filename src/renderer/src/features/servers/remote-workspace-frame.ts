import {
  type Channel,
  type ChannelSummary,
  type ClientAgentModelOption,
  type ClientAgentSummary,
  type HiddenAgent,
  isChannel,
  isClientAgentModelOption,
  isClientAgentSummary,
  isHiddenAgent,
  isSidebarLayoutSnapshot,
  type SidebarLayoutSnapshot,
} from "@openbot/contracts/ipc";
import { isDynamicRecord, isNumber, isString } from "@openbot/contracts/runtime-values";

export interface RemoteWorkspaceFrame {
  agents: ClientAgentSummary[];
  models: ClientAgentModelOption[];
  sidebarLayout: SidebarLayoutSnapshot | null;
  hiddenAgents: HiddenAgent[];
  channels: ChannelSummary[];
  selectedAgentId: string | null;
  recentAgentIds: string[];
  unreadCounts: Record<string, number>;
}

const FRAME_KEY_PREFIX = "openbot:remote-frame:v1:";
const RECENT_AGENTS = 4;
const FRAME_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
const FRAME_WRITE_DEBOUNCE_MS = 300;

interface StoredRemoteWorkspaceFrame extends RemoteWorkspaceFrame {
  savedAt: number;
}

const cachedFrames = new Map<string, RemoteWorkspaceFrame>();
const pendingFrameWrites = new Map<string, StoredRemoteWorkspaceFrame>();
let frameWriteTimer: ReturnType<typeof setTimeout> | undefined;
let unloadBound = false;

function flushPendingFrameWrites(): void {
  if (frameWriteTimer !== undefined) {
    clearTimeout(frameWriteTimer);
    frameWriteTimer = undefined;
  }
  if (pendingFrameWrites.size === 0) return;
  const writes = [...pendingFrameWrites];
  pendingFrameWrites.clear();
  for (const [key, frame] of writes) {
    try {
      window.localStorage.setItem(key, JSON.stringify(frame));
    } catch {}
  }
}

function scheduleFrameWrite(key: string, frame: StoredRemoteWorkspaceFrame): void {
  pendingFrameWrites.set(key, frame);
  if (!unloadBound && typeof window !== "undefined") {
    unloadBound = true;
    window.addEventListener("pagehide", flushPendingFrameWrites);
    window.addEventListener("beforeunload", flushPendingFrameWrites);
  }
  if (frameWriteTimer !== undefined) clearTimeout(frameWriteTimer);
  frameWriteTimer = setTimeout(flushPendingFrameWrites, FRAME_WRITE_DEBOUNCE_MS);
}

function frameKey(accountId: string, serverId: string): string {
  return `${FRAME_KEY_PREFIX}${encodeURIComponent(accountId)}:${encodeURIComponent(serverId)}`;
}

function frameChannel(channel: Channel): ChannelSummary {
  return {
    id: channel.id,
    name: channel.name,
    title: channel.title,
    instructions: "",
    members: channel.members.map((member) => ({ agentId: member.agentId })),
    leadAgentId: channel.leadAgentId,
    archived: channel.archived,
    revision: channel.revision,
    createdAt: channel.createdAt,
    unreadCount: 0,
    activeTasks: 0,
    lastMessage: null,
  };
}

function decodeFrame(frame: unknown): RemoteWorkspaceFrame | null {
  if (!isDynamicRecord(frame) || !isNumber(frame.savedAt) || Date.now() - frame.savedAt > FRAME_MAX_AGE_MS) return null;
  if (!Array.isArray(frame.agents) || !frame.agents.every(isClientAgentSummary)) return null;
  return {
    agents: frame.agents,
    models: Array.isArray(frame.models) ? frame.models.filter(isClientAgentModelOption) : [],
    sidebarLayout: isSidebarLayoutSnapshot(frame.sidebarLayout) ? frame.sidebarLayout : null,
    hiddenAgents: Array.isArray(frame.hiddenAgents) ? frame.hiddenAgents.filter(isHiddenAgent) : [],
    channels: Array.isArray(frame.channels) ? frame.channels.filter(isChannel).map(frameChannel) : [],
    selectedAgentId: isString(frame.selectedAgentId) ? frame.selectedAgentId : null,
    recentAgentIds: Array.isArray(frame.recentAgentIds) ? frame.recentAgentIds.filter(isString) : [],
    unreadCounts: unreadCounts(frame.unreadCounts),
  };
}

function unreadCounts(counts: unknown): Record<string, number> {
  if (!isDynamicRecord(counts)) return {};
  return Object.fromEntries(
    Object.entries(counts).flatMap(([agentId, count]) => (isNumber(count) && count > 0 ? [[agentId, count]] : [])),
  );
}

export function readRemoteWorkspaceFrame(accountId: string, serverId: string): RemoteWorkspaceFrame | null {
  const key = frameKey(accountId, serverId);
  const pending = pendingFrameWrites.get(key);
  if (pending) return pending;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) {
      cachedFrames.delete(key);
      return null;
    }
    const cached = cachedFrames.get(key);
    if (cached) return cached;
    const decoded = decodeFrame(JSON.parse(raw));
    if (decoded) cachedFrames.set(key, decoded);
    return decoded;
  } catch {
    return null;
  }
}

export function saveRemoteWorkspaceFrame(
  accountId: string,
  serverId: string,
  update: Partial<Omit<RemoteWorkspaceFrame, "recentAgentIds">>,
): void {
  const key = frameKey(accountId, serverId);
  const current = readRemoteWorkspaceFrame(accountId, serverId);
  const agents = update.agents ?? current?.agents ?? [];
  const recent = current?.recentAgentIds ?? [];
  const selected = update.selectedAgentId;
  const frame: StoredRemoteWorkspaceFrame = {
    savedAt: Date.now(),
    agents: update.agents ? agents.map((agent) => ({ ...agent, preview: "" })) : agents,
    models: update.models ?? current?.models ?? [],
    sidebarLayout: update.sidebarLayout ?? current?.sidebarLayout ?? null,
    hiddenAgents: update.hiddenAgents ?? current?.hiddenAgents ?? [],
    channels: update.channels ? update.channels.map(frameChannel) : (current?.channels ?? []),
    selectedAgentId: update.selectedAgentId !== undefined ? update.selectedAgentId : (current?.selectedAgentId ?? null),
    recentAgentIds: selected ? [selected, ...recent.filter((id) => id !== selected)].slice(0, RECENT_AGENTS) : recent,
    unreadCounts: update.unreadCounts ? unreadCounts(update.unreadCounts) : (current?.unreadCounts ?? {}),
  };
  cachedFrames.set(key, frame);
  scheduleFrameWrite(key, frame);
}

const savedChannelRows = new Map<string, string>();

export function saveRemoteFrameChannels(
  accountId: string,
  serverId: string,
  channels: readonly ChannelSummary[],
): void {
  const rows = channels.map(frameChannel);
  const key = frameKey(accountId, serverId);
  const value = JSON.stringify(rows);
  if (savedChannelRows.get(key) === value) return;
  savedChannelRows.set(key, value);
  saveRemoteWorkspaceFrame(accountId, serverId, { channels: rows });
}

const savedUnreadCounts = new Map<string, string>();

export function saveRemoteFrameUnreadCounts(
  accountId: string,
  serverId: string,
  counts: Readonly<Record<string, number>>,
): void {
  const key = frameKey(accountId, serverId);
  const value = JSON.stringify(counts);
  if (savedUnreadCounts.get(key) === value) return;
  savedUnreadCounts.set(key, value);
  saveRemoteWorkspaceFrame(accountId, serverId, { unreadCounts: { ...counts } });
}

function frameKeys(prefix: string): string[] {
  const keys: string[] = [];
  for (let index = 0; index < window.localStorage.length; index += 1) {
    const key = window.localStorage.key(index);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  return keys;
}

export function deleteRemoteWorkspaceFrames(accountId: string | null, keepServerIds: readonly string[] = []): void {
  savedChannelRows.clear();
  savedUnreadCounts.clear();
  const prefix = accountId === null ? FRAME_KEY_PREFIX : `${FRAME_KEY_PREFIX}${encodeURIComponent(accountId)}:`;
  const kept = new Set(accountId === null ? [] : keepServerIds.map((serverId) => frameKey(accountId, serverId)));
  for (const key of [...cachedFrames.keys()]) {
    if (key.startsWith(prefix) && !kept.has(key)) cachedFrames.delete(key);
  }
  for (const key of [...pendingFrameWrites.keys()]) {
    if (key.startsWith(prefix) && !kept.has(key)) pendingFrameWrites.delete(key);
  }
  if (pendingFrameWrites.size === 0 && frameWriteTimer !== undefined) {
    clearTimeout(frameWriteTimer);
    frameWriteTimer = undefined;
  }
  try {
    for (const key of frameKeys(prefix)) if (!kept.has(key)) window.localStorage.removeItem(key);
  } catch {}
}

export function deleteRemoteWorkspaceFrame(accountId: string, serverId: string): void {
  const key = frameKey(accountId, serverId);
  savedChannelRows.delete(key);
  savedUnreadCounts.delete(key);
  cachedFrames.delete(key);
  pendingFrameWrites.delete(key);
  if (pendingFrameWrites.size === 0 && frameWriteTimer !== undefined) {
    clearTimeout(frameWriteTimer);
    frameWriteTimer = undefined;
  }
  try {
    window.localStorage.removeItem(key);
  } catch {}
}
