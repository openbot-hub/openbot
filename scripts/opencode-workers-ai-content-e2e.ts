import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { composedCustomModelId } from "@openbot/contracts/ipc";
import { type CustomProviderConfig, openCodeConfigEnv } from "../src/backend/opencode-config";
import { getArray, getString, isRecord } from "../src/backend/protocol";

const OUT = resolve(import.meta.dirname, "../.openbot-build/opencode-workers-ai-content-e2e");
const binaryArgument = process.argv[2] ?? process.env.OPENBOT_OPENCODE_PATH;
if (!binaryArgument) throw new Error("Give the OpenCode binary as the first argument or in OPENBOT_OPENCODE_PATH.");
const binary: string = binaryArgument;
const version = execFileSync(binary, ["--version"], { encoding: "utf8" })
  .trim()
  .replace(/^(?:opencode\s+)?v?/iu, "");
const firstMajor = Number.parseInt(version, 10) < 2;

const WORKERS_AI_URL = "https://api.cloudflare.com/client/v4/accounts/test/ai/v1";
const ROUTER_URL = "http://127.0.0.1:20128/v1";
const WORKERS_AI_MODEL = "@cf/openai/gpt-oss-120b";
const ROUTED_MODEL = `cf/${WORKERS_AI_MODEL}`;
const OTHER_MODEL = "lab/model";
const KEY = "workers-ai-test-key";
const HEADER = { name: "x-e2e-header", value: "e2e-value" } as const;
const EFFORT = "high";
const MAX_OUTPUT = 12_345;
const REPLY = "e2e reply";
const CLOUDFLARE_TOKENS = {
  CLOUDFLARE_API_KEY: "user-token-1",
  CLOUDFLARE_WORKERS_AI_TOKEN: "user-token-2",
  CLOUDFLARE_API_TOKEN: "user-token-3",
} as const;

type ContentKind = "text" | "empty" | "null" | "array" | "missing";

interface CapturedRequest {
  readonly refused: boolean;
  readonly model: string | null;
  readonly authorization: "key" | "other" | "none";
  readonly header: boolean;
  readonly outputLimit: unknown;
  readonly effort: string | null;
  readonly toolCallContent: readonly ContentKind[];
}

function contentKind(message: unknown): ContentKind {
  if (!isRecord(message) || !("content" in message)) return "missing";
  if (message.content === null) return "null";
  if (Array.isArray(message.content)) return "array";
  return message.content === "" ? "empty" : "text";
}

function sse(response: ServerResponse, model: unknown, choices: readonly unknown[]): void {
  response.writeHead(200, { "content-type": "text/event-stream" });
  for (const choice of choices)
    response.write(
      `data: ${JSON.stringify({ id: "c1", object: "chat.completion.chunk", created: 0, model, choices: [choice] })}\n\n`,
    );
  response.end("data: [DONE]\n\n");
}

function answer(
  request: IncomingMessage,
  response: ServerResponse,
  body: unknown,
  refusesNull: boolean,
): CapturedRequest {
  const messages = getArray(body, "messages");
  const refusedAt = messages.findIndex((message) => ["null", "missing"].includes(contentKind(message)));
  const refused = refusesNull && refusedAt >= 0;
  const model = getString(body, "model") ?? null;
  const { authorization } = request.headers;
  const captured: CapturedRequest = {
    refused,
    model,
    authorization: authorization === `Bearer ${KEY}` ? "key" : authorization ? "other" : "none",
    header: request.headers[HEADER.name] === HEADER.value,
    outputLimit: isRecord(body) ? (body.max_completion_tokens ?? body.max_tokens) : null,
    effort: getString(body, "reasoning_effort") ?? null,
    toolCallContent: messages.filter((message) => getArray(message, "tool_calls").length > 0).map(contentKind),
  };
  if (refused) {
    const message = `AiError: Bad input: Error: oneOf at '/' not met, 0 matches: Type mismatch of '/messages/${refusedAt}/content', 'string' not in 'null'`;
    response.writeHead(400, { "content-type": "application/json" });
    response.end(JSON.stringify({ errors: [{ message, code: 5006 }], success: false, result: {}, messages: [] }));
  } else if (messages.some((message) => getString(message, "role") === "tool")) {
    sse(response, model, [
      { index: 0, delta: { role: "assistant", content: REPLY }, finish_reason: null },
      { index: 0, delta: {}, finish_reason: "stop" },
    ]);
  } else {
    const call = {
      index: 0,
      id: "call1",
      type: "function",
      function: { name: "glob", arguments: JSON.stringify({ pattern: "*" }) },
    };
    sse(response, model, [
      { index: 0, delta: { role: "assistant", tool_calls: [call] }, finish_reason: null },
      { index: 0, delta: {}, finish_reason: "tool_calls" },
    ]);
  }
  return captured;
}

const root = await mkdtemp(join(tmpdir(), "openbot-opencode-workers-ai-"));

interface CaseInput {
  readonly name: string;
  readonly provider: CustomProviderConfig;
  readonly model: string;
  readonly refusesNull: boolean;
  readonly withoutFix?: boolean;
}

interface CaseReport {
  readonly name: string;
  readonly requests: readonly CapturedRequest[];
  readonly answered: boolean;
}

function configFor(provider: CustomProviderConfig, baseURL: string, withoutFix: boolean): string {
  const content = openCodeConfigEnv({ permission: { "*": "allow" } }, () => [provider], null).OPENCODE_CONFIG_CONTENT;
  assert.ok(content, "no OpenCode config layer");
  const config = JSON.parse(content);
  config.provider[provider.id].options.baseURL = baseURL;
  if (withoutFix) delete config.providers;
  else if (config.providers) config.providers[provider.id].settings.baseURL = baseURL;
  return JSON.stringify(config);
}

