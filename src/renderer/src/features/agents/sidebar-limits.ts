import type { AgentLimitWait } from "@openbot/contracts/ipc";
import type { SidebarLimit } from "@openbot/ui/features/sidebar/sidebar-types";

export function sidebarLimits(input: {
  waits: readonly AgentLimitWait[] | undefined;
  olderHost: {
    usageLimits: Readonly<Record<string, number | null>>;
    agents: readonly { id: string; provider: string; model: string }[];
  };
  modelName: (provider: string, model: string) => string | undefined;
}): Record<string, SidebarLimit> {
  const named = (provider: string, model: string) => input.modelName(provider, model) ?? model;
  if (input.waits)
    return Object.fromEntries(
      input.waits.map(({ agentId, provider, model, resetsAt }) => [
        agentId,
        { resetsAt, model: named(provider, model) },
      ]),
    );
  const { usageLimits, agents } = input.olderHost;
  return Object.fromEntries(
    agents.flatMap(({ id, provider, model }) => {
      const resetsAt = usageLimits[id];
      return resetsAt === undefined ? [] : [[id, { resetsAt, model: named(provider, model) }]];
    }),
  );
}
