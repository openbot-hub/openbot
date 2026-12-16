import type { AgentProviderId } from "@openbot/contracts/agent-providers";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { z } from "zod";
import { BROWSER_DYNAMIC_TOOLS, BROWSER_TOOL_DEFINITIONS, OPENBOT_BROWSER_NAMESPACE } from "../browser-tools";
import type { DynamicToolNamespace } from "../local-mcp-bridge";
import type { ListedMcpTool } from "../mcp-probe";
import { MISSING_KEY_FOLDER_RULE } from "../missing-key-folder-rule";
import { OPENBOT_DYNAMIC_TOOLS, OPENBOT_TOOL_DEFINITIONS } from "../openbot-tools";
import {
  callArgumentAliasKey,
  calledToolName,
  type DynamicToolCallParams,
  isRecord,
  qualifiedToolName,
} from "../protocol";
import { advertisedJsonSchema } from "./advertised-json-schema";
import { ROUTINE_NO_UPDATE_TOOL, ROUTINE_REPORT_FAILURE_TOOL } from "./routine-quiet-runs";
import { nullStructuredItemPaths, withSchemaTypes } from "./schema-typed-arguments";
import { DOWNLOAD_FILE_TOOL } from "./sound-files";
import { toolGuidance } from "./tool-guidance";

export const BUILTIN_TOOL_CATALOG = [OPENBOT_DYNAMIC_TOOLS, ...BROWSER_DYNAMIC_TOOLS].flatMap((namespace) =>
  namespace.tools.map((tool) => ({
    namespace: namespace.name,
    tool: tool.name,
    name: `${namespace.name}.${tool.name}`,
    description: tool.description,
    inputSchema: tool.inputSchema,
  })),
);

const DIRECT_NAMES = new Set([
  "ask_user",
  "attach_files_to_response",
  "start_task",
  "message_task",
  "search_memories",
  "routine_no_update",
  "remember",
  "react_to_user_message",
]);
const OPENCODE_DIRECT_NAMES: ReadonlySet<string> = new Set([...DIRECT_NAMES, "list_agents", "send_message"]);

const BROWSER_SCRIPT_TOOL = requireTool(`${OPENBOT_BROWSER_NAMESPACE}.run_script`);
const LEGACY_BROWSER_ACT_DEFINITION = BROWSER_TOOL_DEFINITIONS.find((definition) => definition.name === "act");
const LEGACY_FALLBACK_CATALOG: readonly (typeof BUILTIN_TOOL_CATALOG)[number][] = LEGACY_BROWSER_ACT_DEFINITION
  ? [
      {
        namespace: OPENBOT_BROWSER_NAMESPACE,
        tool: LEGACY_BROWSER_ACT_DEFINITION.name,
        name: `${OPENBOT_BROWSER_NAMESPACE}.${LEGACY_BROWSER_ACT_DEFINITION.name}`,
        description: LEGACY_BROWSER_ACT_DEFINITION.description,
        inputSchema: advertisedJsonSchema(LEGACY_BROWSER_ACT_DEFINITION.schema),
      },
    ]
  : [];

const DIRECT_BROWSER_NAMES: ReadonlySet<string> = new Set(["list_logins"]);

export const DIRECT_BROWSER_TOOL_DEFINITIONS = BROWSER_TOOL_DEFINITIONS.filter((definition) =>
  DIRECT_BROWSER_NAMES.has(definition.name),
);

const DIRECT_BROWSER_DYNAMIC_TOOLS = BROWSER_DYNAMIC_TOOLS.map((namespace) => ({
  ...namespace,
  description: "Private browser.",
  tools: namespace.tools.filter((tool) => DIRECT_BROWSER_NAMES.has(tool.name)),
}));

const OWN_WEB_SEARCH_PROVIDERS: ReadonlySet<AgentProviderId> = new Set([
  "codex",
  "claude",
  "grok",
  "opencode",
  "antigravity",
  "cursor",
  "cline",
  "muse",
  "hermes",
  "kimi",
  "devin",
  "copilot",
  "mistral",
]);
const OWN_WEB_SEARCH_CATALOG = BUILTIN_TOOL_CATALOG.filter(
  (tool) => tool.name !== `${OPENBOT_DYNAMIC_TOOLS.name}.web_search`,
);

const terminalId = z.number().int().nonnegative();
export const commandWaitInput = z.union([
  z.strictObject({ new_commands: z.number().int().min(1).max(64) }),
  z.strictObject({ session_id: terminalId }),
  z.strictObject({ session_ids: z.array(terminalId).min(1).max(64) }),
]);
const CODEX_CATALOG = [
  ...OWN_WEB_SEARCH_CATALOG,
  {
    namespace: "openbot",
    tool: "wait_for_command",
    name: "openbot.wait_for_command",
    description:
      "Wait for all commands, a message or 10 minutes (still_running). In the same response as exec_command, set new_commands to the number started. Otherwise use session_id or session_ids. Use write_stdin only for check_output.",
    inputSchema: advertisedJsonSchema(commandWaitInput),
  },
  {
    namespace: "openbot",
    tool: DOWNLOAD_FILE_TOOL.name,
    name: `openbot.${DOWNLOAD_FILE_TOOL.name}`,
    description: DOWNLOAD_FILE_TOOL.description,
    inputSchema: advertisedJsonSchema(z.strictObject(DOWNLOAD_FILE_TOOL.shape)),
  },
];

function catalogFor(provider: AgentProviderId) {
  if (provider === "codex") return CODEX_CATALOG;
  return OWN_WEB_SEARCH_PROVIDERS.has(provider) ? OWN_WEB_SEARCH_CATALOG : BUILTIN_TOOL_CATALOG;
}

const OPENBOT_CATALOG_DOMAINS = [
  "routines",
  "workflows",
  "channels",
  "agents",
  "email",
  "crm",
  "data",
  "history",
  "mcp",
  "sites",
  "dashboard",
  "html",
  "widgets",
  "backdrop",
  "media",
  "health",
  "keys",
  "settings",
];

function catalogNames(catalog: typeof BUILTIN_TOOL_CATALOG): string {
  const extras: string[] = [];
  if (catalog.some((tool) => tool.name === "openbot.web_search")) extras.push("web_search");
  if (catalog.some((tool) => tool.name === "openbot.wait_for_command"))
    extras.push("wait_for_command", "download_file");
  const openbot = [...OPENBOT_CATALOG_DOMAINS, ...extras].join(",");
  return `openbot(${openbot}); browser(tabs,snapshot,actions,forms,scripts,vault).`;
}

