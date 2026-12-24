import { decodeHostNewAgentSkills, type HostNewAgentSkills } from "@openbot/contracts/ipc";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { PreferenceStore } from "./preference-file";

export type NewAgentSkillsStore = PreferenceStore<HostNewAgentSkills>;

export function createNewAgentSkillsStore(path: string): NewAgentSkillsStore {
  return new PreferenceStore({
    path,
    defaultValue: { skillIds: [] },
    decode: (parsed) => (isDynamicRecord(parsed) && parsed.version === 1 ? decodeHostNewAgentSkills(parsed) : null),
  });
}
