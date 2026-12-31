import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { PreferenceStore } from "./preference-file";

export type RoutineMonitoringPreferenceStore = PreferenceStore<{ agentIds: string[] }>;

export function createRoutineMonitoringPreferenceStore(path: string): RoutineMonitoringPreferenceStore {
  return new PreferenceStore({
    path,
    defaultValue: { agentIds: [] },
    decode: (parsed) =>
      isDynamicRecord(parsed) &&
      parsed.version === 1 &&
      Array.isArray(parsed.agentIds) &&
      parsed.agentIds.every(isString)
        ? { agentIds: parsed.agentIds }
        : null,
  });
}

export function setAgentMonitored(store: RoutineMonitoringPreferenceStore, agentId: string, monitored: boolean) {
  return store.update(({ agentIds }) => {
    const others = agentIds.filter((id) => id !== agentId);
    return { agentIds: monitored ? [...others, agentId] : others };
  });
}