const qualifiedName = z.string().trim().min(1).max(160);
const searchQuery = z.string().trim().min(1).max(200);
const searchShape = {
  queries: z.array(searchQuery).min(1).max(10).optional(),
  query: searchQuery.optional(),
  limit: z.number().int().min(1).max(10).optional(),
};
const describeShape = { names: z.array(qualifiedName).min(1).max(10).optional(), name: qualifiedName.optional() };
const callArgumentsObject = z.object({}).catchall(z.unknown());
const callShape = {
  name: qualifiedName.optional(),
  tool: z.string().optional(),
  arguments: callArgumentsObject.optional(),
};
const isBlank = (value: unknown) =>
  value === null || (typeof value === "string" && value.trim() === "") || (Array.isArray(value) && value.length === 0);

function withoutBlankValues(args: DynamicRecord): DynamicRecord {
  return Object.fromEntries(
    Object.entries(args)
      .map(([key, value]) => [key, Array.isArray(value) ? value.filter((item) => !isBlank(item)) : value] as const)
      .filter(([, value]) => !isBlank(value)),
  );
}

const ignoringBlankValues = <T extends z.ZodType>(schema: T) =>
  z.preprocess((args) => (isRecord(args) ? withoutBlankValues(args) : args), schema);

function clampSearchLimit(value: unknown): number | null {
  const numeric = typeof value === "string" && /^\s*-?\d+(?:\.\d+)?\s*$/u.test(value) ? Number(value) : value;
  return typeof numeric === "number" && Number.isFinite(numeric)
    ? Math.min(10, Math.max(1, Math.trunc(numeric)))
    : null;
}

function expandSearchQueryText(value: unknown): string[] | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return [];
  if (/^select:/iu.test(trimmed)) {
    return trimmed
      .slice("select:".length)
      .split(",")
      .map((part) => part.trim().slice(0, 200))
      .filter(Boolean);
  }
  return [trimmed.slice(0, 200)];
}

function omittedSearchQueries(args: unknown): string[] {
  if (!isRecord(args)) return [];
  const cleaned = withoutBlankValues(args);
  const raw: unknown[] = [];
  if (typeof cleaned.queries === "string") raw.push(...(expandSearchQueryText(cleaned.queries) ?? []));
  else if (Array.isArray(cleaned.queries)) {
    for (const item of cleaned.queries) raw.push(...(expandSearchQueryText(item) ?? []));
  }
  if (typeof cleaned.query === "string") {
    const expanded = expandSearchQueryText(cleaned.query) ?? [];
    if (expanded.length > 1) raw.push(...expanded);
  }
  return raw.slice(10).filter((item): item is string => typeof item === "string");
}

function normalizeSearchInput(args: DynamicRecord): DynamicRecord {
  const cleaned = withoutBlankValues(args);
  const { max_results: maxResults, limit: rawLimit, query: rawQuery, queries: rawQueries, ...rest } = cleaned;
  let limit = rawLimit === undefined && maxResults !== undefined ? maxResults : rawLimit;
  if (limit !== undefined) {
    const clamped = clampSearchLimit(limit);
    if (clamped !== null) limit = clamped;
  }
  let query = rawQuery;
  let queries = rawQueries;
  if (typeof queries === "string") {
    const expanded = expandSearchQueryText(queries);
    queries = expanded && expanded.length > 0 ? expanded : undefined;
  }
  if (typeof query === "string") {
    const expanded = expandSearchQueryText(query);
    if (expanded && expanded.length > 1) {
      const existing = Array.isArray(queries) ? queries : [];
      queries = [...existing, ...expanded];
      query = undefined;
    } else if (expanded && expanded.length === 1) {
      query = expanded[0];
    } else if (expanded && expanded.length === 0) {
      query = undefined;
    }
  }
  if (Array.isArray(queries)) {
    const expanded: unknown[] = [];
    for (const item of queries) {
      const parts = expandSearchQueryText(item);
      if (parts === null) expanded.push(item);
      else expanded.push(...parts);
    }
    queries = expanded.length === 0 ? undefined : expanded.slice(0, 10);
  }
  return {
    ...rest,
    ...(limit !== undefined ? { limit } : {}),
    ...(query !== undefined ? { query } : {}),
    ...(queries !== undefined ? { queries } : {}),
  };
}

const searchSchema = z.preprocess(
  (args) => (isRecord(args) ? normalizeSearchInput(args) : args),
  z.strictObject(searchShape).refine((input) => input.queries !== undefined || input.query !== undefined),
);
const describeSchema = ignoringBlankValues(
  z.strictObject(describeShape).refine((input) => input.names !== undefined || input.name !== undefined),
);
const callSchema = z
  .strictObject({ ...callShape, arguments: callArgumentsObject })
  .refine((input) => input.name !== undefined || input.tool !== undefined);

const advertisedCallShape = {
  name: qualifiedName.optional(),
  arguments: callArgumentsObject.optional(),
};
const KIMI_ARGUMENT_VALUE = { anyOf: ["string", "number", "boolean", "object", "array"].map((type) => ({ type })) };
const kimiCallShape = {
  ...advertisedCallShape,
  arguments: callArgumentsObject.meta({ additionalProperties: KIMI_ARGUMENT_VALUE }).optional(),
};

const TOOL_SEARCH_DESCRIPTION = "Search tools (tool_call runs).";

function toolDefinitions(catalog: typeof BUILTIN_TOOL_CATALOG, directNames: ReadonlySet<string> = DIRECT_NAMES) {
  return [
    ...OPENBOT_TOOL_DEFINITIONS.filter((tool) => directNames.has(tool.name)),
    {
      name: "tool_search",
      description: `${TOOL_SEARCH_DESCRIPTION} ${catalogNames(catalog)}`,
      shape: searchShape,
    },
    {
      name: "tool_describe",
      description: "Get tool schemas.",
      shape: describeShape,
    },
    {
      name: "tool_call",
      description: "Run tool.",
      shape: advertisedCallShape,
    },
  ];
}

function dynamicTools(definitions: ReturnType<typeof toolDefinitions>) {
  return [
    {
      type: "namespace" as const,
      name: "openbot",
      description: "OpenBot tools.",
      tools: definitions.map((definition) => ({
        type: "function" as const,
        name: definition.name,
        description: definition.description,
        inputSchema: advertisedJsonSchema(
          "advertisedSchema" in definition && definition.advertisedSchema
            ? definition.advertisedSchema
            : z.object(definition.shape),
        ),
      })),
    },
    ...DIRECT_BROWSER_DYNAMIC_TOOLS,
  ];
}

