import { type DynamicRecord, isBoolean, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";

export interface ToolListRepair {
  tools: unknown[];
  repaired: string[];
  dropped: string[];
}

type ToolRepair = { kind: "kept"; tool: unknown } | { kind: "repaired"; tool: DynamicRecord } | { kind: "dropped" };

export function repairToolList(tools: readonly unknown[]): ToolListRepair {
  const repair: ToolListRepair = { tools: [], repaired: [], dropped: [] };
  for (const tool of tools) {
    const outcome = repairTool(tool);
    const name = isDynamicRecord(tool) && isString(tool.name) ? tool.name.slice(0, 128) : "";
    if (outcome.kind === "dropped") repair.dropped.push(name);
    else repair.tools.push(outcome.tool);
    if (outcome.kind === "repaired") repair.repaired.push(name);
  }
  return repair;
}

export function repairToolListMessage(message: DynamicRecord): DynamicRecord {
  const { result } = message;
  if (!isDynamicRecord(result) || !Array.isArray(result.tools)) return message;
  const repair = repairToolList(result.tools);
  if (repair.repaired.length === 0 && repair.dropped.length === 0) return message;
  return { ...message, result: { ...result, tools: repair.tools } };
}

const ANNOTATION_HINTS = new Set(["readOnlyHint", "destructiveHint", "idempotentHint", "openWorldHint"]);
const TASK_SUPPORT = new Set(["forbidden", "optional", "required"]);

function repairTool(tool: unknown): ToolRepair {
  if (!isDynamicRecord(tool) || !isString(tool.name) || tool.name === "") return { kind: "dropped" };
  const inputSchema = repairedInputSchema(tool.inputSchema);
  if (inputSchema === null) return { kind: "dropped" };
  const fields = validFields(tool);
  if (inputSchema === tool.inputSchema && fields === tool) return { kind: "kept", tool };
  return { kind: "repaired", tool: { ...fields, inputSchema } };
}

function repairedInputSchema(schema: unknown): DynamicRecord | null {
  if (!isDynamicRecord(schema) || (schema.type !== undefined && schema.type !== "object")) return null;
  const { type, properties, required, ...rest } = schema;
  const keptProperties = isDynamicRecord(properties) ? validProperties(properties) : undefined;
  const keepsRequired = required === undefined || (Array.isArray(required) && required.every(isString));
  if (type === "object" && keptProperties === properties && keepsRequired) return schema;
  return {
    type: "object",
    ...rest,
    ...(keptProperties !== undefined ? { properties: keptProperties } : {}),
    ...(required !== undefined && keepsRequired ? { required } : {}),
  };
}

function validProperties(properties: DynamicRecord): DynamicRecord {
  const entries = Object.entries(properties);
  if (entries.every(([, value]) => isDynamicRecord(value) || isBoolean(value))) return properties;
  return Object.fromEntries(
    entries.map(([key, value]) => [key, isDynamicRecord(value) || isBoolean(value) ? value : {}]),
  );
}

function validFields(tool: DynamicRecord): DynamicRecord {
  const annotations = isDynamicRecord(tool.annotations) ? validEntries(tool.annotations, validAnnotation) : undefined;
  const fields = validEntries(tool, validField);
  if (annotations === undefined || annotations === tool.annotations) return fields;
  return { ...fields, annotations };
}

function validEntries(record: DynamicRecord, valid: (key: string, value: unknown) => boolean): DynamicRecord {
  const entries = Object.entries(record);
  const kept = entries.filter(([key, value]) => valid(key, value));
  return kept.length === entries.length ? record : Object.fromEntries(kept);
}

function validField(key: string, value: unknown): boolean {
  if (key === "description" || key === "title") return isString(value);
  if (key === "_meta" || key === "annotations" || key === "outputSchema") return isDynamicRecord(value);
  if (key === "icons") return Array.isArray(value) && value.every(validIcon);
  if (key === "execution")
    return (
      isDynamicRecord(value) &&
      (value.taskSupport === undefined || (isString(value.taskSupport) && TASK_SUPPORT.has(value.taskSupport)))
    );
  return true;
}

function validIcon(icon: unknown): boolean {
  if (!isDynamicRecord(icon) || !isString(icon.src)) return false;
  const { mimeType, sizes, theme } = icon;
  return (
    (mimeType === undefined || isString(mimeType)) &&
    (sizes === undefined || (Array.isArray(sizes) && sizes.every(isString))) &&
    (theme === undefined || theme === "light" || theme === "dark")
  );
}

function validAnnotation(key: string, value: unknown): boolean {
  if (key === "title") return isString(value);
  return !ANNOTATION_HINTS.has(key) || isBoolean(value);
}
