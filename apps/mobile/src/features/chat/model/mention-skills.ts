import { type InstalledSkill, isHomeSkillId } from "@openbot/contracts/ipc";

const MENTION_ROWS = 8;

export interface MentionSkill {
  kind: "skill" | "mcp";
  id: string;
  name: string;
  description: string;
}

export function mentionSkillsFrom(
  skills: readonly InstalledSkill[],
  apps: readonly { id: string; name: string; enabled: boolean }[],
): MentionSkill[] {
  return [
    ...skills
      .filter((skill) => skill.enabled !== false && skill.state !== "needs-repair" && skill.problem === undefined)
      .map((skill) => ({
        kind: "skill" as const,
        id: skill.skillId,
        name: skill.name,
        description: skill.description ?? "",
      })),
    ...apps
      .filter((app) => app.enabled)
      .map((app) => ({ kind: "mcp" as const, id: app.id, name: app.name, description: "" })),
  ];
}

function matchRank(skill: MentionSkill, query: string): number | null {
  if (!query) return 0;
  const name = skill.name.toLocaleLowerCase();
  if (name === query) return 0;
  if (name.startsWith(query)) return 1;
  if (name.split(/[\s\-_]+/u).some((word) => word.startsWith(query))) return 2;
  if (name.includes(query)) return 3;
  return `${name} ${skill.description.toLocaleLowerCase()}`.includes(query) ? 4 : null;
}

export function suggestMentionSkills(skills: readonly MentionSkill[], query: string): MentionSkill[] {
  const text = query.trim();
  const ranked = skills
    .flatMap((skill) => {
      const rank = matchRank(skill, text);
      return rank === null ? [] : [{ skill, rank, home: isHomeSkillId(skill.id) ? 1 : 0 }];
    })
    .sort((left, right) => left.rank - right.rank || left.home - right.home)
    .map(({ skill }) => skill);
  const rows = (kind: MentionSkill["kind"]) => ranked.filter((skill) => skill.kind === kind).slice(0, MENTION_ROWS);
  return [...rows("skill"), ...rows("mcp")];
}