const ALL_TOOL_DEFINITIONS = toolDefinitions(BUILTIN_TOOL_CATALOG);
const OWN_WEB_SEARCH_TOOL_DEFINITIONS = toolDefinitions(OWN_WEB_SEARCH_CATALOG);
const ALL_DYNAMIC_TOOLS = dynamicTools(ALL_TOOL_DEFINITIONS);
const OWN_WEB_SEARCH_DYNAMIC_TOOLS = dynamicTools(OWN_WEB_SEARCH_TOOL_DEFINITIONS);
const CODEX_DYNAMIC_TOOLS = dynamicTools(toolDefinitions(CODEX_CATALOG));
const OPENCODE_DYNAMIC_TOOLS = dynamicTools(toolDefinitions(OWN_WEB_SEARCH_CATALOG, OPENCODE_DIRECT_NAMES));
const CUSTOM_OPENCODE_DYNAMIC_TOOLS = dynamicTools(toolDefinitions(BUILTIN_TOOL_CATALOG, OPENCODE_DIRECT_NAMES));
const KIMI_DYNAMIC_TOOLS = dynamicTools(
  visibleToolDefinitions("kimi").map((definition) =>
    definition.name === "tool_call" ? { ...definition, shape: kimiCallShape } : definition,
  ),
);
const ANTIGRAVITY_DISCOVERY_TOOLS: DynamicToolNamespace["tools"] = [
  {
    type: "function",
    name: "tool_search",
    description: "Find catalog tools by keywords.",
    inputSchema: { type: "object", properties: { query: { type: "string" } }, required: ["query"] },
  },
  {
    type: "function",
    name: "tool_describe",
    description: "Get catalog tool schemas.",
    inputSchema: {
      type: "object",
      properties: { names: { type: "array", items: { type: "string" } } },
      required: ["names"],
    },
  },
  {
    type: "function",
    name: "tool_call",
    description: "Run a catalog tool or a missing MCP tool.",
    inputSchema: {
      type: "object",
      properties: {
        name: { type: "string" },
        arguments: { anyOf: [{ type: "object", properties: {}, additionalProperties: {} }, { type: "string" }] },
      },
      required: ["name"],
    },
  },
];

export function withCompactDiscoveryTools<
  Namespace extends { readonly name: string; readonly tools: readonly { readonly name: string }[] },
>(namespaces: readonly Namespace[]) {
  return namespaces.map((namespace) =>
    namespace.name === OPENBOT_DYNAMIC_TOOLS.name
      ? {
          ...namespace,
          tools: namespace.tools.map(
            (tool) => ANTIGRAVITY_DISCOVERY_TOOLS.find((compact) => compact.name === tool.name) ?? tool,
          ),
        }
      : namespace,
  );
}

const ANTIGRAVITY_DYNAMIC_TOOLS = withCompactDiscoveryTools(dynamicTools(toolDefinitions(catalogFor("antigravity"))));

export function toolCatalogNames(provider: AgentProviderId): string {
  return catalogNames(catalogFor(provider));
}

export interface DirectToolCapabilities {
  readonly memories?: boolean | undefined;
  readonly reaction?: boolean | undefined;
  readonly routineNoUpdate?: boolean | undefined;
  readonly savedLogins?: boolean | undefined;
}

export function isolatedExecutorTool(namespace: string | null, tool: string) {
  return (
    namespace === "openbot" &&
    (tool === "attach_files_to_response" || tool === ROUTINE_NO_UPDATE_TOOL || tool === ROUTINE_REPORT_FAILURE_TOOL)
  );
}

export const ISOLATED_TOOLS = [
  {
    ...OPENBOT_DYNAMIC_TOOLS,
    description: "OpenBot attachments and routine status.",
    tools: OPENBOT_DYNAMIC_TOOLS.tools.filter((tool) => isolatedExecutorTool(OPENBOT_DYNAMIC_TOOLS.name, tool.name)),
  },
];

export function dynamicToolsKey(params: unknown): string | null {
  if (!isRecord(params) || !Array.isArray(params.dynamicTools)) return null;
  const entries = params.dynamicTools.flatMap((namespace) => {
    if (!isRecord(namespace) || typeof namespace.name !== "string" || !Array.isArray(namespace.tools)) return [];
    const names = namespace.tools.flatMap((tool) =>
      isRecord(tool) && typeof tool.name === "string" ? [tool.name] : [],
    );
    return [[namespace.name, names] as const];
  });
  return JSON.stringify(entries);
}

const MEMORY_DIRECT_TOOLS: ReadonlySet<string> = new Set(["search_memories", "remember"]);

function allowDirectOpenBotTool(name: string, capabilities?: DirectToolCapabilities): boolean {
  if (!capabilities) return true;
  if (capabilities.memories === false && MEMORY_DIRECT_TOOLS.has(name)) return false;
  if (capabilities.reaction === false && name === "react_to_user_message") return false;
  if (capabilities.routineNoUpdate === false && name === "routine_no_update") return false;
  return true;
}

function hasToolRestrictions(capabilities?: DirectToolCapabilities): boolean {
  return (
    capabilities !== undefined &&
    (capabilities.memories === false ||
      capabilities.reaction === false ||
      capabilities.routineNoUpdate === false ||
      capabilities.savedLogins === false)
  );
}

export function visibleToolDefinitions(provider: AgentProviderId, capabilities?: DirectToolCapabilities) {
  const base = OWN_WEB_SEARCH_PROVIDERS.has(provider) ? OWN_WEB_SEARCH_TOOL_DEFINITIONS : ALL_TOOL_DEFINITIONS;
  return hasToolRestrictions(capabilities)
    ? base.filter((tool) => allowDirectOpenBotTool(tool.name, capabilities))
    : base;
}

export function visibleDynamicTools(
  provider: AgentProviderId,
  capabilities?: DirectToolCapabilities,
  customOpenCode = false,
) {
  const base =
    provider === "codex"
      ? CODEX_DYNAMIC_TOOLS
      : provider === "kimi"
        ? KIMI_DYNAMIC_TOOLS
        : provider === "antigravity"
          ? ANTIGRAVITY_DYNAMIC_TOOLS
          : provider === "opencode"
            ? OPENCODE_DYNAMIC_TOOLS
            : customOpenCode
              ? CUSTOM_OPENCODE_DYNAMIC_TOOLS
              : OWN_WEB_SEARCH_PROVIDERS.has(provider)
                ? OWN_WEB_SEARCH_DYNAMIC_TOOLS
                : ALL_DYNAMIC_TOOLS;
  if (!hasToolRestrictions(capabilities)) return base;
  return base.flatMap((namespace) => {
    if (namespace.name === OPENBOT_DYNAMIC_TOOLS.name) {
      return [
        {
          ...namespace,
          tools: namespace.tools.filter((tool) => allowDirectOpenBotTool(tool.name, capabilities)),
        },
      ];
    }
    if (namespace.name === OPENBOT_BROWSER_NAMESPACE && capabilities?.savedLogins === false) {
      const tools = namespace.tools.filter((tool) => tool.name !== "list_logins");
      return tools.length > 0 ? [{ ...namespace, tools }] : [];
    }
    return [namespace];
  });
}

function mcpCatalogTools(catalog: typeof BUILTIN_TOOL_CATALOG): Map<string, DynamicToolNamespace["tools"][number]> {
  return new Map(
    catalog.map((entry) => [
      entry.name,
      {
        type: "function" as const,
        name: entry.tool,
        description:
          entry.tool === "list_api_keys" ? `${entry.description} ${MISSING_KEY_FOLDER_RULE}` : entry.description,
        inputSchema: { ...entry.inputSchema, type: "object" as const },
      },
    ]),
  );
}

