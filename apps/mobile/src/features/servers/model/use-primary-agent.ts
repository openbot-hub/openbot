import { primaryAgentChoice } from "@openbot/team-client/follow-ups";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useCallback, useRef } from "react";
import { AccessibilityInfo } from "react-native";
import { showFailureAlert } from "@/features/analytics/failure-reports";
import { useQueryScope } from "@/features/auth/context/mobile-session-context";
import {
  type MobileAgent,
  useMobileWorkspaceActions,
  useMobileWorkspaceSelector,
} from "@/features/workspace/context/mobile-workspace-context";
import { queryKeys } from "@/features/workspace/model/query-keys";
import { serverRowState } from "@/features/workspace/model/server-row-state";
import { haptics } from "@/shared/lib/haptics";
import { currentText } from "@/shared/lib/text";

export function usePrimaryAgentId(serverId: string) {
  const scope = useQueryScope();
  const { proactiveAssistance } = useMobileWorkspaceActions();
  const enabled = useMobileWorkspaceSelector(
    (current) => serverRowState(current, serverId, (checks) => checks.canUseAssistance(serverId)) === "enabled",
  );
  const { data } = useQuery({
    queryKey: queryKeys.assistance(scope, serverId),
    queryFn: () => proactiveAssistance(serverId),
    enabled,
    retry: false,
    staleTime: Infinity,
    select: ({ settings }) => settings.agentId,
  });
  return enabled ? data : undefined;
}

export function usePrimaryAgentAction({ id: agentId, serverId, name }: Pick<MobileAgent, "id" | "serverId" | "name">) {
  const scope = useQueryScope();
  const client = useQueryClient();
  const { proactiveAssistance } = useMobileWorkspaceActions();
  const current = usePrimaryAgentId(serverId);
  const saving = useRef(false);
  const makePrimary = useCallback(async () => {
    if (saving.current) return;
    saving.current = true;
    try {
      const choice = primaryAgentChoice(await proactiveAssistance(serverId), agentId);
      if (choice.kind === "review") router.push({ pathname: "/settings/proactivity-primary", params: { serverId } });
      if (choice.kind !== "change") return;
      const queryKey = queryKeys.assistance(scope, serverId);
      const saved = await proactiveAssistance(serverId, choice.change);
      await client.cancelQueries({ queryKey, exact: true });
      client.setQueryData(queryKey, saved);
      void client.invalidateQueries({ queryKey: queryKeys.followUps(scope, serverId), exact: true });
      void client.invalidateQueries({ queryKey: queryKeys.followUpControls(scope, serverId), exact: true });
      void haptics.notification();
      AccessibilityInfo.announceForAccessibility(currentText().t("followUps.primarySaved", { agent: name }));
    } catch (error) {
      const text = currentText();
      showFailureAlert(
        error,
        "agent",
        text.t("followUps.makePrimary"),
        text.errorMessage(error, text.t("error.agent.followUpsChange")),
      );
    } finally {
      saving.current = false;
    }
  }, [agentId, client, name, proactiveAssistance, scope, serverId]);
  return { canMakePrimary: current !== undefined && current !== agentId, makePrimary: () => void makePrimary() };
}
