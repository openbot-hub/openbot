import type { StorageDisk } from "@openbot/contracts/ipc";
import { createEffect, createSignal, untrack } from "solid-js";
import type { FilesPort } from "./files-port";

interface HostedPlanDiskTarget {
  serverId: string;
  shown: boolean;
  scan: string | undefined;
}

export function createHostedPlanDisk(target: () => HostedPlanDiskTarget, calls: () => FilesPort) {
  const [read, setRead] = createSignal<{ serverId: string; disk: StorageDisk | null } | null>(null);
  const [readingAgain, setReadingAgain] = createSignal(false);
  let request = 0;

  async function readDisk(serverId: string): Promise<void> {
    const getDisk = untrack(calls).storage.getDisk;
    const current = ++request;
    const disk = getDisk ? await getDisk(serverId).catch(() => null) : null;
    if (current !== request) return;
    setRead((last) => (disk || last?.serverId !== serverId ? { serverId, disk } : last));
  }

  createEffect(
    () => {
      const { serverId, shown, scan } = target();
      return [shown && scan ? serverId : null, scan] as const;
    },
    ([serverId]) => {
      if (serverId) void readDisk(serverId);
    },
  );

  const ownRead = () => {
    const { serverId, shown } = target();
    const last = read();
    return shown && last?.serverId === serverId ? last : null;
  };

  async function readAgain(measure: () => Promise<void>): Promise<void> {
    const { serverId, shown } = untrack(target);
    if (!shown) return measure();
    setReadingAgain(true);
    try {
      await measure();
      await readDisk(serverId);
    } finally {
      setReadingAgain(false);
    }
  }

  return {
    disk: () => ownRead()?.disk ?? null,
    reading: () => target().shown && (readingAgain() || ownRead() === null),
    readAgain,
  };
}
