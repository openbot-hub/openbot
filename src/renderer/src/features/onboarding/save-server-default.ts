import type {
  AgentModelId,
  AgentProviderId,
  HostDefaultProvider,
  OpenBotDesktopApi,
  ServerSummary,
} from "@openbot/contracts/ipc";
import { PROVIDER_DEFAULT_CAPABILITY } from "@openbot/contracts/team-protocol/provider-default-v1";
import { toast } from "@openbot/ui";
import { savedDefaultRuns } from "@openbot/ui/features/agents/agent-creation-model";
import { currentText } from "@openbot/ui/text";
import { serverCanAdminister } from "../servers/server-capabilities";
import type { HostProviderSettings } from "../settings/ProviderSettingsSection";

type ServerDefaultCalls = Pick<OpenBotDesktopApi["providerAdmin"], "hostDefaultProvider" | "setHostDefaultProvider">;

export interface ServerProviderChoice {
  provider: AgentProviderId;
  model: AgentModelId | null;
  chosenByUser: boolean;
}

type ProviderStates = Pick<HostProviderSettings, "agentStatus" | "offProviders">;

const isBuiltInDefault = (saved: HostDefaultProvider) =>
  saved.preferredProvider === "codex" && saved.preferredModel === null;

function outranksAutomaticChoice(saved: HostDefaultProvider, { agentStatus, offProviders }: ProviderStates): boolean {
  const provider = saved.preferredProvider;
  if (provider === null) return true;
  if (offProviders?.includes(provider)) return false;
  if (isBuiltInDefault(saved))
    return agentStatus.providers?.some((row) => row.id === provider && row.state === "available") ?? false;
  return savedDefaultRuns(saved, undefined, agentStatus, false);
}

async function save(
  calls: ServerDefaultCalls,
  serverId: string,
  states: ProviderStates,
  { provider, model, chosenByUser }: ServerProviderChoice,
): Promise<void> {
  const saved = await calls.hostDefaultProvider(serverId);
  if (saved.preferredProvider === provider) {
    if (model === null || model === saved.preferredModel) return;
  } else if (!chosenByUser && outranksAutomaticChoice(saved, states)) return;
  await calls.setHostDefaultProvider({ preferredProvider: provider, preferredModel: model }, serverId);
}

export async function saveServerDefault(
  calls: ServerDefaultCalls,
  server: ServerSummary,
  { agentStatus, offProviders }: ProviderStates,
  choice: ServerProviderChoice,
): Promise<void> {
  if (!serverCanAdminister(server, PROVIDER_DEFAULT_CAPABILITY)) return;
  try {
    await save(calls, server.id, { agentStatus, offProviders }, choice);
  } catch {
    const { t } = currentText();
    toast.error(t("onboarding.server.saveFailed", { server: server.name }), {
      description: t("onboarding.server.saveFailedHint"),
    });
  }
}
