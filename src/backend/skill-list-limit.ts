import type { InstalledSkill } from "@openbot/contracts/ipc";

export function firstSkills<Skill extends InstalledSkill>(skills: readonly Skill[], rows: number): Skill[] {
  if (skills.length <= rows) return [...skills];
  const kept = new Set(mostUsefulFirst(skills).slice(0, rows));
  return skills.filter((skill) => kept.has(skill));
}

export function skillsWithinBytes(skills: readonly InstalledSkill[], bytes: number): InstalledSkill[] {
  if (listedBytes(skills) <= bytes) return [...skills];
  const kept = new Map<InstalledSkill, InstalledSkill>();
  let used = 2;
  for (const skill of mostUsefulFirst(skills)) {
    const { description: _description, ...named } = skill;
    const size = listedBytes(named) + 1;
    if (used + size > bytes) break;
    used += size;
    kept.set(skill, named);
  }
  for (const [skill, named] of kept) {
    const size = listedBytes(skill) - listedBytes(named);
    if (used + size > bytes) break;
    used += size;
    kept.set(skill, skill);
  }
  return skills.flatMap((skill) => kept.get(skill) ?? []);
}

function listedBytes(value: InstalledSkill | readonly InstalledSkill[]): number {
  return Buffer.byteLength(JSON.stringify(value));
}

function mostUsefulFirst<Skill extends InstalledSkill>(skills: readonly Skill[]): Skill[] {
  const inFolders = skills.filter((skill) => skill.origin === "workspace");
  return [
    ...skills.filter((skill) => skill.origin !== "workspace"),
    ...inFolders.filter((skill) => skill.problem === undefined),
    ...inFolders.filter((skill) => skill.problem !== undefined),
  ];
}
