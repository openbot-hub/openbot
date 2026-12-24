import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { CustomProviderReasoningEffort } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import {
  type CustomProviderConfig,
  customModelOutputLimit,
  customProviderSecretValues,
  isMistralApi,
} from "./opencode-config";
import { OVERSIZED_REQUEST_SOURCE } from "./oversized-request";
import { piExtensionFolders } from "./pi-extension-folders";
import type { PiMcpExtension } from "./pi-mcp";
import { providerCall } from "./provider-client-effects";

const folders = piExtensionFolders("openbot-pi-endpoints-");
const EXTENSION_FILE = "custom-endpoints.mjs";
const PAYLOAD_FILE = "endpoints.json";
const CHILD_EXTENSION_ID = "openbot-custom-endpoints";

const DEFAULT_CONTEXT_WINDOW = 128_000;

const SERVED_RESERVE_SHARE = 0.2;

const SERVED_KEEP_SHARE = 0.125;

const SERVED_SUMMARY_SHARE = 0.75;

const SERVED_REQUEST_SHARE = 0.99;

const SUMMARY_TOOL_RESULT_TOKENS = 600;

const SMALLEST_ITEM_TOKENS = 128;

const SHORTEST_STRING = 100;

const PI_HOST_IMPORT = 'import * as PiHost from "@earendil-works/pi-coding-agent";';

const NO_PI_HOST = "const PiHost = {};";

interface EndpointPayload {
  readonly id: string;
  readonly name: string;
  readonly api: "openai-completions" | "mistral-conversations" | "google-generative-ai";
  readonly baseUrl: string;
  readonly apiKey: string | null;
  readonly authHeader: boolean;
  readonly headers: Readonly<Record<string, string>>;
  readonly models: readonly PiModelPayload[];
  readonly compat?: PiCompat;
}

interface PiCompat {
  readonly supportsStore: false;
  readonly supportsDeveloperRole: false;
  readonly supportsLongCacheRetention: false;
}

function keepsPiCompat(baseUrl: string): boolean {
  const host = URL.parse(baseUrl)?.hostname ?? "";
  return (
    host === "api.openai.com" ||
    host.endsWith(".openai.azure.com") ||
    host.endsWith(".cognitiveservices.azure.com") ||
    host.endsWith(".services.ai.azure.com") ||
    host === "openrouter.ai"
  );
}

