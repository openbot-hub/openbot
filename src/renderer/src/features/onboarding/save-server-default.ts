import type {
  AgentModelId,
  AgentProviderId,
  AgentStatus,
  OpenBotDesktopApi,
  ServerSummary,
} from "@openbot/contracts/ipc";
import { PROVIDER_DEFAULT_CAPABILITY } from "@openbot/contracts/team-protocol/provider-default-v1";
import { toast } from "@openbot/ui";
import { savedDefaultRuns } from "@openbot/ui/features/agents/agent-creation-model";
import { currentText } from "@openbot/ui/text";
import { serverCanAdminister } from "../servers/server-capabilities";

type ServerDefaultCalls = Pick<OpenBotDesktopApi["providerAdmin"], "hostDefaultProvider" | "setHostDefaultProvider">;

export interface ServerProviderChoice {
  provider: AgentProviderId;
  model: AgentModelId | null;
  chosenByUser: boolean;
}

async function save(
  calls: ServerDefaultCalls,
  serverId: string,
  status: AgentStatus,
  { provider, model, chosenByUser }: ServerProviderChoice,
): Promise<void> {
  const saved = await calls.hostDefaultProvider(serverId);
  if (saved.preferredProvider === provider) {
    if (model === null || model === saved.preferredModel) return;
  } else if (!chosenByUser && savedDefaultRuns(saved, undefined, status, false)) return;
  await calls.setHostDefaultProvider({ preferredProvider: provider, preferredModel: model }, serverId);
}

export async function saveServerDefault(
  calls: ServerDefaultCalls,
  server: ServerSummary,
  status: AgentStatus,
  choice: ServerProviderChoice,
): Promise<void> {
  if (!serverCanAdminister(server, PROVIDER_DEFAULT_CAPABILITY)) return;
  try {
    await save(calls, server.id, status, choice);
  } catch {
    const { t } = currentText();
    toast.error(t("onboarding.server.saveFailed", { server: server.name }), {
      description: t("onboarding.server.saveFailedHint"),
    });
  }
}
