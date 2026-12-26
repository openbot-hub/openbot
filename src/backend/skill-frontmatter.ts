import { SKILL_DESCRIPTION_MAX_LENGTH } from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { parse as parseYaml } from "yaml";

export type SkillFrontmatterProblem =
  | "frontmatterMissing"
  | "frontmatterInvalid"
  | "descriptionLength"
  | "nameMismatch";

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/u;

const PLAIN_VALUE_LINE = /^(\s*(?:-\s+)?[\w-]+:\s+)(\S.*)$/u;

function parseMetadata(frontmatter: string): DynamicRecord | null {
  try {
    const metadata = parseYaml(frontmatter);
    return isDynamicRecord(metadata) ? metadata : null;
  } catch {
    return null;
  }
}

function withQuotedValues(frontmatter: string, nested: boolean): string {
  return frontmatter
    .split(/\r?\n/u)
    .map((line) => {
      const [, key, value] = PLAIN_VALUE_LINE.exec(line) ?? [];
      if (key === undefined || value === undefined || (!nested && /^\s/u.test(line))) return line;
      return parseMetadata(`value: ${value}`) ? line : `${key}${JSON.stringify(value.trim())}`;
    })
    .join("\n");
}

export function lenientSkillMetadata(text: string): DynamicRecord | null {
  const frontmatter = FRONTMATTER.exec(text)?.[1];
  if (frontmatter === undefined) return null;
  return (
    parseMetadata(frontmatter) ??
    parseMetadata(withQuotedValues(frontmatter, false)) ??
    parseMetadata(withQuotedValues(frontmatter, true))
  );
}

export function readSkillFrontmatter(
  text: string,
  slug: string,
): { description: string; problem?: undefined } | { description?: string; problem: SkillFrontmatterProblem } {
  const frontmatter = FRONTMATTER.exec(text)?.[1];
  if (frontmatter === undefined) return { problem: "frontmatterMissing" };
  const metadata = parseMetadata(frontmatter);
  if (!metadata) return { problem: "frontmatterInvalid" };
  const description = isString(metadata.description) ? metadata.description.trim() : "";
  if (!description || description.length > SKILL_DESCRIPTION_MAX_LENGTH) return { problem: "descriptionLength" };
  if (metadata.name !== slug) return { description, problem: "nameMismatch" };
  return { description };
}
