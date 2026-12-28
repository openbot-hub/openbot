import { ToolSchema } from "@modelcontextprotocol/sdk/types.js";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { z } from "zod";

const CLAUDE_TOOL = ToolSchema.extend({
  inputSchema: z.looseObject({
    type: z.literal("object"),
    properties: z.record(z.string(), z.union([z.boolean(), z.looseObject({})])).optional(),
    required: z.array(z.string()).optional(),
  }),
  outputSchema: z.looseObject({}).optional(),
});

export function claudeAcceptsMcpTool(tool: unknown, nullMeansUnset: boolean): boolean {
  return CLAUDE_TOOL.safeParse(nullMeansUnset && isDynamicRecord(tool) ? withUnsetNulls(tool) : tool).success;
}

function withUnsetNulls(tool: DynamicRecord): DynamicRecord {
  return withoutNulls({
    ...tool,
    inputSchema: withoutNulls(tool.inputSchema),
    annotations: withoutNulls(tool.annotations),
    execution: withoutNulls(tool.execution),
    icons: Array.isArray(tool.icons) ? tool.icons.map(withoutNulls) : tool.icons,
  });
}

function withoutNulls<T>(value: T): T | DynamicRecord {
  return isDynamicRecord(value)
    ? Object.fromEntries(Object.entries(value).filter(([, field]) => field !== null))
    : value;
}

const LOOPBACK_HOST = "127.0.0.1";
const PROXY_VARIABLES = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"];

export function claudeLoopbackBypass(value: (name: string) => string | undefined): Record<string, string> {
  const either = (name: string) => value(name.toLowerCase())?.trim() || value(name)?.trim();
  if (!PROXY_VARIABLES.some(either)) return {};
  const hosts =
    either("NO_PROXY")
      ?.split(/[\s,]+/u)
      .filter(Boolean) ?? [];
  if (hosts.includes("*")) return {};
  const direct = [...new Set([...hosts, LOOPBACK_HOST])].join(",");
  return { no_proxy: direct, NO_PROXY: direct };
}
