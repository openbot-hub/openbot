import { isDynamicRecord } from "../runtime-values";
import { identifier } from "./admin-wire";
import { GLIDE_CAPABILITY } from "./screen-assistant-v1";

export const AGENT_WAITS_EVENTS_CAPABILITY = "agent-waits-events-v1";

export function hostSendsAgentWaitsEvents(capabilities: readonly string[] | undefined): boolean {
  return (
    capabilities?.includes(AGENT_WAITS_EVENTS_CAPABILITY) === true || capabilities?.includes(GLIDE_CAPABILITY) === true
  );
}

export type AgentWaitsInvalidatedEvent = { type: "waits-invalidated"; agentId: string };

export function agentWaitsInvalidatedEvent(value: unknown): AgentWaitsInvalidatedEvent | null {
  if (!isDynamicRecord(value) || value.type !== "waits-invalidated") return null;
  const agentId = identifier(value.agentId);
  if (typeof agentId !== "string") throw new Error("Invalid agent waits event.");
  return { type: "waits-invalidated", agentId };
}
