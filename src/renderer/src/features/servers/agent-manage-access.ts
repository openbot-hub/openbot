import type { AgentAccessSnapshot, ClientAgentSummary, ServerSummary } from "@openbot/contracts/ipc";
import { AGENT_ACCESS_CAPABILITY } from "@openbot/contracts/team-protocol/agent-access-v1";
import { serverRoleCanAdminister, serverSupportsCapability } from "./server-capabilities";

export function limitedAccessServerId(server: ServerSummary | undefined): string | null {
  return server?.kind === "remote" &&
    !serverRoleCanAdminister(server) &&
    serverSupportsCapability(server, AGENT_ACCESS_CAPABILITY)
    ? server.id
    : null;
}

export async function agentIdsToTurnOn(
  agents: readonly ClientAgentSummary[],
  server: ServerSummary | undefined,
  readAccess: (serverId: string) => Promise<AgentAccessSnapshot>,
): Promise<string[]> {
  const off = agents.filter((agent) => !agent.notifications).map((agent) => agent.id);
  const limitedId = limitedAccessServerId(server);
  if (off.length === 0 || limitedId === null) return off;
  const mine = await readAccess(limitedId).then(
    (access) => access.mine,
    () => null,
  );
  return off.filter((agentId) => mine?.[agentId] === "manage");
}
