import type { MobileWorkspaceContextValue } from "@/features/workspace/model/workspace-types";

export function agentDeleteBodyKey(
  { knownServerChecks }: Pick<MobileWorkspaceContextValue, "knownServerChecks">,
  serverId: string,
) {
  const checks = knownServerChecks(serverId);
  if (checks?.agentDeleteStopsWork(serverId)) return "mobile.agent.menu.deleteBodyStopsWork";
  return checks?.agentDeleteRemovesProviderHistory(serverId)
    ? "mobile.agent.menu.deleteBodyWithProviderHistory"
    : "mobile.agent.menu.deleteBody";
}