const mcpCatalogs = new Map<typeof BUILTIN_TOOL_CATALOG, ReturnType<typeof mcpCatalogTools>>();

const OWN_SEARCH_TOOLS: ReadonlySet<string> = new Set(["tool_search"]);

export function withCatalogTools(
  namespaces: readonly DynamicToolNamespace[],
  provider: AgentProviderId,
): DynamicToolNamespace[] {
  const catalog = catalogFor(provider);
  const tools = mcpCatalogs.get(catalog) ?? mcpCatalogTools(catalog);
  mcpCatalogs.set(catalog, tools);
  return namespaces.map((namespace) => {
    const listed = namespace.tools
      .filter((tool) => namespace.name !== OPENBOT_DYNAMIC_TOOLS.name || !OWN_SEARCH_TOOLS.has(tool.name))
      .map((tool) => tools.get(`${namespace.name}.${tool.name}`) ?? tool);
    const names = new Set(listed.map((tool) => tool.name));
    const added = catalog
      .filter((entry) => entry.namespace === namespace.name && !names.has(entry.tool))
      .flatMap((entry) => tools.get(entry.name) ?? []);
    return { ...namespace, tools: [...listed, ...added] };
  });
}

const CHANNEL_TOOL_NAMES: ReadonlySet<string> = new Set([
  `${OPENBOT_DYNAMIC_TOOLS.name}.channel_result`,
  `${OPENBOT_DYNAMIC_TOOLS.name}.channel_reply`,
]);

export function withChannelTools(namespaces: readonly DynamicToolNamespace[]): DynamicToolNamespace[] {
  const tools = mcpCatalogs.get(BUILTIN_TOOL_CATALOG) ?? mcpCatalogTools(BUILTIN_TOOL_CATALOG);
  mcpCatalogs.set(BUILTIN_TOOL_CATALOG, tools);
  const channelTools = [...tools].flatMap(([name, tool]) => (CHANNEL_TOOL_NAMES.has(name) ? [tool] : []));
  return namespaces.map((namespace) => {
    if (namespace.name !== OPENBOT_DYNAMIC_TOOLS.name) return namespace;
    const names = new Set(namespace.tools.map((tool) => tool.name));
    return { ...namespace, tools: [...namespace.tools, ...channelTools.filter((tool) => !names.has(tool.name))] };
  });
}

export function claudeBridgedToolName(name: string, input: unknown): string {
  if (name !== "mcp__openbot__tool_call") return name;
  const called = calledToolName(input);
  const entry = called ? catalogEntry(BUILTIN_TOOL_CATALOG, called, true) : undefined;
  return entry ? `mcp__${entry.namespace}__${entry.tool}` : name;
}

const CALL_NOTE = "Call via openbot.tool_call {name, arguments}.";

const BROWSER_SEARCH_NOTE = "No browser match; for web pages use openbot_browser (list_tabs first).";

export const DEFERRED_MCP_NOTE =
  "MCP tools in <mcp_servers> are not here; load them via tool_search, then call their mcp__ names directly.";

export const CODEX_DEFERRED_MCP_NOTE =
  "MCP tools are not here; find them via tool_search (or in exec, read ALL_TOOLS for mcp__ names and call on tools).";

export const GROK_DEFERRED_MCP_NOTE =
  "MCP tools are not here; find unlisted ones via search_tool + use_tool, or GetMcpTools + CallMcpTool.";

export const OPENCODE_DEFERRED_MCP_NOTE =
  "MCP tools are not here; in execute, find unlisted ones with search(...) and call the returned path.";

export const ANTIGRAVITY_DEFERRED_MCP_NOTE =
  'MCP tools are not here; read <appDataDir>/mcp/<server>/<tool>.json and run openbot.tool_call: {"name":"<server>.<tool>","arguments":{...}} (JSON string if args have object arrays or keys with spaces/colons/parens).';

export const RUNNER_DEFERRED_MCP_NOTE =
  "MCP tools run on the OpenBot host; openbot.tool_search/tool_describe return them in appTools with schemas, call via openbot.tool_call {name, arguments}.";

function words(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

function stem(word: string): string {
  if (word.length < 4) return word;
  const singular = word.endsWith("ies") ? `${word.slice(0, -3)}y` : word.replace(/(?<![isu])s$/u, "");
  const verb = /^(.{3,})(?:ing|ed)$/u.exec(singular)?.[1]?.replace(/([^aeioulsz])\1$/u, "$1");
  const base = verb !== undefined && verb.length >= 4 ? verb : singular;
  return base.replace(/^(.{3,})e$/u, "$1");
}

const STEM_WEIGHT = 0.75;
const SYNONYM_WEIGHT = 0.5;
const SYNONYM_GROUPS: readonly (readonly string[])[] = [
  ["send", "post", "deliver"],
  ["file", "document", "pdf", "attachment", "upload"],
  ["database", "db", "sqlite", "sql", "table", "tables"],
  ["cron", "schedule", "recurring", "timer", "routine", "alarm"],
  ["proactivity", "followup", "followups", "reminder", "reminders"],
  ["email", "mail", "inbox", "draft", "gmail", "outlook"],
  ["login", "signin", "password", "credential", "2fa", "totp", "captcha", "oauth", "auth"],
  ["pay", "payment", "checkout", "billing"],
  ["subagent", "delegate", "spawn", "parallel", "teammate"],
  ["secret", "token", "env", "apikey"],
  ["chart", "metric", "kpi", "report", "dashboard", "stats"],
  ["section", "sidebar"],
  ["browser", "webpage", "website", "url", "tab"],
  ["memory", "memories", "remember", "forget", "recall"],
  ["widget", "homescreen", "backdrop", "wallpaper"],
  ["trigger", "automation", "workflow"],
];
const SYNONYMS: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, Set<string>>();
  for (const group of SYNONYM_GROUPS) {
    const stems = [...new Set(group.map(stem))];
    for (const term of stems) {
      const target = map.get(term) ?? new Set<string>();
      for (const other of stems) if (other !== term) target.add(other);
      map.set(term, target);
    }
  }
  return new Map([...map.entries()].map(([term, others]) => [term, [...others]] as const));
})();

type SearchText = { words: ReadonlySet<string>; stems: ReadonlySet<string> };
type SearchFields = { name: SearchText; description: SearchText };
type SearchIndex = { fields: readonly SearchFields[]; documents: ReadonlyMap<string, number> };

const searchIndexes = new Map<typeof BUILTIN_TOOL_CATALOG, SearchIndex>();

function searchText(text: string): SearchText {
  const textWords = words(text);
  return { words: new Set(textWords), stems: new Set(textWords.map(stem)) };
}

function searchIndex(catalog: typeof BUILTIN_TOOL_CATALOG): SearchIndex {
  const index = searchIndexes.get(catalog) ?? indexTools(catalog);
  searchIndexes.set(catalog, index);
  return index;
}

