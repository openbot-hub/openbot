import { type DynamicRecord, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";

const EFFORT_METHODS: ReadonlySet<string> = new Set(["thread/start", "thread/resume", "turn/start"]);

const effortsByHome = new Map<string, Map<string, string>>();

export function noteListedEffort(home: string, model: string, item: DynamicRecord): void {
  const efforts = effortsByHome.get(home) ?? new Map<string, string>();
  effortsByHome.set(home, efforts);
  const levels = item.supportedReasoningEfforts;
  if (Array.isArray(levels) && levels.length === 0 && isString(item.defaultReasoningEffort))
    efforts.set(model, item.defaultReasoningEffort);
  else efforts.delete(model);
}

export function withFixedEffort<Params>(home: () => string, method: string, params: Params): Params | DynamicRecord {
  if (!EFFORT_METHODS.has(method) || !isDynamicRecord(params) || !isString(params.model)) return params;
  const effort = effortsByHome.get(home())?.get(params.model);
  if (effort === undefined) return params;
  return {
    ...params,
    ...(isString(params.effort) ? { effort } : {}),
    ...(isDynamicRecord(params.config) && isString(params.config.model_reasoning_effort)
      ? { config: { ...params.config, model_reasoning_effort: effort } }
      : {}),
  };
}
