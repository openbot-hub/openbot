import { SKILL_DESCRIPTION_MAX_LENGTH } from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { parse as parseYaml } from "yaml";

export type SkillFrontmatterProblem =
  | "frontmatterMissing"
  | "frontmatterInvalid"
  | "descriptionLength"
  | "nameMismatch";

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u;

export function readSkillFrontmatter(
  text: string,
  slug: string,
): { description: string; problem?: undefined } | { description?: string; problem: SkillFrontmatterProblem } {
  const frontmatter = FRONTMATTER.exec(text)?.[1];
  if (frontmatter === undefined) return { problem: "frontmatterMissing" };
  let metadata: unknown;
  try {
    metadata = parseYaml(frontmatter);
  } catch {
    return { problem: "frontmatterInvalid" };
  }
  if (!isDynamicRecord(metadata)) return { problem: "frontmatterInvalid" };
  const description = isString(metadata.description) ? metadata.description.trim() : "";
  if (!description || description.length > SKILL_DESCRIPTION_MAX_LENGTH) return { problem: "descriptionLength" };
  if (metadata.name !== slug) return { description, problem: "nameMismatch" };
  return { description };
}

function parseMetadata(yaml: string): DynamicRecord | null {
  try {
    const metadata = parseYaml(yaml);
    return isDynamicRecord(metadata) ? metadata : null;
  } catch {
    return null;
  }
}

export function lenientSkillMetadata(text: string): DynamicRecord | null {
  const frontmatter = FRONTMATTER.exec(text)?.[1] ?? "";
  const quoteInvalid = (line: string, key: string, value: string) =>
    parseMetadata(`value: ${value}`) ? line : `${key}${JSON.stringify(value.trim())}`;
  return (
    parseMetadata(frontmatter) ??
    parseMetadata(frontmatter.replace(/^([\w-]+:[ \t]+)(\S.*)$/gmu, quoteInvalid)) ??
    parseMetadata(frontmatter.replace(/^([ \t]*(?:-[ \t]+)?[\w-]+:[ \t]+)(\S.*)$/gmu, quoteInvalid))
  );
}