function indexTools(tools: readonly { readonly name: string; readonly description: string }[]): SearchIndex {
  const fields = tools.map((entry) => ({ name: searchText(entry.name), description: searchText(entry.description) }));
  const documents = new Map<string, number>();
  for (const { name, description } of fields)
    for (const term of new Set([...name.stems, ...description.stems]))
      documents.set(term, (documents.get(term) ?? 0) + 1);
  return { fields, documents };
}

function termWeight(index: SearchIndex, term: string): number {
  const count = index.documents.get(term) ?? 0;
  const size = index.fields.length;
  return count === 0 ? 1 : Math.max(0.25, Math.log((size + 1) / (count + 0.5)) / Math.log((size + 1) / 1.5));
}

function textScore(text: SearchText, word: string, wordStem: string) {
  return text.words.has(word) ? 1 : text.stems.has(wordStem) ? STEM_WEIGHT : 0;
}

function fieldScore(fields: SearchFields, word: string, wordStem: string): number {
  return Math.max(3 * textScore(fields.name, word, wordStem), textScore(fields.description, word, wordStem));
}

function searchScore(index: SearchIndex, fields: SearchFields, terms: ReadonlySet<string>): number {
  let score = 0;
  for (const term of terms) {
    const termStem = stem(term);
    const synonymScore = Math.max(
      0,
      ...(SYNONYMS.get(termStem) ?? []).map((synonym) => fieldScore(fields, synonym, synonym)),
    );
    score += termWeight(index, termStem) * Math.max(fieldScore(fields, term, termStem), SYNONYM_WEIGHT * synonymScore);
  }
  return score;
}

const READY_SEARCH_RESULTS = 2;

const WORKFLOW_WORDS = new Set(["workflow", "workflows"]);
const WORKFLOW_READ_LIST_WORDS = new Set([
  "list",
  "read",
  "show",
  "get",
  "view",
  "inspect",
  "runs",
  "status",
  "history",
]);
const WORKFLOW_BUILD_WORDS = new Set([
  "create",
  "edit",
  "build",
  "make",
  "update",
  "modify",
  "add",
  "delete",
  "remove",
  "rename",
  "run",
  "start",
  "trigger",
  "execute",
  "canvas",
  "canvases",
]);
const WORKFLOW_READ_LIST_TOOLS = new Set([
  `${OPENBOT_DYNAMIC_TOOLS.name}.list_workflows`,
  `${OPENBOT_DYNAMIC_TOOLS.name}.read_workflow`,
  `${OPENBOT_DYNAMIC_TOOLS.name}.read_workflow_runs`,
]);
const CANVAS_WORDS = new Set(["canvas", "canvases"]);
const CHANNEL_WORDS = new Set(["channel", "channels"]);
const BROWSER_SCRIPT_QUERY = /\b(?:scripts?|batch|loops?|multi[- ]?step|evaluate)\b/u;
const WORKFLOW_TOOLS = BUILTIN_TOOL_CATALOG.filter(
  (entry) =>
    entry.namespace === OPENBOT_DYNAMIC_TOOLS.name && words(entry.tool).some((word) => WORKFLOW_WORDS.has(word)),
);

const BROWSER_PRIMER_TOOLS = ["open", "list_tabs", "snapshot", "navigate", "click", "type"].map((tool) =>
  requireTool(`${OPENBOT_BROWSER_NAMESPACE}.${tool}`),
);

function compactPrimerSchema(tool: (typeof BUILTIN_TOOL_CATALOG)[number]) {
  if (tool.tool !== "type") return tool.inputSchema;
  const properties = isRecord(tool.inputSchema.properties) ? tool.inputSchema.properties : {};
  return {
    ...tool.inputSchema,
    properties: {
      ...properties,
      target: { type: "object", description: "Same target object shape as click.target." },
    },
  };
}

export function browserToolsPrimer(alreadyGiven?: ReadonlySet<string>) {
  const missing = alreadyGiven
    ? BROWSER_PRIMER_TOOLS.filter((tool) => !alreadyGiven.has(tool.name))
    : BROWSER_PRIMER_TOOLS;
  if (missing.length === 0) return null;
  const guidance = !alreadyGiven || alreadyGiven.size === 0 ? toolGuidanceFor(missing) : [];
  return {
    call: CALL_NOTE,
    tools: missing.map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: compactPrimerSchema(tool),
    })),
    ...(guidance.length > 0 ? { guidance } : {}),
  };
}

export function givenBrowserToolNames(result: ReturnType<typeof discoverTools>): string[] {
  return result.tools
    .filter((tool) => "inputSchema" in tool && tool.name.startsWith(`${OPENBOT_BROWSER_NAMESPACE}.`))
    .map((tool) => tool.name);
}

function requireTool(name: string) {
  const tool = BUILTIN_TOOL_CATALOG.find((entry) => entry.name === name);
  if (!tool) throw new Error(sourceText("error.agent.toolRequestInvalid"));
  return tool;
}

const JSON_ESCAPES = new Set(['"', "\\", "/", "b", "f", "n", "r", "t"]);
const PATH_ESCAPES = new Set(["b", "f", "n", "r", "t"]);

function startsUnicodeEscape(text: string, index: number): boolean {
  return text.charAt(index + 1) === "u" && /^[0-9a-fA-F]{4}$/.test(text.slice(index + 2, index + 6));
}

