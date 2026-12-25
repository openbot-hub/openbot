import { isAgentProvider } from "../agent-providers";
import { isAgentModel } from "../ipc-agent-identity";
import {
  type HostProviderAccountMissingModels,
  type HostProviderAccounts,
  isProviderAccountId,
  MAX_PROVIDER_ACCOUNTS,
} from "../ipc-agent-status";
import { isDynamicRecord } from "../runtime-values";
import { adminRoute, empty, fields, list, type OptionalRouteCodec, string } from "./admin-wire";
import { PROVIDER_ACCOUNT_MODELS_LIMIT } from "./provider-account-models-v1";
import { PROVIDER_ACCOUNT_ID } from "./provider-accounts-v1";

export const PROVIDER_ACCOUNT_MISSING_MODELS_CAPABILITY = "provider-account-missing-models-v1";

export const PROVIDER_ACCOUNT_MISSING_MODELS_ROUTES = {
  list: "/v1/admin/providers/accounts/missing-models",
} as const;

const PROVIDER_LIMIT = 64;
const account = fields({ accountId: PROVIDER_ACCOUNT_ID, models: list(string(160), PROVIDER_ACCOUNT_MODELS_LIMIT) });
const provider = fields({ provider: string(PROVIDER_LIMIT), accounts: list(account, MAX_PROVIDER_ACCOUNTS) });

export const PROVIDER_ACCOUNT_MISSING_MODELS_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [
    PROVIDER_ACCOUNT_MISSING_MODELS_ROUTES.list,
    adminRoute(empty, fields({ providers: list(provider, PROVIDER_LIMIT) })),
  ],
]);

export function withHostProviderAccountMissingModels(
  accounts: HostProviderAccounts,
  missing: HostProviderAccountMissingModels,
): HostProviderAccounts {
  return {
    ...accounts,
    providers: accounts.providers.map((row) => {
      const listed = missing.find((entry) => entry.provider === row.provider)?.accounts;
      return {
        ...row,
        accounts: row.accounts.map((entry) => {
          const missingModels = listed?.find(({ accountId }) => accountId === entry.id)?.models;
          return missingModels?.length ? { ...entry, missingModels } : entry;
        }),
      };
    }),
  };
}

export function decodeHostProviderAccountMissingModels(value: unknown): HostProviderAccountMissingModels {
  const invalid = () => new Error("Invalid missing models of provider accounts.");
  if (!isDynamicRecord(value) || !Array.isArray(value.providers)) throw invalid();
  return value.providers.flatMap((row: unknown) => {
    if (!isDynamicRecord(row) || !Array.isArray(row.accounts) || row.accounts.length > MAX_PROVIDER_ACCOUNTS)
      throw invalid();
    const accounts = row.accounts.map((entry: unknown) => {
      if (!isDynamicRecord(entry) || !isProviderAccountId(entry.accountId) || !Array.isArray(entry.models))
        throw invalid();
      return { accountId: entry.accountId, models: entry.models.filter(isAgentModel) };
    });
    return isAgentProvider(row.provider) ? [{ provider: row.provider, accounts }] : [];
  });
}
