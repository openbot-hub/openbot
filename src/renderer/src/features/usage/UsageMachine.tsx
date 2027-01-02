import type { MachineMetrics, OpenBotDesktopApi, ServerSummary } from "@openbot/contracts/ipc";
import { MACHINE_RESOURCES_CAPABILITY } from "@openbot/contracts/team-protocol/machine-resources-v1";
import { STORAGE_USER_FILES_CAPABILITY } from "@openbot/contracts/team-protocol/storage-user-files-v1";
import { UsageMachineMeter } from "@openbot/ui/features/usage/UsageMachineMeter";
import { createMemo, createSignal, Show, untrack } from "solid-js";
import { createUsageRefreshPoll } from "../account/usage-refresh-poll";
import { canManageStorage, hostedPlanStorageGb } from "../files/storage-usage";
import { serverSupportsCapability } from "../servers/server-capabilities";
import { useServerSettings } from "../servers/server-settings";
import { useServers } from "../servers/servers-context";
import { createHostedPlanMetrics } from "./hosted-plan-metrics";

const MACHINE_REFRESH_MS = 5_000;
const MACHINE_REFRESH_CHECK_MS = 1_000;

export type MachinePort = Pick<OpenBotDesktopApi["storage"], "getMachineMetrics" | "getDisk">;

function machinePort(): MachinePort {
  return window.openbot.storage;
}

export function ServerUsageMachine(props: {
  server: ServerSummary | undefined;
  port: MachinePort;
  onOpenStorage: (serverId: string) => void;
}) {
  const target = createMemo(() => {
    const current = props.server;
    return current && serverSupportsCapability(current, MACHINE_RESOURCES_CAPABILITY) && canManageStorage(current)
      ? current.id
      : null;
  });
  const storageGb = createMemo(() => hostedPlanStorageGb(props.server));
  const planMetrics = createHostedPlanMetrics({
    target,
    storageGb,
    countsUserFiles: () => {
      const current = props.server;
      return current !== undefined && serverSupportsCapability(current, STORAGE_USER_FILES_CAPABILITY);
    },
    getDisk: (serverId) => props.port.getDisk(serverId),
  });
  const [reading, setReading] = createSignal<{ serverId: string; metrics: MachineMetrics } | null>(null);
  let pending: string | null = null;

  function refresh(serverId: string): void {
    if (pending === serverId) return;
    pending = serverId;
    props.port
      .getMachineMetrics(serverId)
      .finally(() => {
        if (pending === serverId) pending = null;
      })
      .then(
        (metrics) => {
          if (untrack(target) === serverId) setReading(metrics ? { serverId, metrics } : null);
        },
        () => {
          if (untrack(target) === serverId) setReading(null);
        },
      );
  }
  createUsageRefreshPoll({
    target,
    refresh,
    refreshAtStart: true,
    refreshMs: MACHINE_REFRESH_MS,
    checkMs: MACHINE_REFRESH_CHECK_MS,
  });

  const shown = () => {
    const current = reading();
    if (!current || current.serverId !== target()) return null;
    return { serverId: current.serverId, metrics: planMetrics(current.serverId, current.metrics) };
  };

  return (
    <Show when={shown()}>
      {(current) => (
        <UsageMachineMeter
          metrics={current().metrics}
          hostedPlan={storageGb() !== null}
          onOpenStorage={() => props.onOpenStorage(current().serverId)}
        />
      )}
    </Show>
  );
}

export function UsageMachine(props: { serverId: string }) {
  const { servers } = useServers();
  const { openServerSettings } = useServerSettings();
  const server = createMemo(() => servers().find((candidate) => candidate.id === props.serverId));
  return (
    <ServerUsageMachine
      server={server()}
      port={machinePort()}
      onOpenStorage={(serverId) => openServerSettings(serverId, null, "storage")}
    />
  );
}
