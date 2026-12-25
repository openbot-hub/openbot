import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createServer as createTcpServer } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import type { CustomProviderReasoningEffort } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import type { AgentClient } from "../src/backend/agent-client";
import { resolveOpencodeCli } from "../src/backend/cli";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { type CustomProviderConfig, openCodeConfigEnv } from "../src/backend/opencode-config";
import { getArray, getRecord, getString, isRecord } from "../src/backend/protocol";
import { requireProviderDriver } from "../src/backend/provider-drivers";
import { runTurn, startThread, stopClients } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/opencode-azure-responses-e2e");
const binaryArgument = process.argv[2] ?? process.env.OPENBOT_OPENCODE_PATH;
if (!binaryArgument) throw new Error("Give the OpenCode binary as the first argument or in OPENBOT_OPENCODE_PATH.");
const binary: string = binaryArgument;

const MODEL = "gpt-6-luna";
const root = await mkdtemp(join(tmpdir(), "openbot-opencode-azure-"));

const ENV_OPENAI_KEY = "openai-env-key";

interface CapturedRequest {
  readonly path: string;
  readonly status: number;
  readonly authorization: string | null;
  readonly store: unknown;
  readonly effort: string | null;
  readonly summary: string | null;
}
const requests: CapturedRequest[] = [];

const EFFORT_MODEL = "gpt-6.2-sol";
const MODELS_WITHOUT_SUMMARY = ["o3", "o3-mini", "team-deployment"];
const SUMMARY_REFUSED =
  "Your organization must be verified to generate reasoning summaries. If you just verified, it can take up to 15 minutes for access to propagate.";
const REFUSALS = [
  {
    id: "effort-refused",
    message: `Unsupported value: 'minimal' is not supported with the '${EFFORT_MODEL}' model. Supported values are: 'low', 'medium', 'high', 'xhigh', and 'max'.`,
    namesEfforts: true,
  },
  {
    id: "verbosity-refused",
    message: `Unsupported value: 'low' is not supported with the '${EFFORT_MODEL}' model. Supported values are: 'medium'.`,
    namesEfforts: false,
  },
] as const;

function sse(response: ServerResponse, events: readonly (readonly [string | null, unknown])[]): void {
  response.writeHead(200, { "content-type": "text/event-stream" });
  for (const [event, data] of events)
    response.write(
      `${event ? `event: ${event}\n` : ""}data: ${typeof data === "string" ? data : JSON.stringify(data)}\n\n`,
    );
  response.end();
}

function responsesStream(response: ServerResponse): void {
  const item = { id: "msg_1", type: "message", role: "assistant", status: "in_progress", content: [] };
  const part = { type: "output_text", text: "", annotations: [] };
  const done = { ...item, status: "completed", content: [{ ...part, text: "ok" }] };
  const base = { id: "resp_1", object: "response", created_at: 0, model: MODEL, output: [] };
  const usage = { input_tokens: 10, output_tokens: 1, total_tokens: 11 };
  sse(response, [
    ["response.created", { type: "response.created", response: { ...base, status: "in_progress" } }],
    ["response.output_item.added", { type: "response.output_item.added", output_index: 0, item }],
    [
      "response.content_part.added",
      { type: "response.content_part.added", item_id: "msg_1", output_index: 0, content_index: 0, part },
    ],
    [
      "response.output_text.delta",
      { type: "response.output_text.delta", item_id: "msg_1", output_index: 0, content_index: 0, delta: "ok" },
    ],
    ["response.output_item.done", { type: "response.output_item.done", output_index: 0, item: done }],
    [
      "response.completed",
      { type: "response.completed", response: { ...base, status: "completed", output: [done], usage } },
    ],
  ]);
}

function answer(request: IncomingMessage, response: ServerResponse, body: string): void {
  const path = request.url ?? "";
  const parsed = body ? JSON.parse(body) : {};
  const store = parsed.store;
  const reasoning = getRecord(parsed, "reasoning");
  const update = getArray(parsed, "input").findLast((item) => getString(item, "type") === "configuration_update");
  const effort =
    getString(getRecord(update, "reasoning"), "effort") ??
    getString(reasoning, "effort") ??
    getString(parsed, "reasoning_effort");
  const summary = getString(reasoning, "summary");
  const authorization = request.headers.authorization ?? null;
  const record = (status: number) => requests.push({ path, status, authorization, store, effort, summary });
  const refusal =
    REFUSALS.find((item) => path.startsWith(`/${item.id}/`)) ??
    (summary !== null && MODELS_WITHOUT_SUMMARY.includes(getString(parsed, "model") ?? "")
      ? { message: SUMMARY_REFUSED }
      : undefined);
  if (refusal) {
    record(400);
    response.writeHead(400, { "content-type": "application/json" });
    response.end(JSON.stringify({ error: { message: refusal.message, type: "invalid_request_error" } }));
    return;
  }
  if (path.endsWith("/responses")) {
    record(200);
    responsesStream(response);
    return;
  }
  if (path.endsWith("/chat/completions")) {
    record(200);
    const chunk = (delta: unknown, finish: string | null) => ({
      id: "c1",
      object: "chat.completion.chunk",
      created: 0,
      model: MODEL,
      choices: [{ index: 0, delta, finish_reason: finish }],
    });
    sse(response, [
      [null, chunk({ role: "assistant", content: "ok" }, null)],
      [null, { ...chunk({}, "stop"), usage: { prompt_tokens: 10, completion_tokens: 1, total_tokens: 11 } }],
      [null, "[DONE]"],
    ]);
    return;
  }
  record(404);
  response.writeHead(404).end();
}