async function runCase(input: CaseInput): Promise<CaseReport> {
  const requests: CapturedRequest[] = [];
  const server = createServer((request, response) => {
    let body = "";
    request.on("data", (chunk) => {
      body += chunk;
    });
    request.on("end", () => {
      requests.push(answer(request, response, body ? JSON.parse(body) : null, input.refusesNull));
    });
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const address = server.address();
  assert.ok(address && typeof address === "object", "the fake server has no port");
  const home = join(root, input.name);
  mkdirSync(home, { recursive: true });
  const model = composedCustomModelId(input.provider.id, input.model);
  const saved = input.provider.models.find((candidate) => candidate.id === input.model);
  const effort = saved?.reasoningEfforts ? EFFORT : null;
  const child = spawn(
    binary,
    [
      "run",
      ...(firstMajor ? [] : ["--standalone", "--auto"]),
      "--format",
      "json",
      "--model",
      effort && !firstMajor ? `${model}#${effort}` : model,
      ...(effort && firstMajor ? ["--variant", effort] : []),
      "List the files.",
    ],
    {
      cwd: home,
      env: {
        PATH: process.env.PATH,
        HOME: home,
        XDG_CONFIG_HOME: join(home, ".config"),
        XDG_DATA_HOME: join(home, ".local/share"),
        XDG_CACHE_HOME: join(home, ".cache"),
        XDG_STATE_HOME: join(home, ".local/state"),
        OPENCODE_CONFIG_CONTENT: configFor(
          input.provider,
          `http://127.0.0.1:${address.port}/v1`,
          input.withoutFix === true,
        ),
        OPENCODE_DISABLE_AUTOUPDATE: "1",
        ...CLOUDFLARE_TOKENS,
      },
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 50_000,
    },
  );
  let stdout = "";
  child.stdout.on("data", (chunk) => {
    stdout += chunk;
  });
  await new Promise((done) => child.on("close", done));
  server.closeAllConnections();
  server.close();
  return { name: input.name, requests, answered: stdout.includes(REPLY) };
}

const workersAi: CustomProviderConfig = {
  id: "workers",
  name: "Workers AI",
  baseUrl: WORKERS_AI_URL,
  apiKey: KEY,
  headers: [HEADER],
  models: [
    {
      id: WORKERS_AI_MODEL,
      name: "GPT-OSS",
      contextWindow: 131_072,
      maxOutput: MAX_OUTPUT,
      reasoningEfforts: ["low", EFFORT],
    },
  ],
};
const router: CustomProviderConfig = {
  id: "router",
  name: "Local router",
  baseUrl: ROUTER_URL,
  apiKey: null,
  headers: [],
  models: [
    { id: ROUTED_MODEL, name: "GPT-OSS" },
    { id: OTHER_MODEL, name: "Lab model" },
  ],
};

function nativeProviderIds(provider: CustomProviderConfig): string[] {
  const content = openCodeConfigEnv({}, () => [provider], null).OPENCODE_CONFIG_CONTENT;
  return Object.keys(JSON.parse(content ?? "{}").providers ?? {});
}

const report: { binary: string; version: string; cases: readonly CaseReport[]; result: "pass" | "fail" } = {
  binary,
  version,
  cases: [],
  result: "fail",
};
try {
  assert.deepEqual(nativeProviderIds({ ...router, models: [{ id: OTHER_MODEL, name: "Lab model" }] }), []);

  const reports = await Promise.all([
    runCase({ name: "workers-ai", provider: workersAi, model: WORKERS_AI_MODEL, refusesNull: true }),
    runCase({ name: "routed", provider: router, model: ROUTED_MODEL, refusesNull: true }),
    runCase({ name: "other-model", provider: router, model: OTHER_MODEL, refusesNull: false }),
    runCase({
      name: "without-fix",
      provider: workersAi,
      model: WORKERS_AI_MODEL,
      refusesNull: true,
      withoutFix: true,
    }),
  ]);
  report.cases = reports;
  const [direct, routed, other, control] = reports;

  for (const turn of [direct, routed]) {
    assert.ok(turn.answered, `${turn.name}: the turn did not finish after the tool call`);
    assert.ok(
      turn.requests.every((request) => !request.refused),
      `${turn.name}: a request was refused`,
    );
    assert.deepEqual(turn.requests.at(-1)?.toolCallContent, ["empty"], `${turn.name}: content of the tool call`);
  }
  for (const request of direct.requests) {
    assert.equal(request.model, WORKERS_AI_MODEL, "workers-ai: model");
    assert.equal(request.authorization, "key", "workers-ai: key");
    assert.ok(request.header, "workers-ai: saved header");
    assert.equal(request.outputLimit, MAX_OUTPUT, "workers-ai: saved output cap");
    assert.equal(request.effort, EFFORT, "workers-ai: saved effort");
  }
  for (const request of [...routed.requests, ...other.requests])
    assert.equal(
      request.authorization,
      "none",
      "router: a Cloudflare token of the user reached an endpoint with no key",
    );
  assert.ok(other.answered, "other-model: the turn did not finish");
  assert.deepEqual(other.requests.at(-1)?.toolCallContent, [firstMajor ? "empty" : "null"], "other-model: content");
  assert.equal(control.answered, firstMajor, "without-fix: the control does not show the fault of OpenCode 2");
  report.result = "pass";
} finally {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, `report-${version}.json`), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
}
process.stdout.write(`OpenCode ${version}: ${report.result}. Report: ${join(OUT, `report-${version}.json`)}\n`);
