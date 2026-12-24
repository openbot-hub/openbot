import { showFailureAlert } from "@/features/analytics/failure-reports";
import type { MobileAgent } from "@/features/workspace/model/workspace-types";
import { haptics } from "@/shared/lib/haptics";
import { showConfirmSheet } from "@/shared/lib/state-feedback";
import { currentText } from "@/shared/lib/text";

export type AgentNewChatTarget = Pick<MobileAgent, "id" | "serverId" | "name">;

export function startAgentNewChat(
  agent: AgentNewChatTarget,
  startNewChat: (agentId: string, serverId: string) => Promise<void>,
  settle?: () => void,
): void {
  void startNewChat(agent.id, agent.serverId)
    .then(() => {
      void haptics.notification("success");
    })
    .catch((cause: unknown) => {
      const text = currentText();
      showFailureAlert(
        cause,
        "agent",
        text.t("mobile.agent.newChat.failed"),
        text.errorMessage(cause, text.t("mobile.agent.newChat.failedBody")),
      );
    })
    .finally(() => settle?.());
}

export function confirmAgentNewChat(agent: AgentNewChatTarget, start: () => void): void {
  const text = currentText();
  showConfirmSheet(
    text.t("mobile.agent.newChat.confirmTitle", { name: agent.name }),
    text.t("mobile.agent.newChat.confirmBody"),
    [
      { text: text.t("common.cancel"), style: "cancel" },
      { text: text.t("mobile.agent.newChat.confirm"), onPress: start },
    ],
  );
}