const GEMINI_API_HOST = "generativelanguage.googleapis.com";
const GEMINI_OPENAI_SUFFIX = /\/openai\/*$/u;

function geminiNativeBaseUrl(baseUrl: string): string | null {
  const url = URL.parse(baseUrl);
  if (url?.protocol !== "https:" || url.hostname !== GEMINI_API_HOST || url.search || url.hash) return null;
  if (!GEMINI_OPENAI_SUFFIX.test(url.pathname)) return null;
  return `${url.origin}${url.pathname.replace(GEMINI_OPENAI_SUFFIX, "")}`;
}

function piEndpoint(endpoint: CustomProviderConfig): Pick<EndpointPayload, "api" | "baseUrl" | "compat"> {
  const { baseUrl } = endpoint;
  if (isMistralApi(baseUrl)) return { api: "mistral-conversations", baseUrl: baseUrl.replace(/\/v1\/*$/u, "") };
  const geminiBaseUrl = endpoint.apiKey ? geminiNativeBaseUrl(baseUrl) : null;
  if (geminiBaseUrl) return { api: "google-generative-ai", baseUrl: geminiBaseUrl };
  return {
    api: "openai-completions",
    baseUrl,
    ...(keepsPiCompat(baseUrl)
      ? {}
      : { compat: { supportsStore: false, supportsDeveloperRole: false, supportsLongCacheRetention: false } }),
  };
}

const COMMAND_CODE_SESSION_HEADER = "CommandCode-Session-Id";
const SESSION_ID_PLACEHOLDER = "openbot-session-id";

function needsCommandCodeSession(endpoint: CustomProviderConfig): boolean {
  const host = URL.parse(endpoint.baseUrl)?.hostname ?? "";
  if (host !== "commandcode.ai" && !host.endsWith(".commandcode.ai")) return false;
  const name = COMMAND_CODE_SESSION_HEADER.toLowerCase();
  return !endpoint.headers.some((header) => header.name.toLowerCase() === name);
}

function requestHeaders(endpoint: CustomProviderConfig): Readonly<Record<string, string>> {
  return {
    ...Object.fromEntries(endpoint.headers.map((header) => [header.name, header.value])),
    ...(needsCommandCodeSession(endpoint) ? { [COMMAND_CODE_SESSION_HEADER]: SESSION_ID_PLACEHOLDER } : {}),
  };
}

interface PiModelPayload {
  readonly id: string;
  readonly name: string;
  readonly contextWindow: number;
  readonly servedWindow?: number;
  readonly maxTokens: number;
  readonly thinkingLevelMap?: PiThinkingLevelMap;
  readonly input: readonly ("text" | "image")[];
}

type PiThinkingLevelMap = Readonly<
  Record<"off" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max", CustomProviderReasoningEffort | null>
>;

function thinkingLevelMap(
  efforts: readonly CustomProviderReasoningEffort[],
  api: EndpointPayload["api"],
): PiThinkingLevelMap {
  const accepted = (effort: CustomProviderReasoningEffort) => (efforts.includes(effort) ? effort : null);
  const acceptedAboveHigh = (effort: CustomProviderReasoningEffort) =>
    api === "google-generative-ai" ? null : accepted(effort);
  return {
    off: accepted("none"),
    minimal: accepted("minimal"),
    low: accepted("low"),
    medium: accepted("medium"),
    high: accepted("high"),
    xhigh: acceptedAboveHigh("xhigh"),
    max: acceptedAboveHigh("max"),
  };
}

const SOURCE = `import { readFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

${OVERSIZED_REQUEST_SOURCE}
const CHILD_REGISTRY = Symbol.for("pi-subagents.required-child-extensions.v1");

function ownPath() {
  try {
    return realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return undefined;
  }
}

function savedPayload(extensionPath) {
  if (!extensionPath) return undefined;
  try {
    return readFileSync(join(dirname(extensionPath), "${PAYLOAD_FILE}"), "utf8");
  } catch {
    return undefined;
  }
}

function childRegistry() {
  const existing = globalThis[CHILD_REGISTRY];
  if (existing === undefined) {
    const created = { version: 1, bySession: new Map() };
    globalThis[CHILD_REGISTRY] = created;
    return created;
  }
  return existing?.version === 1 && existing.bySession instanceof Map ? existing : undefined;
}

function loadInSubagents(pi, extensionPath) {
  let registered;
  pi.on("session_start", (_event, ctx) => {
    try {
      const sessionId = ctx.sessionManager.getSessionId();
      const registry = childRegistry();
      if (!extensionPath || !sessionId || !registry || registry.bySession.has(sessionId)) return;
      const snapshot = Object.freeze([Object.freeze({ id: "${CHILD_EXTENSION_ID}", path: extensionPath })]);
      registry.bySession.set(sessionId, snapshot);
      registered = { registry, sessionId, snapshot };
    } catch {
      registered = undefined;
    }
  });
  pi.on("session_shutdown", () => {
    if (registered && registered.registry.bySession.get(registered.sessionId) === registered.snapshot)
      registered.registry.bySession.delete(registered.sessionId);
    registered = undefined;
  });
}

function sendSessionId(pi) {
  pi.on("before_provider_headers", (event, ctx) => {
    if (event.headers["${COMMAND_CODE_SESSION_HEADER}"] === "${SESSION_ID_PLACEHOLDER}")
      event.headers["${COMMAND_CODE_SESSION_HEADER}"] = ctx.sessionManager.getSessionId();
  });
}

function servedWindows(endpoints) {
  return new Map(
    endpoints.flatMap((endpoint) =>
      endpoint.models.flatMap((model) =>
        model.servedWindow === undefined ? [] : [[endpoint.id + "/" + model.id, model.servedWindow]],
      ),
    ),
  );
}

function compactWithinServedWindow(served) {
  const settingsManager = PiHost.SettingsManager?.prototype;
  const savedSettings = settingsManager?.getCompactionSettings;
  if (typeof savedSettings !== "function") return;
  settingsManager.getCompactionSettings = function (model) {
    const settings = savedSettings.call(this, model);
    const window = served.get(model?.provider + "/" + model?.id);
    if (window === undefined) return settings;
    return {
      ...settings,
      reserveTokens: Math.min(settings.reserveTokens, Math.floor(window * ${SERVED_RESERVE_SHARE})),
      keepRecentTokens: Math.min(settings.keepRecentTokens, Math.floor(window * ${SERVED_KEEP_SHARE})),
    };
  };
}

function shortened(text, characters) {
  if (text.length <= characters) return text;
  const half = Math.floor(characters / 2);
  const omitted = text.length - 2 * half;
  const short = text.slice(0, half) + "\\n[... " + omitted + " characters omitted ...]\\n" + text.slice(-half);
  return short.length < text.length ? short : text;
}

function sentItem(item) {
  if (item?.type !== "toolCall") return item;
  const { id, name } = item;
  return { id, type: "function", function: { name, arguments: JSON.stringify(item.arguments) } };
}

function sentTokens(message) {
  const { role, content, toolCallId } = message;
  if (content === undefined) return requestTokens(message);
  return requestTokens({ role, toolCallId, content: Array.isArray(content) ? content.map(sentItem) : content });
}

const isPicture = (value) => value?.type === "image" || isMedia(value);

function withShortStrings(value, characters, isKept = isPicture) {
  if (isKept(value)) return value;
  if (typeof value === "string") return shortened(value, characters);
  if (Array.isArray(value)) return value.map((item) => withShortStrings(item, characters, isKept));
  if (!value || typeof value !== "object") return value;
  if (isKept === isPicture && value.type === "toolCall")
    return { ...value, arguments: withShortStrings(value.arguments, characters, () => false) };
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, withShortStrings(item, characters, isKept)]),
  );
}

function withOneShortText(content, characters) {
  if (!Array.isArray(content)) return withShortStrings(content, characters);
  const texts = content.filter(({ type }) => type === "text");
  const text = shortened(texts.map((item) => item.text).join("\\n"), characters);
  return content.flatMap((item) => {
    if (item.type === "toolCall") {
      const whole = JSON.stringify(item.arguments);
      const short = shortened(whole, characters);
      return [short === whole ? item : { ...item, arguments: { shortened: short } }];
    }
    if (item.type !== "text") return [withShortStrings(item, characters)];
    return item === texts[0] ? [{ type: "text", text }] : [];
  });
}

function shortCopy(message, tokens) {
  let copy = message;
  for (const shortContent of [withShortStrings, withOneShortText])
    for (let characters = tokens * 3; sentTokens(copy) > tokens && characters >= ${SHORTEST_STRING}; characters /= 2)
      copy = { ...message, content: shortContent(message.content, Math.floor(characters)) };
  return copy;
}

function shortCopies(messages, itemTokens, fits, isKept = () => false) {
  let copies = messages;
  for (let tokens = itemTokens; !fits(copies) && tokens >= ${SMALLEST_ITEM_TOKENS}; tokens /= 2)
    copies = messages.map((message) => (isKept(message) ? message : shortCopy(message, Math.floor(tokens))));
  return copies;
}

function summarizeInParts(pi, served) {
  pi.on("session_before_compact", ({ preparation, branchEntries }, ctx) => {
    const window = served.get(ctx.model?.provider + "/" + ctx.model?.id);
    if (window === undefined) return;
    const previousTokens = requestTokens(preparation.previousSummary ?? "");
    const partTokens = Math.max(${SMALLEST_ITEM_TOKENS}, Math.floor(window * ${SERVED_SUMMARY_SHARE}) - previousTokens);
    const summaryTokens = (message) =>
      message.role === "toolResult"
        ? Math.min(sentTokens(message), ${SUMMARY_TOOL_RESULT_TOKENS})
        : sentTokens(message);
    const fitsPart = (part) => part.reduce((sum, message) => sum + summaryTokens(message), 0) <= partTokens;
    const messages = [...preparation.messagesToSummarize, ...preparation.turnPrefixMessages];
    let tokens = 0;
    let partEnd = 0;
    for (const [index, message] of messages.entries()) {
      const startsPart = index > 0 && (message.role === "user" || message.role === "assistant");
      if (startsPart && (tokens <= partTokens || partEnd === 0)) partEnd = index;
      if (partEnd > 0 && tokens > partTokens) break;
      tokens += summaryTokens(message);
    }
    const firstKept =
      tokens > partTokens && partEnd > 0
        ? branchEntries.find((entry) => entry.message === messages[partEnd])
        : undefined;
    if (firstKept) {
      preparation.firstKeptEntryId = firstKept.id;
      preparation.messagesToSummarize = messages.slice(0, partEnd);
      preparation.turnPrefixMessages = [];
      preparation.isSplitTurn = false;
    }
    preparation.messagesToSummarize = shortCopies(preparation.messagesToSummarize, partTokens, fitsPart);
    preparation.turnPrefixMessages = shortCopies(preparation.turnPrefixMessages, partTokens, fitsPart);
  });
}

function setupTokensOf(pi, ctx) {
  const active = new Set(pi.getActiveTools());
  const tools = pi
    .getAllTools()
    .filter(({ name }) => active.has(name))
    .map(({ name, description, parameters }) => ({
      type: "function",
      function: { name, description, parameters, strict: false },
    }));
  return requestTokens([ctx.getSystemPrompt(), tools]);
}

function refuseOversizedRequests(pi, served) {
  let measuredSetupTokens;
  pi.on("context", ({ messages }, ctx) => {
    const window = served.get(ctx.model?.provider + "/" + ctx.model?.id);
    if (window === undefined) return undefined;
    const setupTokens = measuredSetupTokens ?? setupTokensOf(pi, ctx);
    const requestLimit = window * ${SERVED_REQUEST_SHARE};
    const fitsWindow = (copies) =>
      copies.reduce((sum, message) => sum + sentTokens(message), setupTokens) <= requestLimit;
    if (fitsWindow(messages)) return undefined;
    const newestQuestion = messages.findLast((message) => message.role === "user");
    const isKept = (message) => message === newestQuestion;
    return { messages: shortCopies(messages, window * ${SERVED_KEEP_SHARE}, fitsWindow, isKept) };
  });
  pi.on("before_provider_request", (event, ctx) => {
    const window = served.get(ctx.model?.provider + "/" + ctx.model?.id);
    if (window === undefined) return undefined;
    const { messages = [], ...setup } = event.payload;
    const setupMessages = messages.filter(({ role }) => role === "system" || role === "developer");
    if (setup.tools?.length) measuredSetupTokens = requestTokens([setup, setupMessages]);
    const oversized = oversizedRequest(event.payload, window);
    if (!oversized) return undefined;
    return {
      ...event.payload,
      toJSON() {
        throw oversized;
      },
    };
  });
}

export default function (pi) {
  const extensionPath = ownPath();
  const slot = Symbol.for("openbot.pi.customEndpoints");
  globalThis[slot] ??= savedPayload(extensionPath);
  const payload = globalThis[slot];
  if (!payload) return;
  loadInSubagents(pi, extensionPath);
  sendSessionId(pi);
  const literal = (value) => value.replaceAll("$", "$$$$").replace(/^!/, "$$!");
  const endpoints = JSON.parse(payload);
  const served = servedWindows(endpoints);
  if (served.size > 0) {
    compactWithinServedWindow(served);
    summarizeInParts(pi, served);
    refuseOversizedRequests(pi, served);
  }
  for (const endpoint of endpoints) {
    pi.registerProvider(endpoint.id, {
      name: endpoint.name,
      baseUrl: endpoint.baseUrl,
      api: endpoint.api,
      apiKey: endpoint.apiKey ? literal(endpoint.apiKey) : "openbot",
      ...(endpoint.authHeader ? { authHeader: true } : {}),
      headers: Object.fromEntries(Object.entries(endpoint.headers).map(([name, value]) => [name, literal(value)])),
      models: endpoint.models.map((model) => ({
        type: "chat",
        id: model.id,
        name: model.name,
        reasoning: model.thinkingLevelMap !== undefined,
        ...(model.thinkingLevelMap ? { thinkingLevelMap: model.thinkingLevelMap } : {}),
        input: model.input,
        ...(endpoint.compat ? { compat: endpoint.compat } : {}),
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: model.contextWindow,
        maxTokens: model.maxTokens,
      })),
    });
  }
}
`;

function payload(endpoint: CustomProviderConfig): EndpointPayload {
  const piApi = piEndpoint(endpoint);
  return {
    id: endpoint.id,
    name: endpoint.name,
    ...piApi,
    apiKey: endpoint.apiKey,
    authHeader: piApi.api === "openai-completions" && Boolean(endpoint.apiKey),
    headers: requestHeaders(endpoint),
    models: endpoint.models.map((model) => {
      const contextWindow = model.contextWindow ?? DEFAULT_CONTEXT_WINDOW;
      const servedWindow = endpoint.servedWindows?.get(model.id);
      return {
        id: model.id,
        name: model.name,
        contextWindow,
        ...(servedWindow === undefined ? {} : { servedWindow }),
        maxTokens: customModelOutputLimit(model, contextWindow),
        ...(model.reasoningEfforts?.length
          ? { thinkingLevelMap: thinkingLevelMap(model.reasoningEfforts, piApi.api) }
          : {}),
        input: model.inputs?.includes("image") ? ["text", "image"] : ["text"],
      };
    }),
  };
}

export function piCustomEndpointSecrets(endpoints: readonly CustomProviderConfig[]): string[] {
  return customProviderSecretValues(endpoints.filter((endpoint) => endpoint.models.length > 0));
}

export const createPiCustomEndpointExtension = Effect.fn("PiCustomEndpoints.createExtension")(function* (
  endpoints: readonly CustomProviderConfig[],
  directory?: string,
) {
  const usable = endpoints.filter((endpoint) => endpoint.models.length > 0);
  if (usable.length === 0) return null;
  const folder = yield* folders.make(directory);
  const path = join(folder, EXTENSION_FILE);
  const json = JSON.stringify(usable.map(payload));
  const host = usable.some((endpoint) => endpoint.servedWindows) ? PI_HOST_IMPORT : NO_PI_HOST;
  yield* providerCall(async () => {
    await writeFile(path, `${host}\n${SOURCE}`, { mode: 0o600 });
    await writeFile(join(folder, PAYLOAD_FILE), json, { mode: 0o600 });
  }).pipe(Effect.onError(() => folders.remove(folder).pipe(Effect.orDie)));
  return {
    path,
    environment: {},
    secrets: piCustomEndpointSecrets(usable),
    close: () => folders.remove(folder),
  } satisfies PiMcpExtension;
});