function pathWord(text: string, start: number): { end: number; path: boolean } {
  let index = start;
  let path = false;
  while (index < text.length && !/[\s"]/.test(text.charAt(index))) {
    if (text.charAt(index) === "\\") {
      const next = text.charAt(index + 1);
      if (next === "\\" || (!JSON_ESCAPES.has(next) && !startsUnicodeEscape(text, index))) path = true;
      index++;
    }
    index++;
  }
  return { end: index, path };
}

function repairJsonText(text: string): string {
  let repaired = "";
  let inString = false;
  let word = { end: 0, path: false };
  for (let index = 0; index < text.length; index++) {
    const char = text.charAt(index);
    if (char === '"') inString = !inString;
    if (inString && index >= word.end) word = pathWord(text, index);
    if (!inString || char === '"') {
      repaired += char;
    } else if (char === "\\") {
      const next = text.charAt(index + 1);
      const path = word.path && PATH_ESCAPES.has(next);
      if (!path && (JSON_ESCAPES.has(next) || startsUnicodeEscape(text, index))) {
        repaired += char + next;
        index++;
      } else {
        repaired += "\\\\";
      }
    } else {
      const code = char.charCodeAt(0);
      repaired += code < 0x20 ? `\\u${code.toString(16).padStart(4, "0")}` : char;
    }
  }
  return repaired;
}

function withoutTrailingClosers(text: string): string[] {
  const trimmed = text.trimEnd();
  const closers = /[}"\s]{1,3}$/u.exec(trimmed)?.[0].length ?? 0;
  return Array.from({ length: closers }, (_, index) => trimmed.slice(0, trimmed.length - index - 1));
}

function decodeArgumentsText(text: string): DynamicRecord | null {
  const trimmed = withoutTrailingClosers(text);
  for (const candidate of [text, repairJsonText(text), ...trimmed, ...trimmed.map(repairJsonText)]) {
    try {
      const value = JSON.parse(candidate);
      return isRecord(value) ? value : null;
    } catch {}
  }
  return null;
}

function callArguments(sent: unknown): DynamicRecord | null {
  if (sent === undefined || sent === null || (typeof sent === "string" && /^(?:null)?$/.test(sent.trim()))) return {};
  if (typeof sent === "string") return decodeArgumentsText(sent);
  return isRecord(sent) ? sent : null;
}

function withoutRepeatedEnvelope(envelope: DynamicRecord, sent: DynamicRecord | null): DynamicRecord | null {
  if (sent === null) return null;
  const keys = Object.keys(sent);
  const outer = calledToolName(envelope);
  const inner = calledToolName(sent);
  const repeated = outer !== null && inner !== null && qualifiedToolName(inner) === qualifiedToolName(outer);
  return repeated && keys.length === 2 && keys.includes("arguments") ? callArguments(sent.arguments) : sent;
}

function normalizeCallEnvelope(envelope: DynamicRecord): { envelope: DynamicRecord; rawArguments: unknown } {
  const alias = callArgumentAliasKey(envelope);
  if (!alias) return { envelope, rawArguments: envelope.arguments };
  const { [alias]: rawArguments, ...rest } = envelope;
  return { envelope: rest, rawArguments };
}

function parseCall(params: DynamicToolCallParams) {
  const raw = params.arguments;
  if (!isRecord(raw)) return callSchema.safeParse(raw);
  const { envelope, rawArguments } = normalizeCallEnvelope(raw);
  const sent = callArguments(rawArguments);
  return callSchema.safeParse({ ...envelope, arguments: withoutRepeatedEnvelope(envelope, sent) });
}

function catalogEntry(catalog: typeof BUILTIN_TOOL_CATALOG, name: string, includeLegacy = false) {
  const qualified = qualifiedToolName(name);
  return (
    catalog.find((tool) => tool.name === qualified) ??
    (includeLegacy ? LEGACY_FALLBACK_CATALOG.find((tool) => tool.name === qualified) : undefined)
  );
}

function calledName(call: unknown): string {
  return qualifiedToolName(calledToolName(call) ?? "");
}

function callsDiscoveryTool(envelope: unknown): boolean {
  const named = calledToolName(envelope);
  return named !== null && /^openbot\.tool_(?:search|describe)$/.test(qualifiedToolName(named));
}

export function deferredCallArgumentsError(
  params: DynamicToolCallParams,
  provider: AgentProviderId,
  unknownToolNote: () => string | null = () => null,
): string | null {
  if (callsDiscoveryTool(params.arguments)) return sourceText("error.agent.toolCallDiscoveryTool");
  const error = refusedCallError(params, provider);
  const named = calledToolName(params.arguments);
  if (error === null || (named !== null && catalogEntry(catalogFor(provider), named, true))) return error;
  const note = unknownToolNote();
  return note ? `${error} ${note}` : error;
}

function charBigrams(text: string): ReadonlySet<string> {
  const grams = new Set<string>();
  for (let index = 0; index < text.length - 1; index++) grams.add(text.slice(index, index + 2));
  return grams;
}

function toolNameSuggestions(catalog: typeof BUILTIN_TOOL_CATALOG, rawName: string): string[] {
  const short = rawName.toLowerCase().replace(/^(?:openbot|openbot_browser)\./u, "");
  const queryWords = words(short);
  if (queryWords.length === 0) return [];
  const queryStems = new Set(queryWords.map(stem));
  const termSet = new Set(queryWords);
  const index = searchIndex(catalog);
  const rawBigrams = charBigrams(short);
  return catalog
    .map((entry, position) => {
      const fields = index.fields[position];
      let score = fields ? searchScore(index, fields, termSet) : 0;
      const toolWords = words(entry.tool);
      const matched = toolWords.filter((word) => termSet.has(word) || queryStems.has(stem(word))).length;
      if (matched > 0) score += 2 * (matched / Math.max(toolWords.length, queryWords.length));
      if (rawBigrams.size > 0) {
        const entryBigrams = charBigrams(entry.tool.toLowerCase());
        let overlap = 0;
        for (const gram of rawBigrams) if (entryBigrams.has(gram)) overlap++;
        const dice = (2 * overlap) / (rawBigrams.size + entryBigrams.size);
        if (dice >= 0.45) score += dice * 2;
      }
      return { name: entry.name, score };
    })
    .filter((candidate) => candidate.score >= 0.9)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3)
    .map((candidate) => candidate.name);
}

function refusedCallError(params: DynamicToolCallParams, provider: AgentProviderId): string | null {
  const parsed = parseCall(params);
  if (!parsed.success) {
    const { issues } = parsed.error;
    if (issues.some(({ code }) => code === "unrecognized_keys")) return sourceText("error.agent.toolCallEnvelopeKeys");
    if (issues.some(({ code }) => code === "custom")) return sourceText("error.agent.toolCallMissingName");
    return issues.some(({ path }) => path[0] === "arguments")
      ? sourceText("error.agent.toolCallArgumentsNotObject")
      : null;
  }
  const catalog = catalogFor(provider);
  const name = calledName(parsed.data);
  const dot = name.lastIndexOf(".");
  const namespace = dot < 0 ? null : name.slice(0, dot);
  const short = namespace === null || catalog.some((tool) => tool.namespace === namespace) ? name.slice(dot + 1) : "";
  const [match, other] = short ? catalog.filter((tool) => tool.tool === short) : [];
  if (match && !other) return sourceText("error.agent.toolCallUnknownToolSuggest", { name: match.name });
  const base = sourceText("error.agent.toolCallUnknownTool");
  const suggestions = toolNameSuggestions(catalog, name);
  return suggestions.length > 0 ? `${base} Closest: ${suggestions.join(", ")}.` : base;
}

const ANTIGRAVITY_CALL_KEYS: ReadonlySet<string> = new Set([
  "explanation",
  "toolSummary",
  "toolAction",
  "waitForPreviousTools",
]);

function withoutProviderCallKeys(args: DynamicRecord, schema: DynamicRecord, provider: AgentProviderId): DynamicRecord {
  if (provider !== "antigravity") return args;
  const declared = isRecord(schema.properties) ? schema.properties : {};
  return Object.fromEntries(
    Object.entries(args).filter(([key]) => !ANTIGRAVITY_CALL_KEYS.has(key) || Object.hasOwn(declared, key)),
  );
}

