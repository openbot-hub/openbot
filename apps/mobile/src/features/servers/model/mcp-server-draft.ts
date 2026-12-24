import { type McpServerConfig, mcpConfigErrors, normalizeMcpConfig } from "@openbot/contracts/ipc";
import { isMcpInstallRequest } from "@openbot/contracts/mcp-install-links";
import {
  editableOneDriveFolders,
  isOneDriveFoldersHeader,
  isOneDriveMcpUrl,
  type OneDriveFolderList,
  oneDriveFolderList,
  withOneDriveFolders,
} from "@openbot/contracts/onedrive-mcp";

export type McpServerDraft = Omit<McpServerConfig, "id" | "enabled"> & { oneDriveFolders: string[] | null };

export function mcpServerDraft(config: McpServerConfig | undefined): McpServerDraft {
  const oneDriveFolders = config ? editableOneDriveFolders(config.url, config.headers) : null;
  return {
    name: config?.name ?? "",
    transport: config?.transport ?? "stdio",
    command: config?.command ?? "",
    args: [...(config?.args ?? [])],
    env: config?.env.map((pair) => ({ ...pair })) ?? [],
    envPassthrough: [...(config?.envPassthrough ?? [])],
    workingDirectory: config?.workingDirectory ?? "",
    url: config?.url ?? "",
    headers:
      config?.headers
        .filter((pair) => !oneDriveFolders || !isOneDriveFoldersHeader(pair.key))
        .map((pair) => ({ ...pair })) ?? [],
    oneDriveFolders,
  };
}

export function mcpServerInstallDraft(name: string | undefined, url: string | undefined): McpServerDraft | null {
  if (typeof name !== "string" || typeof url !== "string") return null;
  const server = { name: name.trim(), url: url.trim() };
  if (!isMcpInstallRequest({ status: "ready", server })) return null;
  return { ...mcpServerDraft(undefined), transport: "http", ...server };
}

export function mcpServerDraftFolders(draft: McpServerDraft): OneDriveFolderList | null {
  return draft.oneDriveFolders && isOneDriveMcpUrl(draft.url)
    ? oneDriveFolderList(draft.oneDriveFolders.join("\n"))
    : null;
}

export function mcpServerConfig(draft: McpServerDraft, id: string, enabled: boolean): McpServerConfig {
  const { oneDriveFolders: _oneDriveFolders, ...server } = draft;
  const folders = mcpServerDraftFolders(draft)?.folders;
  const headers = folders ? withOneDriveFolders(server.headers, folders) : server.headers;
  return normalizeMcpConfig({ ...server, headers, id, enabled });
}

export function mcpServerDraftChanged(draft: McpServerDraft, saved: McpServerConfig | undefined): boolean {
  if (mcpServerDraftFolders(draft)?.invalid) return true;
  const config = mcpServerConfig(draft, saved?.id ?? "", saved?.enabled ?? true);
  if (!saved) return JSON.stringify(config) !== JSON.stringify(mcpServerConfig(mcpServerDraft(undefined), "", true));
  return JSON.stringify(config) !== JSON.stringify(mcpServerConfig(mcpServerDraft(saved), saved.id, saved.enabled));
}

export function mcpServerDraftErrors(config: McpServerConfig): {
  name: boolean;
  command: boolean;
  url: boolean;
  headers: string | null;
} {
  const errors = mcpConfigErrors(config);
  return {
    name: Boolean(errors.name),
    command: Boolean(errors.command),
    url: Boolean(errors.url),
    headers: errors.headers ?? null,
  };
}

export function mcpServerDetail(config: McpServerConfig): string {
  return config.transport === "http" ? config.url : [config.command, ...config.args].join(" ");
}