const server = createServer((request, response) => {
  let body = "";
  request.on("data", (chunk) => {
    body += chunk;
  });
  request.on("end", () => answer(request, response, body));
});
await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
const address = server.address();
assert.ok(address && typeof address === "object", "the fake server has no port");
const local = `http://127.0.0.1:${address.port}/openai/v1`;

function configFor(
  baseUrl: string,
  apiKey: string | null,
): { readonly npm: string; readonly baseURL: string; readonly content: string } {
  const env = openCodeConfigEnv(
    {},
    () => [
      {
        id: "azure-foundry",
        name: "Azure",
        baseUrl,
        apiKey,
        models: [{ id: MODEL, name: "Luna" }],
        headers: [],
      },
    ],
    null,
  );
  const content = env.OPENCODE_CONFIG_CONTENT;
  assert.ok(content, "no OpenCode config layer");
  const config = JSON.parse(content);
  const entry = config.provider["azure-foundry"];
  const sent = { npm: entry.npm, baseURL: entry.options.baseURL };
  entry.options.baseURL = local;
  return { ...sent, content: JSON.stringify(config) };
}

async function runOpenCode(
  content: string,
  name: string,
): Promise<{ readonly code: number | null; readonly stderr: string }> {
  const home = join(root, name);
  mkdirSync(home, { recursive: true });
  const child = spawn(binary, ["run", "--standalone", "--model", `azure-foundry/${MODEL}`, "Say ok."], {
    cwd: home,
    env: {
      PATH: process.env.PATH,
      HOME: home,
      XDG_CONFIG_HOME: join(home, ".config"),
      XDG_DATA_HOME: join(home, ".local/share"),
      XDG_CACHE_HOME: join(home, ".cache"),
      XDG_STATE_HOME: join(home, ".local/state"),
      OPENCODE_CONFIG_CONTENT: content,
      OPENCODE_DISABLE_AUTOUPDATE: "1",
      OPENAI_API_KEY: ENV_OPENAI_KEY,
    },
    stdio: ["ignore", "ignore", "pipe"],
  });
  let stderr = "";
  child.stderr.on("data", (chunk) => {
    stderr += chunk;
  });
  const code = await new Promise<number | null>((done) => child.on("close", done));
  return { code, stderr: stderr.slice(-2000) };
}

async function freePort(): Promise<number> {
  const probe = createTcpServer();
  await new Promise<void>((listening) => probe.listen(0, "127.0.0.1", listening));
  const probed = probe.address();
  await new Promise<void>((closed) => probe.close(() => closed()));
  assert.ok(probed && typeof probed === "object", "the port probe has no port");
  return probed.port;
}

interface EffortReport {
  readonly efforts: Record<string, string[]>;
  readonly turns: Record<string, { readonly effort: string | null; readonly summary: string | null }>;
  readonly refusals: Record<string, string | null>;
}

const CATALOG_ID = "openai";
const EFFORT_ENDPOINTS = [
  { id: "openai-api", baseUrl: "https://api.openai.com/v1" },
  { id: "azure-api", baseUrl: "https://example-resource.openai.azure.com/openai/v1" },
] as const;

function effortProvider(
  id: string,
  baseUrl: string,
  reasoningEfforts?: CustomProviderReasoningEffort[],
  listedByEndpoint?: CustomProviderReasoningEffort[],
): CustomProviderConfig {
  const model = { id: EFFORT_MODEL, name: "Sol", ...(reasoningEfforts ? { reasoningEfforts } : {}) };
  const endpointEfforts = listedByEndpoint && new Map([[EFFORT_MODEL, listedByEndpoint]]);
  return {
    id,
    name: id,
    baseUrl,
    apiKey: "effort-test-key",
    headers: [],
    models: [model],
    ...(endpointEfforts ? { endpointEfforts } : {}),
  };
}

