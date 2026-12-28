import { INPUT_LIMITS } from "../input-limits";
import { AGENT_MEMORY_BANK_ID_LIMIT, AGENT_MEMORY_RECALL_BANK_LIMIT } from "../ipc-agent-memory-source";
import {
  type AdminDecoder,
  adminRoute,
  boolean,
  fields,
  identifier,
  list,
  nullable,
  type OptionalRouteCodec,
  string,
} from "./admin-wire";

export const AGENT_MEMORY_SOURCE_CAPABILITY = "agent-memory-source-v1";
export const AGENT_MEMORY_SOURCE_SELF_HOSTED_CAPABILITY = "agent-memory-source-self-hosted-v1";

export const AGENT_MEMORY_SOURCE_ROUTES = {
  settings: "/v1/admin/agents/memory-source",
  update: "/v1/admin/agents/memory-source/update",
} as const;

const choice = string(64);
const bankId = string(AGENT_MEMORY_BANK_ID_LIMIT);
const recallBankIds = list(bankId, AGENT_MEMORY_RECALL_BANK_LIMIT);
const account = fields(
  { mcpServerId: identifier, name: string(200), signedIn: boolean },
  { selfHosted: boolean, shared: boolean, url: string(INPUT_LIMITS.mcpUrl), bankId, recallBankIds, hasApiKey: boolean },
);
const settings: AdminDecoder = fields(
  { memory: choice, account: nullable(account) },
  { sharedServers: list(account, INPUT_LIMITS.mcpServers) },
);

export const AGENT_MEMORY_SOURCE_CODECS: ReadonlyMap<string, OptionalRouteCodec> = new Map([
  [AGENT_MEMORY_SOURCE_ROUTES.settings, adminRoute(fields({ agentId: identifier }), settings)],
  [
    AGENT_MEMORY_SOURCE_ROUTES.update,
    adminRoute(
      fields({ agentId: identifier, memory: choice }, { mcpServerId: identifier, bankId, recallBankIds }),
      settings,
    ),
  ],
]);