export function resolveDeferredTool(
  params: DynamicToolCallParams,
  provider: AgentProviderId,
): DynamicToolCallParams | null {
  const parsed = parseCall(params);
  if (!parsed.success) return null;
  const entry = catalogEntry(catalogFor(provider), calledName(parsed.data), true);
  if (!entry) return null;
  const args = withSchemaTypes(
    withoutProviderCallKeys(parsed.data.arguments, entry.inputSchema, provider),
    entry.inputSchema,
  );
  return { ...params, namespace: entry.namespace, tool: entry.tool, arguments: args };
}

export function withBuiltinToolSchemaTypes(params: DynamicToolCallParams): DynamicToolCallParams {
  const entry =
    BUILTIN_TOOL_CATALOG.find((tool) => tool.namespace === params.namespace && tool.tool === params.tool) ??
    LEGACY_FALLBACK_CATALOG.find((tool) => tool.namespace === params.namespace && tool.tool === params.tool);
  return entry && isRecord(params.arguments)
    ? { ...params, arguments: withSchemaTypes(params.arguments, entry.inputSchema) }
    : params;
}

export function deferredNullValueError(resolved: DynamicToolCallParams, provider: AgentProviderId): string | null {
  const name = `${resolved.namespace}.${resolved.tool}`;
  const entry = catalogEntry(catalogFor(provider), name, true);
  if (!entry || !isRecord(resolved.arguments)) return null;
  const paths = nullStructuredItemPaths(resolved.arguments, entry.inputSchema);
  return paths.length === 0 ? null : sourceText("error.agent.toolCallNullValue", { name, paths: paths.join(", ") });
}

export function deferredCall(
  params: DynamicToolCallParams,
): { name: string; arguments: z.infer<typeof callArgumentsObject> } | null {
  const parsed = parseCall(params);
  const name = parsed.success ? calledToolName(parsed.data)?.trim() : undefined;
  return parsed.success && name ? { name, arguments: parsed.data.arguments } : null;
}

function searchTerms(params: DynamicToolCallParams) {
  const parsed = searchSchema.safeParse(params.arguments);
  if (!parsed.success) return null;
  const queries = [...(parsed.data.queries ?? []), ...(parsed.data.query ? [parsed.data.query] : [])].map((query) =>
    query.toLowerCase(),
  );
  return { queries, terms: new Set(queries.flatMap(words)), limit: parsed.data.limit };
}

export function namesInSearch(params: DynamicToolCallParams, names: readonly string[]): string[] {
  const search = params.tool === "tool_search" ? searchTerms(params) : null;
  if (!search) return [];
  return names.filter((name) => {
    const nameWords = words(name);
    return nameWords.length > 0 && nameWords.every((word) => search.terms.has(word));
  });
}

function toolGuidanceFor(entries: readonly (typeof BUILTIN_TOOL_CATALOG)[number][]): string[] {
  return [...new Set(entries.flatMap((entry) => toolGuidance(entry.namespace, entry.tool)))];
}

const MAX_PARAM_SUMMARY_CHARS = 120;

function compactParamSummary(schema: DynamicRecord): string | undefined {
  if (!isRecord(schema.properties)) return undefined;
  const propertyNames = Object.keys(schema.properties);
  if (propertyNames.length === 0) return undefined;
  const required = new Set(
    Array.isArray(schema.required) ? schema.required.filter((item): item is string => typeof item === "string") : [],
  );
  const parts = [
    ...propertyNames.filter((name) => required.has(name)).map((name) => `${name}*`),
    ...propertyNames.filter((name) => !required.has(name)).map((name) => `${name}?`),
  ];
  const full = parts.join(", ");
  if (full.length <= MAX_PARAM_SUMMARY_CHARS) return full;
  let summary = "";
  for (const part of parts) {
    const next = summary ? `${summary}, ${part}` : part;
    if (next.length > MAX_PARAM_SUMMARY_CHARS - 1) break;
    summary = next;
  }
  const first = parts[0] ?? "";
  return summary ? `${summary}…` : `${first.slice(0, MAX_PARAM_SUMMARY_CHARS - 1)}…`;
}

function scoreQueryMatches(catalog: typeof BUILTIN_TOOL_CATALOG, index: SearchIndex, query: string) {
  const terms = new Set(words(query));
  const termStems = new Set([...terms].map(stem));
  const wantsChannel = [...terms].some((term) => CHANNEL_WORDS.has(term));
  return catalog
    .map((entry, position) => {
      const exact = query === entry.name || query === entry.tool;
      const toolWords = words(entry.tool);
      const matchedWords = toolWords.filter((word) => terms.has(word) || termStems.has(stem(word))).length;
      const strong = exact || (toolWords.length > 0 && matchedWords === toolWords.length);
      const fields = index.fields[position];
      let score = fields ? searchScore(index, fields, terms) : 0;
      if (score > 0 && toolWords.length > 0 && matchedWords > 0) {
        score *= 0.6 + 0.4 * (matchedWords / toolWords.length);
      }
      if (score > 0 && !wantsChannel && entry.tool.startsWith("channel_")) score *= 0.5;
      return { entry, index: position, exact, strong, matchedWords, score };
    })
    .filter((result) => result.exact || result.score > 0)
    .sort((a, b) => Number(b.exact) - Number(a.exact) || b.score - a.score || a.index - b.index);
}

