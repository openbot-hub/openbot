export type OpenAgentFile = (
  kind: "shared" | "workspace",
  agentId: string | undefined,
  path: string,
  asWritten?: string,
) => void;

type OpenFilePath = (path: string, asWritten?: string) => void;

export interface AgentFileActions {
  onOpenSharedFile?: OpenFilePath | undefined;
  onOpenWorkspaceFile?: OpenFilePath | undefined;
}

export function agentFileActions(open: OpenAgentFile | undefined, agentId: string | undefined): AgentFileActions {
  if (!open) return {};
  return {
    onOpenSharedFile: (path, asWritten) => open("shared", agentId, path, asWritten),
    onOpenWorkspaceFile: agentId ? (path, asWritten) => open("workspace", agentId, path, asWritten) : undefined,
  };
}
