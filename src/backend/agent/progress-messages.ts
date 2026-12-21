import type { AgentProviderId } from "@openbot/contracts/agent-providers";

export const PROGRESS_MESSAGE_TOOL = "send_progress_message";

const OWN_PROGRESS_NOTE_PROVIDERS: ReadonlySet<AgentProviderId> = new Set([
  "codex",
  "claude",
  "pi",
  "inception",
  "deepseek",
  "openrouter",
  "muse",
]);

export function offersProgressMessages(provider: AgentProviderId): boolean {
  return !OWN_PROGRESS_NOTE_PROVIDERS.has(provider);
}
