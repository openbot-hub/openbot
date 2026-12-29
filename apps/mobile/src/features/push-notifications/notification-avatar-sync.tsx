import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import type { MobileAgent, MobileServer } from "@/features/workspace/model/workspace-types";
import {
  type NotificationAvatar,
  notificationAvatarName,
  notificationAvatarsSupported,
  readNotificationAvatars,
  syncNotificationAvatarFiles,
  writeNotificationAvatars,
} from "./notification-avatars";

const WRITE_DELAY_MS = 500;
const AVATAR_DELAY_MS = 2_500;

interface NotificationAvatarSyncProps {
  servers: readonly MobileServer[];
  serversReady: boolean;
  agents: readonly MobileAgent[];
}

export function NotificationAvatarSync({ servers, serversReady, agents }: NotificationAvatarSyncProps): null {
  const [saved, setSaved] = useState<NotificationAvatar[] | null>(null);
  const pendingWrite = useRef<NotificationAvatar[] | null>(null);
  const writeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingAvatars = useRef<{ index: NotificationAvatar[]; agents: readonly MobileAgent[] } | null>(null);
  const avatarTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const avatarsSynced = useRef(false);

  useEffect(() => {
    if (!notificationAvatarsSupported) return;
    let cancelled = false;
    void readNotificationAvatars().then((loaded) => {
      if (!cancelled) setSaved(loaded);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const index = useMemo((): NotificationAvatar[] | null => {
    if (!notificationAvatarsSupported || !serversReady || saved === null) return null;
    return servers.flatMap((server) => {
      const loaded = agents.filter((agent) => agent.serverId === server.id);
      return server.state === "online" || loaded.length > 0
        ? loaded.map((agent) => ({ serverId: agent.serverId, id: agent.id, avatar: notificationAvatarName(agent) }))
        : saved.filter((agent) => agent.serverId === server.id);
    });
  }, [serversReady, servers, agents, saved]);

  const flushWrite = useCallback(() => {
    if (writeTimer.current !== null) {
      clearTimeout(writeTimer.current);
      writeTimer.current = null;
    }
    const nextIndex = pendingWrite.current;
    if (!nextIndex) return;
    pendingWrite.current = null;
    void writeNotificationAvatars(nextIndex);
  }, []);

  const flushAvatars = useCallback(() => {
    if (avatarTimer.current !== null) {
      clearTimeout(avatarTimer.current);
      avatarTimer.current = null;
    }
    const next = pendingAvatars.current;
    if (!next) return;
    pendingAvatars.current = null;
    avatarsSynced.current = true;
    syncNotificationAvatarFiles(next.index, next.agents);
  }, []);

  useEffect(() => {
    if (!notificationAvatarsSupported) return;
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active") {
        flushWrite();
        flushAvatars();
      }
    });
    return () => {
      subscription.remove();
      if (writeTimer.current !== null) {
        clearTimeout(writeTimer.current);
        writeTimer.current = null;
      }
      pendingWrite.current = null;
      if (avatarTimer.current !== null) {
        clearTimeout(avatarTimer.current);
        avatarTimer.current = null;
      }
      pendingAvatars.current = null;
    };
  }, [flushWrite, flushAvatars]);

  useEffect(() => {
    if (!index) {
      pendingWrite.current = null;
      if (writeTimer.current !== null) {
        clearTimeout(writeTimer.current);
        writeTimer.current = null;
      }
      return;
    }
    pendingWrite.current = index;
    if (writeTimer.current !== null) clearTimeout(writeTimer.current);
    writeTimer.current = setTimeout(flushWrite, WRITE_DELAY_MS);
  }, [index, flushWrite]);

  useEffect(() => {
    if (!index) {
      pendingAvatars.current = null;
      if (avatarTimer.current !== null) {
        clearTimeout(avatarTimer.current);
        avatarTimer.current = null;
      }
      return;
    }
    pendingAvatars.current = { index, agents };
    if (avatarTimer.current !== null) clearTimeout(avatarTimer.current);
    avatarTimer.current = setTimeout(flushAvatars, avatarsSynced.current ? WRITE_DELAY_MS : AVATAR_DELAY_MS);
  }, [index, agents, flushAvatars]);

  return null;
}
