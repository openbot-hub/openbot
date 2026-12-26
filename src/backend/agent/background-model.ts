import {
  AGENT_REASONING_EFFORTS,
  type AgentModelId,
  type AgentModelOption,
  type AgentSummary,
  defaultProviderModel,
  isReasoningEffort,
} from "@openbot/contracts/ipc";
import type { AgentProvider } from "../agent-client";
import { lightModel } from "./model-choice";
import { inputPrice } from "./usage-pricing";

const CHECK_MODELS: Partial<Record<AgentProvider, AgentModelId>> = {
  antigravity: "gemini-4-hydrogen",
};

const ORCHESTRATOR_MODEL_PREFIX = "gemini-pro-orchestrator";

function costsLess(provider: AgentProvider, candidate: AgentModelId, current: AgentModelId): boolean {
  const candidatePrice = inputPrice(provider, candidate);
  const currentPrice = inputPrice(provider, current);
  return candidatePrice !== null && currentPrice !== null && candidatePrice < currentPrice;
}

export function backgroundModel(agent: AgentSummary, models: readonly AgentModelOption[]): AgentModelOption | null {
  const listed = (id: string) => models.find((model) => model.provider === agent.provider && model.id === id);
  const own = listed(agent.model);
  if (!own) return null;
  const smaller = lightModel(agent.provider, models) ?? listed(defaultProviderModel(agent.provider));
  if (!smaller || smaller.id === own.id) return own;
  return costsLess(agent.provider, smaller.id, own.id) ? smaller : own;
}

export function checkModel(agent: AgentSummary, models: readonly AgentModelOption[]): AgentModelOption | null {
  const usual = backgroundModel(agent, models);
  const id = CHECK_MODELS[agent.provider];
  const tested = models.find((model) => model.provider === agent.provider && model.id === id);
  return usual && tested && costsLess(agent.provider, tested.id, usual.id) ? tested : usual;
}

export function followUpCheckModel(agent: AgentSummary, models: readonly AgentModelOption[]): AgentModelOption | null {
  const usual = backgroundModel(agent, models);
  if (!usual || agent.provider !== "antigravity" || !agent.model.startsWith(ORCHESTRATOR_MODEL_PREFIX)) return usual;
  const standard = models.find(
    ({ provider, id }) => provider === agent.provider && id === defaultProviderModel(agent.provider),
  );
  return standard?.supportedReasoningEfforts.includes("low") ? standard : usual;
}

export function withBackgroundEffort(
  model: AgentModelOption,
  minimum: "none" | "minimal" = "minimal",
): AgentModelOption {
  if (model.reasoningEffortConfigurable === false) return model;
  const effort = AGENT_REASONING_EFFORTS.find(
    (candidate) => (candidate !== "none" || minimum === "none") && model.supportedReasoningEfforts.includes(candidate),
  );
  return effort ? { ...model, defaultReasoningEffort: effort } : model;
}

/**
 * 專為 Ultrafast Text Helper 挑選推理強度：若有明確指定且模型支援則沿用，
 * 否則依 AGENT_REASONING_EFFORTS 順序挑最低檔（none → minimal → low → ...）以降低延遲。
 */
export function withUltrafastTextEffort(model: AgentModelOption, requested?: string | null): AgentModelOption {
  if (model.reasoningEffortConfigurable === false) return model;
  if (
    requested !== undefined &&
    requested !== null &&
    isReasoningEffort(requested) &&
    model.supportedReasoningEfforts.includes(requested)
  ) {
    return { ...model, defaultReasoningEffort: requested };
  }
  const effort = AGENT_REASONING_EFFORTS.find((candidate) => model.supportedReasoningEfforts.includes(candidate));
  return effort ? { ...model, defaultReasoningEffort: effort } : model;
}
