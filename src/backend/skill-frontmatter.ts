import { SKILL_DESCRIPTION_MAX_LENGTH } from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { parse as parseYaml } from "yaml";

export type SkillFrontmatterProblem =
  | "frontmatterMissing"
  | "frontmatterInvalid"
  | "descriptionLength"
  | "nameMismatch";

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u;

export function skillMetadata(text: string): DynamicRecord | null {
  const frontmatter = FRONTMATTER.exec(text)?.[1];
  if (frontmatter === undefined) return null;
  try {
    const metadata = parseYaml(frontmatter);
    return isDynamicRecord(metadata) ? metadata : null;
  } catch {
    return null;
  }
}

export function readSkillFrontmatter(
  text: string,
  slug: string,
): { description: string; problem?: undefined } | { description?: string; problem: SkillFrontmatterProblem } {
  if (!FRONTMATTER.test(text)) return { problem: "frontmatterMissing" };
  const metadata = skillMetadata(text);
  if (!metadata) return { problem: "frontmatterInvalid" };
  const description = isString(metadata.description) ? metadata.description.trim() : "";
  if (!description || description.length > SKILL_DESCRIPTION_MAX_LENGTH) return { problem: "descriptionLength" };
  if (metadata.name !== slug) return { description, problem: "nameMismatch" };
  return { description };
}
