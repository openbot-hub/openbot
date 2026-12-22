import { INPUT_LIMITS } from "../input-limits";
import { type DynamicRecord, isString } from "../runtime-values";

export const AGENT_FIRST_REQUEST_CAPABILITY = "agent-first-request-v1";

export interface AgentFirstRequest {
  firstRequest: true;
  attachmentDraftIds?: string[];
}

export function agentFirstRequest(value: DynamicRecord): AgentFirstRequest | undefined {
  const { firstRequest, attachmentDraftIds } = value;
  if (firstRequest !== undefined && firstRequest !== true) throw new Error("Invalid first request flag.");
  if (attachmentDraftIds === undefined) return firstRequest ? { firstRequest } : undefined;
  if (
    !firstRequest ||
    !Array.isArray(attachmentDraftIds) ||
    attachmentDraftIds.length > INPUT_LIMITS.attachments ||
    !attachmentDraftIds.every((id) => isString(id) && !!id && id.length <= INPUT_LIMITS.identifier) ||
    new Set(attachmentDraftIds).size !== attachmentDraftIds.length
  )
    throw new Error("Invalid first request files.");
  return { firstRequest, attachmentDraftIds };
}
