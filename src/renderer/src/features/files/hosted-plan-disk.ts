import type { StorageDisk } from "@openbot/contracts/ipc";
import { measuredDisk } from "@openbot/team-client/stored-files";
import { createEffect, createSignal, untrack } from "solid-js";
import type { FilesPort } from "./files-port";

interface HostedPlanDiskTarget {
  serverId: string;
  shown: boolean;
  scan: string | undefined;
}

export function createHostedPlanDisk(target: () => HostedPlanDiskTarget, calls: () => FilesPort) {
  const [read, setRead] = createSignal<{ serverId: string; scan: string; disk: StorageDisk | null } | null>(null);

  createEffect(
    () => {
      const { serverId, shown, scan } = target();
      return [serverId, shown ? scan : undefined] as const;
    },
    ([serverId, scan]) => {
      if (!scan) return;
      let current = true;
      const getDisk = untrack(calls).storage.getDisk;
      void (
        getDisk
          ? measuredDisk(
              () => getDisk(serverId),
              () => current,
            ).catch(() => null)
          : Promise.resolve(null)
      ).then((disk) => {
        if (!current) return;
        setRead((last) => ({ serverId, scan, disk: disk ?? (last?.serverId === serverId ? last.disk : null) }));
      });
      return () => {
        current = false;
      };
    },
  );

  const ownRead = () => {
    const { serverId, shown } = target();
    const last = read();
    return shown && last?.serverId === serverId ? last : null;
  };

  return {
    disk: () => ownRead()?.disk ?? null,
    reading: () => target().shown && ownRead()?.scan !== target().scan,
  };
}
