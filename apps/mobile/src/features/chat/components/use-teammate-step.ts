import { useQuery } from "@tanstack/react-query";
import { useEffect } from "react";
import { useAgentActivity } from "@/features/workspace/components/use-agent-activity";
import { useMobileWorkspaceReader } from "@/features/workspace/context/mobile-workspace-context";
import { queryKeys } from "@/features/workspace/model/query-keys";

export function useTeammateStep({
  agentId,
  serverId,
  messageId,
}: {
  agentId: string;
  serverId: string;
  messageId: string;
}): string | undefined {
  const workspace = useMobileWorkspaceReader();
  const activity = useAgentActivity(agentId);
  useEffect(() => workspace().syncCollections.queue.retain(serverId, agentId), [workspace, serverId, agentId]);
  const queue = useQuery({
    queryKey: queryKeys.chatQueue(serverId, agentId),
    queryFn: () => workspace().loadQueue(agentId, serverId),
    enabled: activity !== undefined,
    refetchOnMount: "always",
    retry: false,
  });
  if (!activity || activity.phase === "waiting") return undefined;
  const worksOnMessage = queue.data?.deliveries.some(
    (delivery) => delivery.messageId === messageId && delivery.turnId === activity.turnId,
  );
  return worksOnMessage ? activity.detail?.trim() : undefined;
}
