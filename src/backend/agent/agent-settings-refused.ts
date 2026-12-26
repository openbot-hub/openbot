import { type AgentProviderId, agentProviderDescriptor } from "@openbot/contracts/agent-providers";
import { sourceText } from "@openbot/i18n/source";

export class AgentSettingsRefused extends Error {}

export function workspaceOnlyModelSwitchRefused(provider: AgentProviderId): AgentSettingsRefused {
  return new AgentSettingsRefused(
    agentProviderDescriptor(provider).approvalsInFullAccess
      ? sourceText("error.agent.workspaceOnlyMacOnlyAskFirst")
      : sourceText("error.agent.workspaceOnlyMacOnly"),
  );
}
