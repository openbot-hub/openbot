import { randomUUID } from "node:crypto";
import {
  canAdministerServer,
  MASKED_MCP_SECRET,
  type McpAccessLevel,
  type McpKeyValue,
  type McpServerConfig,
  type TeamMemberSummary,
} from "@openbot/contracts/ipc";
import { mcpAccountFragment, mcpAccountUrl } from "@openbot/contracts/mcp-accounts";
import { MCP_MEMBER_ACCESS_CAPABILITY } from "@openbot/contracts/team-protocol/current";
import { sourceText } from "@openbot/i18n/source";
import { mcpOAuthAccountKey, normalizeResource } from "../../backend/mcp-oauth-provider";
import type { TeamApiMcpServerOwners } from "./dependencies";
import { HttpError } from "./http-error";
import { requireAdmin } from "./request-helpers";

export type McpMemberAccess = { memberId: string; owners: TeamApiMcpServerOwners } | null;

export function requireMcpAccess(
  member: TeamMemberSummary,
  capabilities: ReadonlySet<string>,
  owners: TeamApiMcpServerOwners | undefined,
): McpMemberAccess {
  if (canAdministerServer(member.role)) return null;
  if (!owners || !capabilities.has(MCP_MEMBER_ACCESS_CAPABILITY)) requireAdmin(member);
  return owners ? { memberId: member.id, owners } : null;
}

function memberLevel(access: NonNullable<McpMemberAccess>, mcpServerId: string): McpAccessLevel {
  if (access.owners.level) return access.owners.level(mcpServerId, access.memberId);
  return access.owners.addedBy(mcpServerId, access.memberId) ? "manage" : "use";
}

export function requireOwnMcpServer(access: McpMemberAccess, mcpServerId: string): void {
  if (access && memberLevel(access, mcpServerId) !== "manage") throw notYours();
}

export function visibleMcpServers(access: McpMemberAccess, servers: McpServerConfig[]): McpServerConfig[] {
  if (!access) return servers;
  return servers.flatMap((server) => {
    const level = memberLevel(access, server.id);
    if (level === "none") return [];
    return level === "manage" ? [server] : [maskedMcpServer(server)];
  });
}

function maskedMcpServer(server: McpServerConfig): McpServerConfig {
  return { ...server, env: maskedPairs(server.env), headers: maskedPairs(server.headers) };
}

function maskedPairs(pairs: readonly McpKeyValue[]): McpKeyValue[] {
  return pairs.map(({ key, value }) => ({ key, value: value ? MASKED_MCP_SECRET : value }));
}

export function restoreMaskedMcpSecrets(config: McpServerConfig, servers: readonly McpServerConfig[]): McpServerConfig {
  const stored = servers.find((server) => server.id === config.id);
  if (!stored) return config;
  return {
    ...config,
    env: restoredPairs(config.env, stored.env),
    headers: restoredPairs(config.headers, stored.headers),
  };
}

function restoredPairs(sent: readonly McpKeyValue[], stored: readonly McpKeyValue[]): McpKeyValue[] {
  return sent.map((pair) => {
    if (pair.value !== MASKED_MCP_SECRET) return pair;
    const kept = stored.find((candidate) => candidate.key === pair.key);
    return kept ? { key: pair.key, value: kept.value } : pair;
  });
}

export function mcpTestConfig(
  access: McpMemberAccess,
  servers: readonly McpServerConfig[],
  config: McpServerConfig,
): McpServerConfig {
  const stored = servers.find((server) => server.id === config.id);
  if (stored && access && memberLevel(access, stored.id) !== "manage") return stored;
  return restoreMaskedMcpSecrets(config, servers);
}

export function seesMcpServer(access: McpMemberAccess, mcpServerId: string): boolean {
  return !access || memberLevel(access, mcpServerId) !== "none";
}

const googleApps = new Map([
  ["https://gmailmcp.googleapis.com/mcp/v1", "gmail"],
  ["https://calendarmcp.googleapis.com/mcp/v1", "google-calendar"],
]);

