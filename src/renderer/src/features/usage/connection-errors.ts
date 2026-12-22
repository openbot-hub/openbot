import type { AgentStatus } from "@openbot/contracts/ipc";
import { keepConnectionErrors, type ProviderConnectionErrors } from "@openbot/team-client/plan-limits";
import { type Accessor, createMemo } from "solid-js";

interface ServerConnectionErrors {
  serverId: string | undefined;
  errors: ProviderConnectionErrors;
}

export function createConnectionErrors(
  serverId: Accessor<string | undefined>,
  status: Accessor<AgentStatus>,
): Accessor<ProviderConnectionErrors> {
  const current = createMemo<ServerConnectionErrors>((previous) => {
    const id = serverId();
    const kept = previous?.serverId === id ? previous?.errors : undefined;
    return { serverId: id, errors: keepConnectionErrors(kept, status().providers ?? []) };
  });
  return () => current().errors;
}