export function discoverTools(params: DynamicToolCallParams, provider: AgentProviderId) {
  const catalog = catalogFor(provider);
  if (params.tool === "tool_search") {
    const search = searchTerms(params);
    if (!search) throw new Error(sourceText("error.agent.toolRequestInvalid"));
    const { queries, terms } = search;
    const limit = search.limit ?? 5;
    const index = searchIndex(catalog);
    const perQuery = queries.map((query) => scoreQueryMatches(catalog, index, query));
    const exactEntries = new Set(perQuery.flatMap((list) => list.filter((match) => match.exact).map((m) => m.entry)));
    const found: { entry: (typeof catalog)[number]; strong: boolean; matchedWords: number }[] = [];
    if (perQuery.length <= 1) {
      for (const match of (perQuery[0] ?? []).slice(0, limit)) {
        found.push({ entry: match.entry, strong: match.strong, matchedWords: match.matchedWords });
      }
    } else {
      const seen = new Set<(typeof catalog)[number]>();
      const cursors = perQuery.map(() => 0);
      while (found.length < limit) {
        let progressed = false;
        for (let queryIndex = 0; queryIndex < perQuery.length && found.length < limit; queryIndex++) {
          const list = perQuery[queryIndex] ?? [];
          let cursor = cursors[queryIndex] ?? 0;
          while (cursor < list.length) {
            const candidate = list[cursor++];
            if (!candidate || seen.has(candidate.entry)) continue;
            seen.add(candidate.entry);
            found.push({ entry: candidate.entry, strong: candidate.strong, matchedWords: candidate.matchedWords });
            progressed = true;
            break;
          }
          cursors[queryIndex] = cursor;
        }
        if (!progressed) break;
      }
    }
    const ready = new Set<(typeof catalog)[number]>();
    if (perQuery.length > 1) {
      const maxReady = Math.min(limit, Math.max(READY_SEARCH_RESULTS, perQuery.length));
      for (const list of perQuery) {
        if (ready.size >= maxReady) break;
        const top = list[0];
        if (top && found.some((item) => item.entry === top.entry)) ready.add(top.entry);
      }
      if (ready.size < READY_SEARCH_RESULTS) {
        for (const item of found) {
          if (ready.size >= READY_SEARCH_RESULTS) break;
          if (item.strong) ready.add(item.entry);
        }
      }
    } else {
      for (const item of found.filter((result) => result.strong).slice(0, READY_SEARCH_RESULTS)) {
        ready.add(item.entry);
      }
    }
    const workflowSearch = [...terms].some((term) => WORKFLOW_WORDS.has(term));
    const canvasSearch = [...terms].some((term) => CANVAS_WORDS.has(term));
    const exactWorkflowReadList =
      queries.length > 0 && queries.every((query) => WORKFLOW_READ_LIST_TOOLS.has(qualifiedToolName(query)));
    const simpleWorkflowReadList =
      exactWorkflowReadList ||
      (workflowSearch &&
        !canvasSearch &&
        ![...terms].some((term) => WORKFLOW_BUILD_WORDS.has(term)) &&
        [...terms].some((term) => WORKFLOW_READ_LIST_WORDS.has(term)));
    if (workflowSearch) {
      for (const entry of ready) {
        if (simpleWorkflowReadList && WORKFLOW_TOOLS.includes(entry)) continue;
        if (!exactEntries.has(entry)) ready.delete(entry);
      }
    }
    if (canvasSearch || (workflowSearch && !simpleWorkflowReadList)) {
      for (const entry of WORKFLOW_TOOLS) {
        if (!found.some((result) => result.entry === entry)) found.push({ entry, strong: true, matchedWords: 1 });
        ready.add(entry);
      }
    } else if (simpleWorkflowReadList && ready.size === 0) {
      const topWorkflow = found.find(({ entry }) => WORKFLOW_TOOLS.includes(entry));
      if (topWorkflow) ready.add(topWorkflow.entry);
    }
    if (ready.size === 0 && !workflowSearch && found.length > 0) {
      const nameMatched = found.filter((result) => result.matchedWords > 0).slice(0, READY_SEARCH_RESULTS);
      const promoted = nameMatched.length > 0 ? nameMatched : found.slice(0, 1);
      for (const { entry } of promoted) ready.add(entry);
    }
    if (
      [...ready].some((entry) => entry.namespace === OPENBOT_BROWSER_NAMESPACE) &&
      queries.some((query) => BROWSER_SCRIPT_QUERY.test(query))
    ) {
      if (!found.some(({ entry }) => entry === BROWSER_SCRIPT_TOOL))
        found.push({ entry: BROWSER_SCRIPT_TOOL, strong: true, matchedWords: 1 });
      ready.add(BROWSER_SCRIPT_TOOL);
    }
    const tools = found.map(({ entry }) => {
      if (ready.has(entry)) return { name: entry.name, description: entry.description, inputSchema: entry.inputSchema };
      const paramSummary = compactParamSummary(entry.inputSchema);
      return {
        name: entry.name,
        description: entry.description.slice(0, 120),
        ...(paramSummary ? { params: paramSummary } : {}),
      };
    });
    const omitted = omittedSearchQueries(params.arguments);
    const omittedNote =
      omitted.length > 0
        ? `Only the first 10 queries were searched; search separately for: ${omitted.join(", ")}.`
        : undefined;
    const guidance = toolGuidanceFor([...ready]);
    const result = {
      ...(ready.size > 0 ? { call: CALL_NOTE } : {}),
      tools,
      ...(guidance.length > 0 ? { guidance } : {}),
      ...(omittedNote ? { note: omittedNote } : {}),
    };
    return workflowSearch ||
      ready.size > 0 ||
      omittedNote !== undefined ||
      found.some(({ entry }) => entry.namespace === OPENBOT_BROWSER_NAMESPACE)
      ? result
      : { ...result, note: BROWSER_SEARCH_NOTE };
  }
  if (!describeSchema.safeParse(params.arguments).success)
    throw new Error(sourceText("error.agent.toolRequestInvalid"));
  const names = describedNames(params);
  const entries = new Set<(typeof catalog)[number]>();
  const notFound: string[] = [];
  for (const name of names) {
    const entry = catalogEntry(catalog, name);
    if (entry) entries.add(entry);
    else notFound.push(name);
  }
  if (entries.size === 0) throw new UnknownToolNamesError(notFound);
  const guidance = toolGuidanceFor([...entries]);
  return {
    call: CALL_NOTE,
    tools: [...entries].map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
    ...(guidance.length > 0 ? { guidance } : {}),
    ...(notFound.length > 0 ? { notFound, note: unknownToolNamesText(notFound) } : {}),
  };
}

export function describedNames(params: DynamicToolCallParams): string[] {
  const parsed = params.tool === "tool_describe" ? describeSchema.safeParse(params.arguments) : null;
  if (!parsed?.success) return [];
  return [...new Set([...(parsed.data.names ?? []), ...(parsed.data.name ? [parsed.data.name] : [])])];
}

export function searchAppTools(params: DynamicToolCallParams, tools: readonly ListedMcpTool[]) {
  const search = searchTerms(params);
  if (!search) return [];
  const index = indexTools(tools);
  return index.fields
    .flatMap((fields, position) => {
      const tool = tools[position];
      const score = searchScore(index, fields, search.terms);
      return tool && score > 0 ? [{ tool, score }] : [];
    })
    .sort((left, right) => right.score - left.score)
    .slice(0, search.limit ?? 5)
    .map(({ tool }, position) =>
      position < READY_SEARCH_RESULTS ? tool : { name: tool.name, description: tool.description.slice(0, 120) },
    );
}

function isDiscoveryTool(name: string): boolean {
  return /^openbot\.tool_(?:search|describe|call)$/.test(qualifiedToolName(name));
}

export function mayNameMcpTool(names: readonly string[]): boolean {
  return names.some((name) => !isDiscoveryTool(name));
}

export class UnknownToolNamesError extends Error {
  constructor(readonly names: readonly string[]) {
    super(unknownToolNamesText(names));
  }
}

function unknownToolNamesText(names: readonly string[]): string {
  const discovery = names.filter(isDiscoveryTool);
  const other = names.filter((name) => !isDiscoveryTool(name));
  return [
    ...(other.length > 0 ? [sourceText("error.agent.toolDescribeUnknownNames", { names: other.join(", ") })] : []),
    ...(discovery.length > 0
      ? [sourceText("error.agent.toolDescribeDiscoveryNames", { names: discovery.join(", ") })]
      : []),
  ].join(" ");
}