// The phone sends the same unqualified catalog entry at relay start and after consent.
// Bind those requests on this host. Never let the caller choose a sibling's account key.
export function memberGoogleDraft(
  access: McpMemberAccess,
  servers: readonly McpServerConfig[],
  config: McpServerConfig,
  phase: "start" | "save",
): McpServerConfig | null {
  const drafts = access?.owners.googleDrafts;
  if (!access || !drafts || config.id || config.transport !== "http" || config.headers.length) return null;
  const name = googleApps.get(config.url);
  if (!name || config.name !== name) return null;
  const now = Date.now();
  for (const [key, draft] of drafts) if (draft.expires <= now) drafts.delete(key);
  const key = JSON.stringify([access.memberId, config.url]);
  if (phase === "start") {
    if (seesMcpAddress(access, servers, config.url)) return null;
    drafts.set(key, { id: randomUUID(), expires: now + 15 * 60_000 });
  }
  const draft = drafts.get(key);
  if (!draft) return null;
  if (phase === "save") drafts.delete(key);
  const url = mcpAccountUrl(config.url, draft.id);
  if (servers.some((row) => row.transport === "http" && signInKey(row.url) === url)) throw notYours();
  return { ...config, name: `${name}-${draft.id.slice(0, 8)}`, url };
}

export function seesMcpAddress(access: McpMemberAccess, servers: readonly McpServerConfig[], url: string): boolean {
  if (!access) return true;
  const address = serverAddress(url);
  // A saved, separately owned account never grants access to the bare Google URL.
  if (googleApps.has(address) && mcpAccountFragment(url)) {
    const matching = servers.filter((row) => row.transport === "http" && signInKey(row.url) === signInKey(url));
    if (matching.length === 1 && matching[0] && access.owners.addedBy(matching[0].id, access.memberId)) return true;
  }
  return !servers.some(
    (server) =>
      server.transport === "http" && serverAddress(server.url) === address && memberLevel(access, server.id) === "none",
  );
}

export function requireVisibleMcpAddress(
  access: McpMemberAccess,
  servers: readonly McpServerConfig[],
  url: string,
): void {
  if (!seesMcpAddress(access, servers, url)) throw notYours();
}

export function requireVisibleMcpTest(
  access: McpMemberAccess,
  servers: readonly McpServerConfig[],
  config: McpServerConfig,
): void {
  if (!access) return;
  if (servers.some((server) => server.id === config.id) && memberLevel(access, config.id) === "none") throw notYours();
  if (config.transport === "http") requireVisibleMcpAddress(access, servers, config.url);
}

export function requireOwnMcpAddress(access: McpMemberAccess, servers: readonly McpServerConfig[], url: string): void {
  if (!access) return;
  const key = signInKey(url);
  for (const server of servers)
    if (server.transport === "http" && signInKey(server.url) === key) requireOwnMcpServer(access, server.id);
}

export function requireOwnMcpSignIn(
  access: McpMemberAccess,
  servers: readonly McpServerConfig[],
  mcpServerId: string,
): void {
  if (!access) return;
  requireOwnMcpServer(access, mcpServerId);
  const row = servers.find((server) => server.id === mcpServerId);
  if (row?.transport === "http") requireOwnMcpAddress(access, servers, row.url);
}

export function mcpSignInSharedWithOthers(
  servers: readonly McpServerConfig[],
  mcpServerId: string,
  owns: (mcpServerId: string) => boolean,
): boolean {
  const row = servers.find((server) => server.id === mcpServerId);
  if (row?.transport !== "http") return false;
  const key = signInKey(row.url);
  return servers.some(
    (server) =>
      server.id !== mcpServerId && server.transport === "http" && signInKey(server.url) === key && !owns(server.id),
  );
}

function signInKey(url: string): string {
  return mcpOAuthAccountKey(url) ?? url;
}

function serverAddress(url: string): string {
  return normalizeResource(url) ?? url;
}

function notYours(): HttpError {
  return new HttpError(403, sourceText("error.team.mcpServerNotYours"));
}
