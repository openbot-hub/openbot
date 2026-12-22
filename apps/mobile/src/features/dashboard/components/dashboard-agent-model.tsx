import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Button } from "heroui-native";
import { useThemeColor } from "heroui-native/hooks";
import { useQueryScope } from "@/features/auth/context/mobile-session-context";
import {
  useMobileWorkspaceActions,
  useMobileWorkspaceSelector,
} from "@/features/workspace/context/mobile-workspace-context";
import { queryKeys } from "@/features/workspace/model/query-keys";
import { haptics } from "@/shared/lib/haptics";
import { useText } from "@/shared/lib/text";
import { ChevronDown } from "@/shared/ui/icons";

export function DashboardAgentModel({ serverId, agentId }: { serverId: string; agentId: string }) {
  const { t } = useText();
  const [muted] = useThemeColor(["muted"]);
  const queryScope = useQueryScope();
  const { loadAgentModels } = useMobileWorkspaceActions();
  const model = useMobileWorkspaceSelector(
    (workspace) => workspace.agents.find((agent) => agent.serverId === serverId && agent.id === agentId)?.model,
  );
  const models = useQuery({
    queryKey: queryKeys.agentModels(queryScope, serverId),
    queryFn: () => loadAgentModels(serverId),
    enabled: model !== undefined,
    retry: false,
  });
  const name = models.data?.find((option) => option.id === model)?.name ?? model;
  const label = t("mobile.agent.runtime.model");
  return (
    <Button
      size="sm"
      variant="ghost"
      className="max-w-full"
      accessibilityLabel={name ? `${label}, ${name}` : label}
      onPress={() => {
        void haptics.selection();
        router.push({ pathname: "/agent-info/[agentId]/runtime", params: { agentId, serverId } });
      }}
    >
      <Button.Label className="shrink" numberOfLines={1}>
        {name ?? label}
      </Button.Label>
      <ChevronDown color={String(muted)} size={14} />
    </Button>
  );
}
