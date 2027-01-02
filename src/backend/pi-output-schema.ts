import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { providerCall } from "./provider-client-effects";
import { isStrictOutputSchema, portableOutputSchema } from "./structured-output";

const EXTENSION_FILE = "output-schema.mjs";
const SCHEMA_FILE = "output-schema.json";
const SCHEMA_NAME = "openbot_output";

const EXTENSION_SOURCE = `import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const FALLBACK_INSTALLED = Symbol.for("openbot.pi.outputSchemaFallback");
const FALLBACK_STATE = Symbol.for("openbot.pi.outputSchemaState");
const SCHEMA_NAME = "${SCHEMA_NAME}";
const NON_SCHEMA_ERROR = /\\b(?:context[_\\s-]?length|maximum context|too many tokens|token limit|invalid[_\\s-]?api[_\\s-]?key|unauthorized|authentication|model[_\\s-]?not[_\\s-]?found|rate[_\\s-]?limit|insufficient[_\\s-]?quota|credit balance|billing)/i;
const SCHEMA_ERROR = /\\b(?:response[_\\s-]?format|json[_\\s-]?schema|output[_\\s-]?config|output[_\\s-]?format|response[_\\s-]?schema|responseJsonSchema|responseMimeType|response_mime_type|text\\.format|structured[_\\s-]?outputs?|grammar|maxLength|minLength|maxItems|minItems|additionalProperties|anyOf|too many states|schema (?:is )?too complex|constraint that has too many)\\b/i;

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readConfig() {
  try {
    const folder = dirname(fileURLToPath(import.meta.url));
    const parsed = JSON.parse(readFileSync(join(folder, "${SCHEMA_FILE}"), "utf8"));
    return isRecord(parsed) && isRecord(parsed.full) && isRecord(parsed.portable) ? parsed : null;
  } catch {
    return null;
  }
}

function detectDialect(payload, ctx) {
  const api = typeof ctx?.model?.api === "string" ? ctx.model.api : "";
  if (api === "openai-completions" || api === "mistral-conversations") return "openai-completions";
  if (api === "openai-responses" || api === "openai-codex-responses") return "openai-responses";
  if (api === "google-generative-ai" || api === "google-vertex") return "google-generative-ai";
  if (api === "anthropic-messages") return "anthropic-messages";
  if (api) return null;
  if (Array.isArray(payload.input)) return "openai-responses";
  if (Array.isArray(payload.contents)) return "google-generative-ai";
  if (Array.isArray(payload.messages) && !("system" in payload)) return "openai-completions";
  return null;
}

function applySchema(payload, dialect, config, mode) {
  if (mode === "none" || !dialect) return undefined;
  if (Array.isArray(payload.tools) && payload.tools.length > 0) return undefined;
  if (dialect === "openai-completions") {
    if (payload.response_format !== undefined) return undefined;
    const schema = mode === "portable" ? config.portable : config.full;
    return {
      ...payload,
      response_format: {
        type: "json_schema",
        json_schema: { name: SCHEMA_NAME, strict: config.strict === true, schema },
      },
    };
  }
  if (dialect === "openai-responses") {
    if (isRecord(payload.text) && payload.text.format !== undefined) return undefined;
    return {
      ...payload,
      text: {
        ...(isRecord(payload.text) ? payload.text : {}),
        format: { type: "json_schema", name: SCHEMA_NAME, strict: config.strict === true, schema: config.portable },
      },
    };
  }
  if (dialect === "google-generative-ai") {
    const targetKey = !isRecord(payload.config) && isRecord(payload.generationConfig) ? "generationConfig" : "config";
    const existing = isRecord(payload[targetKey]) ? payload[targetKey] : {};
    if (existing.responseJsonSchema !== undefined || existing.responseSchema !== undefined) return undefined;
    const schema = mode === "portable" ? config.portable : config.full;
    return {
      ...payload,
      [targetKey]: {
        ...existing,
        responseMimeType: "application/json",
        responseJsonSchema: schema,
      },
    };
  }
  if (dialect === "anthropic-messages") {
    if (isRecord(payload.output_config) && payload.output_config.format !== undefined) return undefined;
    return {
      ...payload,
      output_config: {
        ...(isRecord(payload.output_config) ? payload.output_config : {}),
        format: { type: "json_schema", schema: config.portable },
      },
    };
  }
  return undefined;
}

function injectedDialect(payload, state) {
  if (
    isRecord(payload.response_format) &&
    payload.response_format.type === "json_schema" &&
    isRecord(payload.response_format.json_schema) &&
    payload.response_format.json_schema.name === SCHEMA_NAME
  )
    return "openai-completions";
  if (
    isRecord(payload.text) &&
    isRecord(payload.text.format) &&
    payload.text.format.type === "json_schema" &&
    payload.text.format.name === SCHEMA_NAME
  )
    return "openai-responses";
  if (
    state.activeDialects.has("google-generative-ai") &&
    ((isRecord(payload.generationConfig) && payload.generationConfig.responseJsonSchema !== undefined) ||
      (isRecord(payload.config) && payload.config.responseJsonSchema !== undefined))
  )
    return "google-generative-ai";
  if (
    state.activeDialects.has("anthropic-messages") &&
    isRecord(payload.output_config) &&
    isRecord(payload.output_config.format) &&
    payload.output_config.format.type === "json_schema"
  )
    return "anthropic-messages";
  return null;
}

function withPortableSchema(payload, dialect, config) {
  if (dialect === "openai-completions" && isRecord(payload.response_format) && isRecord(payload.response_format.json_schema))
    return {
      ...payload,
      response_format: {
        ...payload.response_format,
        json_schema: { ...payload.response_format.json_schema, schema: config.portable },
      },
    };
  if (dialect === "google-generative-ai") {
    if (isRecord(payload.generationConfig) && payload.generationConfig.responseJsonSchema !== undefined)
      return {
        ...payload,
        generationConfig: { ...payload.generationConfig, responseJsonSchema: config.portable },
      };
    if (isRecord(payload.config) && payload.config.responseJsonSchema !== undefined)
      return {
        ...payload,
        config: { ...payload.config, responseJsonSchema: config.portable },
      };
  }
  return null;
}

function withoutSchema(payload, dialect) {
  if (dialect === "openai-completions") {
    const { response_format: _removed, ...rest } = payload;
    return rest;
  }
  if (dialect === "openai-responses" && isRecord(payload.text)) {
    const { format: _removed, ...text } = payload.text;
    const { text: _oldText, ...rest } = payload;
    return Object.keys(text).length > 0 ? { ...rest, text } : rest;
  }
  if (dialect === "google-generative-ai") {
    if (isRecord(payload.generationConfig) && payload.generationConfig.responseJsonSchema !== undefined) {
      const { responseJsonSchema: _schema, responseMimeType: _mime, ...generationConfig } = payload.generationConfig;
      const { generationConfig: _oldConfig, ...rest } = payload;
      return Object.keys(generationConfig).length > 0 ? { ...rest, generationConfig } : rest;
    }
    if (isRecord(payload.config) && payload.config.responseJsonSchema !== undefined) {
      const { responseJsonSchema: _schema, responseMimeType: _mime, ...configSection } = payload.config;
      const { config: _oldConfig, ...rest } = payload;
      return Object.keys(configSection).length > 0 ? { ...rest, config: configSection } : rest;
    }
  }
  if (dialect === "anthropic-messages" && isRecord(payload.output_config)) {
    const { format: _removed, ...outputConfig } = payload.output_config;
    const { output_config: _oldConfig, ...rest } = payload;
    return Object.keys(outputConfig).length > 0 ? { ...rest, output_config: outputConfig } : rest;
  }
  return payload;
}

function headersWithoutContentLength(headers) {
  if (headers === undefined) return undefined;
  const next = new Headers(headers);
  next.delete("content-length");
  return next;
}

function installFallbackFetch(state) {
  globalThis[FALLBACK_STATE] = state;
  if (globalThis[FALLBACK_INSTALLED]) return;
  globalThis[FALLBACK_INSTALLED] = true;
  const send = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    let response = await send(input, init);
    const active = globalThis[FALLBACK_STATE];
    if (!active?.config || active.mode === "none") return response;
    if ((response.status !== 400 && response.status !== 422) || typeof init?.body !== "string") return response;
    let payload;
    try {
      payload = JSON.parse(init.body);
    } catch {
      return response;
    }
    if (!isRecord(payload)) return response;
    const dialect = injectedDialect(payload, active);
    if (!dialect) return response;
    let usedPortable =
      active.mode === "portable" ||
      dialect === "openai-responses" ||
      dialect === "anthropic-messages" ||
      active.config.hasBounds !== true;
    for (let attempt = 0; attempt < 2 && (response.status === 400 || response.status === 422); attempt += 1) {
      const errorText = await response
        .clone()
        .text()
        .catch(() => "");
      if (NON_SCHEMA_ERROR.test(errorText) || !SCHEMA_ERROR.test(errorText)) return response;
      let nextPayload = null;
      if (!usedPortable) {
        nextPayload = withPortableSchema(payload, dialect, active.config);
        usedPortable = true;
        if (nextPayload) active.mode = "portable";
      }
      if (!nextPayload) {
        nextPayload = withoutSchema(payload, dialect);
        active.mode = "none";
      }
      await response.body?.cancel();
      const headers = headersWithoutContentLength(init.headers);
      response = await send(input, {
        ...init,
        ...(headers ? { headers } : {}),
        body: JSON.stringify(nextPayload),
      });
      payload = nextPayload;
      if (active.mode === "none") break;
    }
    return response;
  };
}

export default function (pi) {
  const config = readConfig();
  if (!config) return;
  const state = { config, mode: "full", activeDialects: new Set() };
  installFallbackFetch(state);
  pi.on("before_provider_request", (event, ctx) => {
    const payload = event?.payload;
    if (!isRecord(payload)) return undefined;
    const dialect = detectDialect(payload, ctx);
    const next = applySchema(payload, dialect, state.config, state.mode);
    if (next && dialect) state.activeDialects.add(dialect);
    return next;
  });
}
`;

export const writePiOutputSchemaExtension = Effect.fn("PiOutputSchema.writeExtension")(function* (
  folder: string,
  outputSchema: DynamicRecord,
) {
  const portable = portableOutputSchema(outputSchema);
  const strict = isStrictOutputSchema(outputSchema);
  const hasBounds = JSON.stringify(outputSchema) !== JSON.stringify(portable);
  const extensionPath = join(folder, EXTENSION_FILE);
  const schemaPath = join(folder, SCHEMA_FILE);
  const payload = JSON.stringify({ full: outputSchema, portable, strict, hasBounds });
  yield* providerCall(async () => {
    await writeFile(schemaPath, payload, { mode: 0o600 });
    await writeFile(extensionPath, EXTENSION_SOURCE, { mode: 0o600 });
  });
  return extensionPath;
});