async function checkEfforts(): Promise<EffortReport> {
  const home = join(root, "efforts");
  const workspace = join(home, "workspace");
  mkdirSync(workspace, { recursive: true });
  mkdirSync(join(home, ".config/opencode"), { recursive: true });
  Object.assign(process.env, {
    HOME: home,
    XDG_CONFIG_HOME: join(home, ".config"),
    XDG_DATA_HOME: join(home, ".local/share"),
    XDG_CACHE_HOME: join(home, ".cache"),
    XDG_STATE_HOME: join(home, ".local/state"),
  });
  const content = openCodeConfigEnv(
    {},
    () => [
      effortProvider(CATALOG_ID, "https://api.openai.com/v1"),
      ...EFFORT_ENDPOINTS.flatMap(({ id, baseUrl }) => [
        effortProvider(id, baseUrl),
        effortProvider(`${id}-chosen`, baseUrl, ["minimal", "xhigh"], ["low", "max"]),
        effortProvider(`${id}-listed`, baseUrl, undefined, ["low", "max"]),
        effortProvider(`${id}-none`, baseUrl, []),
        {
          ...effortProvider(`${id}-unverified`, baseUrl),
          models: MODELS_WITHOUT_SUMMARY.map((model) => ({
            id: model,
            name: model,
            reasoningEfforts: ["low", "high"] satisfies CustomProviderReasoningEffort[],
          })),
        },
      ]),
    ],
    null,
  ).OPENCODE_CONFIG_CONTENT;
  assert.ok(content, "no OpenCode config layer");
  const config = JSON.parse(content);
  for (const id of Object.keys(config.provider)) config.provider[id].options.baseURL = local;
  writeFileSync(join(home, ".config/opencode/opencode.json"), JSON.stringify(config));

  const execute = promisify(execFile);
  await execute("git", ["init", "--quiet", workspace]);
  const cli = await runCauseEffect(resolveOpencodeCli({ bundledExecutable: binary }));
  await execute(cli.executable, ["service", "set", "port", String(await freePort())], { env: process.env });
  const origin = new URL(local).origin;
  const client: AgentClient = requireProviderDriver("opencode").createClient(cli, 60_000, {
    apiKey: () => null,
    customProviders: () => REFUSALS.map(({ id }) => effortProvider(id, `${origin}/${id}/v1`, ["minimal"])),
    mcpServers: () => [],
    providerStateDirectory: join(home, "provider-state"),
  });
  const efforts: EffortReport["efforts"] = {};
  const turns: EffortReport["turns"] = {};
  const refusals: EffortReport["refusals"] = {};
  try {
    client.start();
    const listed = await runCauseEffect(client.request("model/list", {}, (value) => value));
    const model = (id: string) =>
      getArray(listed, "data").find((item) => getString(item, "model") === `${id}/${EFFORT_MODEL}`);
    const listedEfforts = (id: string) =>
      getArray(model(id), "supportedReasoningEfforts").flatMap((effort) => getString(effort, "reasoningEffort") ?? []);
    const catalogEfforts = listedEfforts(CATALOG_ID);
    efforts[CATALOG_ID] = catalogEfforts;
    assert.deepEqual(catalogEfforts.slice(0, 3), ["low", "medium", "high"], `${CATALOG_ID}: efforts on Default`);
    for (const { id } of EFFORT_ENDPOINTS) {
      for (const name of [id, `${id}-chosen`, `${id}-listed`]) efforts[name] = listedEfforts(name);
      assert.deepEqual(efforts[id], ["low", "medium", "high"], `${id}: efforts on Default`);
      assert.deepEqual(efforts[`${id}-chosen`], ["minimal", "xhigh"], `${id}: selected efforts`);
      assert.deepEqual(efforts[`${id}-listed`], ["low", "max"], `${id}: efforts that the endpoint lists`);
      const none = model(`${id}-none`);
      assert.equal(isRecord(none) && none.reasoningEffortConfigurable, false, `${id}: No reasoning`);
      for (const [name, effort, sent, summary, turnModel = EFFORT_MODEL] of [
        [id, "high", "high", "auto"],
        [id, "minimal", null, "auto"],
        [id, "xhigh", null, "auto"],
        [`${id}-chosen`, "xhigh", "xhigh", null],
        [`${id}-listed`, "max", "max", null],
        [`${id}-none`, "high", null, null],
        ...MODELS_WITHOUT_SUMMARY.map((name) => [`${id}-unverified`, "high", "high", null, name] as const),
      ] as const) {
        const label = `${name}/${turnModel} ${effort}`;
        const before = requests.length;
        const thread = await startThread(client, { cwd: workspace, model: `${name}/${turnModel}` });
        const turn = await runTurn(client, thread, { effort, text: "Say ok.", timeoutMs: 30_000 });
        assert.equal(turn.error, null, `${label}: the turn failed: ${turn.error}`);
        const request = requests.slice(before).find((item) => item.path.endsWith("/responses") && item.status === 200);
        assert.ok(request, `${label}: no answered request`);
        turns[label] = { effort: request.effort, summary: request.summary };
        assert.deepEqual(turns[label], { effort: sent, summary }, `${label}: request`);
      }
    }
    for (const { id, message, namesEfforts } of REFUSALS) {
      const thread = await startThread(client, { cwd: workspace, model: `${id}/${EFFORT_MODEL}` });
      const turn = await runTurn(client, thread, { effort: "minimal", text: "Say ok.", timeoutMs: 30_000 });
      refusals[id] = turn.error;
      if (namesEfforts)
        assert.equal(turn.error, sourceText("error.provider.customEndpointEffortRefused", { provider: id }));
      else assert.ok(turn.error?.includes(message), `${id}: the reason is not shown: ${turn.error}`);
    }
    return { efforts, turns, refusals };
  } finally {
    await stopClients([client]);
    await execute(cli.executable, ["service", "stop"], { env: process.env }).catch(() => undefined);
  }
}

