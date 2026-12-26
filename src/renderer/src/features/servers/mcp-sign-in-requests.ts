interface McpSignInRequest {
  mcpServerId: string;
  onNotNeeded: () => void;
}

let latest: McpSignInRequest | null = null;

export function trackMcpSignInRequest(mcpServerId: string, onNotNeeded: () => void): void {
  latest = { mcpServerId, onNotNeeded };
}

export function reportMcpSignInNotNeeded(mcpServerId: string): void {
  if (latest?.mcpServerId !== mcpServerId) return;
  const { onNotNeeded } = latest;
  latest = null;
  onNotNeeded();
}
