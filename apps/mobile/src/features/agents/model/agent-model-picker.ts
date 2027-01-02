import {
  type AgentBackupModelChoice,
  type AgentModelOption,
  type AgentProviderId,
  type AgentReasoningEffort,
  type CustomProviderHarness,
  type CustomProviderSummary,
  DEFAULT_CUSTOM_PROVIDER_HARNESS,
  defaultProviderModel,
  firstChatModel,
  type HostProviderAccounts,
  modelsMissingOnAll,
} from "@openbot/contracts/ipc";
import { isPlanlessAccount } from "@/features/servers/model/provider-admin";
import { createPickerStore } from "@/shared/lib/picker-store";

export interface AgentModelPickerRequest {
  serverId: string;
  provider: AgentProviderId;
  model: string | undefined;
  accountModels: readonly AgentModelOption[];
  shows: (option: AgentModelOption) => boolean;
  anyProvider?: boolean;
  choose: (option: AgentModelOption) => void;
}

export const useAgentModelPicker = createPickerStore<AgentModelPickerRequest>();

export type CustomEndpointIds = ReadonlyMap<string, CustomProviderHarness>;

export function customEndpointIds(providers: readonly CustomProviderSummary[] | undefined): CustomEndpointIds {
  return new Map(providers?.map((provider) => [provider.id, provider.harness ?? DEFAULT_CUSTOM_PROVIDER_HARNESS]));
}

export function isCustomEndpointModel(
  option: Pick<AgentModelOption, "provider" | "id">,
  customIds: CustomEndpointIds,
): boolean {
  const separator = option.id.indexOf("/");
  return separator > 0 && customIds.get(option.id.slice(0, separator)) === option.provider;
}

export function withAccountModels(
  options: readonly AgentModelOption[],
  accountModels: readonly AgentModelOption[],
): AgentModelOption[] {
  const keyOf = (option: AgentModelOption) => `${option.provider}/${option.id}`;
  const listed = new Set(options.map(keyOf));
  return [
    ...options,
    ...accountModels.filter((option) => {
      if (listed.has(keyOf(option))) return false;
      listed.add(keyOf(option));
      return true;
    }),
  ];
}

export function currentProviderFirst(
  options: readonly AgentModelOption[],
  provider: AgentProviderId,
): AgentModelOption[] {
  return [
    ...options.filter((option) => option.provider === provider),
    ...options.filter((option) => option.provider !== provider),
  ];
}

export function missingAccountModels(
  host: HostProviderAccounts | null,
  provider: AgentProviderId,
  accountId: string,
  usesPool: boolean,
): ReadonlySet<string> {
  const accounts = host?.providers.find((entry) => entry.provider === provider)?.accounts ?? [];
  const pool = usesPool ? host?.pools?.find((entry) => entry.provider === provider)?.pool : undefined;
  const members = pool
    ? accounts.filter((account) => !isPlanlessAccount(provider, account) && !pool.leftOut.includes(account.id))
    : [];
  return modelsMissingOnAll(
    members.some((account) => account.id === accountId)
      ? members.filter((account) => account.state === "connected")
      : accounts.filter((account) => account.id === accountId),
  );
}

export function poolAccountModels(
  host: HostProviderAccounts | null,
  provider: AgentProviderId,
  accountId: string,
): AgentModelOption[] {
  const pool = host?.pools?.find((entry) => entry.provider === provider)?.pool;
  const member = (id: string) => !isPlanlessAccount(provider, { id }) && !pool?.leftOut.includes(id);
  if (!pool?.accountModels || !member(accountId)) return [];
  return (host?.providers.find((entry) => entry.provider === provider)?.accounts ?? []).flatMap((account) =>
    account.state === "connected" && member(account.id) ? (account.models ?? []) : [],
  );
}

export function choiceOnAccount(
  choice: AgentBackupModelChoice,
  accountId: string,
  effort: AgentReasoningEffort,
  models: readonly AgentModelOption[],
  host: HostProviderAccounts | null,
): AgentBackupModelChoice {
  const { provider, model } = choice;
  const account = host?.providers
    .find((entry) => entry.provider === provider)
    ?.accounts.find((entry) => entry.id === accountId);
  const missing = missingAccountModels(host, provider, accountId, false);
  const offered = withAccountModels(
    models.filter((option) => option.provider === provider && !missing.has(option.id)),
    account?.models ?? [],
  );
  const moved = { ...choice, providerAccountId: accountId };
  if (offered.some((option) => option.id === model)) return moved;
  const startable = offered.filter((option) => option.listing !== "kept");
  const next = startable.find((option) => option.id === defaultProviderModel(provider)) ?? firstChatModel(startable);
  if (!next) return moved;
  return {
    ...moved,
    model: next.id,
    reasoningEffort: next.supportedReasoningEfforts.includes(effort) ? effort : next.defaultReasoningEffort,
  };
}
