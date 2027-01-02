import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";

export class StructuredOutputError extends Error {}

export function extractJsonObject(response: string): DynamicRecord {
  const unfenced = response
    .trim()
    .replace(/^```(?:json)?\s*/u, "")
    .replace(/\s*```$/u, "")
    .trim();
  const whole = parsedRecord(unfenced);
  if (whole) return whole;
  let firstEmpty: DynamicRecord | null = null;
  for (let start = unfenced.indexOf("{"); start >= 0; start = unfenced.indexOf("{", start + 1)) {
    const candidate = balancedObject(unfenced, start);
    if (candidate === null && start === 0) break;
    const parsed = candidate === null ? null : parsedRecord(candidate);
    if (parsed && (start === 0 || Object.keys(parsed).length > 0)) return parsed;
    firstEmpty ??= parsed;
  }
  if (firstEmpty) return firstEmpty;
  throw new StructuredOutputError("The provider returned no JSON object.");
}

function parsedRecord(candidate: string): DynamicRecord | null {
  try {
    const parsed = JSON.parse(candidate);
    return isDynamicRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function balancedObject(value: string, start: number): string | null {
  let depth = 0;
  let inString = false;
  let escaped = false;
  for (let index = start; index < value.length; index += 1) {
    const character = value[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === '"') inString = false;
      continue;
    }
    if (character === '"') inString = true;
    else if (character === "{") depth += 1;
    else if (character === "}") {
      depth -= 1;
      if (depth === 0) return value.slice(start, index + 1);
    }
  }
  return null;
}

const SCHEMA_BOUND_KEYWORDS = new Set([
  "minLength",
  "maxLength",
  "minItems",
  "maxItems",
  "minimum",
  "maximum",
  "exclusiveMinimum",
  "exclusiveMaximum",
  "multipleOf",
]);
const SCHEMA_NAME_CONTAINERS = new Set(["properties", "$defs", "definitions"]);

function portableRecord(record: DynamicRecord, preserveKeys: boolean): DynamicRecord {
  const entries: [string, unknown][] = [];
  for (const [key, value] of Object.entries(record)) {
    if (!preserveKeys && SCHEMA_BOUND_KEYWORDS.has(key)) continue;
    const childPreserve = !preserveKeys && SCHEMA_NAME_CONTAINERS.has(key);
    if (isDynamicRecord(value)) entries.push([key, portableRecord(value, childPreserve)]);
    else if (Array.isArray(value)) entries.push([key, portableArray(value)]);
    else entries.push([key, value]);
  }
  return Object.fromEntries(entries);
}

function portableArray(items: readonly unknown[]): unknown[] {
  return items.map((item) =>
    isDynamicRecord(item) ? portableRecord(item, false) : Array.isArray(item) ? portableArray(item) : item,
  );
}

export function portableOutputSchema(schema: DynamicRecord): DynamicRecord {
  return portableRecord(schema, false);
}

export function isStrictOutputSchema(schema: unknown): boolean {
  if (Array.isArray(schema)) return schema.every(isStrictOutputSchema);
  if (!isDynamicRecord(schema)) return true;
  if (isDynamicRecord(schema.properties)) {
    if (schema.additionalProperties !== false) return false;
    const required = Array.isArray(schema.required) ? schema.required : null;
    if (!required) return false;
    for (const key of Object.keys(schema.properties)) if (!required.includes(key)) return false;
    if (!Object.values(schema.properties).every(isStrictOutputSchema)) return false;
  }
  for (const key of ["anyOf", "oneOf", "allOf"] as const) {
    const branches = schema[key];
    if (Array.isArray(branches) && !branches.every(isStrictOutputSchema)) return false;
  }
  if (isDynamicRecord(schema.items) && !isStrictOutputSchema(schema.items)) return false;
  for (const key of ["$defs", "definitions"] as const) {
    const defs = schema[key];
    if (isDynamicRecord(defs) && !Object.values(defs).every(isStrictOutputSchema)) return false;
  }
  return true;
}