interface CaseReport {
  readonly name: string;
  readonly configuredBaseUrl: string;
  readonly npm: string;
  readonly sentBaseUrl: string;
  readonly requests: readonly CapturedRequest[];
  readonly exitCode: number | null;
}
const cases: CaseReport[] = [];
const report: {
  binary: string;
  model: string;
  cases: CaseReport[];
  efforts?: EffortReport;
  result?: "pass" | "fail";
  error?: string;
} = {
  binary,
  model: MODEL,
  cases,
};
try {
  const checks = [
    {
      name: "azure-openai-v1",
      baseUrl: "https://example-resource.openai.azure.com/openai/v1",
      apiKey: "azure-test-key",
      npm: "@ai-sdk/openai",
      path: "/openai/v1/responses",
    },
    {
      name: "azure-foundry-v1",
      baseUrl: "https://example-resource.services.ai.azure.com/openai/v1/",
      apiKey: "azure-test-key",
      npm: "@ai-sdk/openai",
      path: "/openai/v1/responses",
    },
    {
      name: "azure-no-key",
      baseUrl: "https://example-resource.openai.azure.com/openai/v1",
      apiKey: null,
      npm: "@ai-sdk/openai-compatible",
      path: "/openai/v1/chat/completions",
    },
    {
      name: "openai-v1",
      baseUrl: "https://api.openai.com/v1",
      apiKey: "openai-test-key",
      npm: "@ai-sdk/openai",
      path: "/openai/v1/responses",
    },
    {
      name: "openai-no-key",
      baseUrl: "https://api.openai.com/v1",
      apiKey: null,
      npm: "@ai-sdk/openai-compatible",
      path: "/openai/v1/chat/completions",
    },
    {
      name: "other-host",
      baseUrl: "https://llm.example.com/openai/v1",
      apiKey: "other-test-key",
      npm: "@ai-sdk/openai-compatible",
      path: "/openai/v1/chat/completions",
    },
  ] as const;
  for (const item of checks) {
    const config = configFor(item.baseUrl, item.apiKey);
    assert.equal(config.npm, item.npm, `${item.name}: adapter`);
    assert.equal(config.baseURL, item.baseUrl, `${item.name}: base URL`);
    const before = requests.length;
    const run = await runOpenCode(config.content, item.name);
    const sent = requests.slice(before);
    const turn = sent.filter((request) => request.path === item.path && request.status === 200);
    assert.ok(turn.length > 0, `${item.name}: no answered request to ${item.path} (exit ${run.code}): ${run.stderr}`);
    assert.equal(run.code, 0, `${item.name}: OpenCode exit ${run.code}: ${run.stderr}`);
    for (const request of sent) {
      assert.notEqual(request.authorization, `Bearer ${ENV_OPENAI_KEY}`, `${item.name}: sent OPENAI_API_KEY`);
      if (item.apiKey) assert.equal(request.authorization, `Bearer ${item.apiKey}`, `${item.name}: key`);
      if (item.path.endsWith("/responses")) assert.equal(request.store, false, `${item.name}: store`);
    }
    cases.push({
      name: item.name,
      configuredBaseUrl: item.baseUrl,
      npm: config.npm,
      sentBaseUrl: config.baseURL,
      requests: sent,
      exitCode: run.code,
    });
  }
  report.efforts = await checkEfforts();
  report.result = "pass";
} catch (error) {
  report.result = "fail";
  report.error = error instanceof Error ? error.message : String(error);
  throw error;
} finally {
  server.close();
  await rm(root, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
}
process.stdout.write(`PASS opencode-azure-responses-e2e: ${join(OUT, "report.json")}\n`);
