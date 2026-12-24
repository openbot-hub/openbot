import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { isAgentModel, savedCustomModelId } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import type { AgentClient } from "../src/backend/agent-client";
import { resolvePiCli } from "../src/backend/cli";
import { runCauseEffect } from "../src/backend/effect-boundary";
import {
  type CustomProviderConfig,
  customProvidersOn,
  OPENCODE_PROFILE_CONFIG,
  openCodeConfigEnv,
} from "../src/backend/opencode-config";
import { getArray, getRecord, getString, isRecord } from "../src/backend/protocol";
import { requireProviderDriver } from "../src/backend/provider-drivers";
import { createServedWindows } from "../src/backend/served-windows";
import { runTurn, startThread, stopClients } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/custom-provider-pi-harness");
const REPLY = "pong from the fake endpoint";
const KEY = "!sk-e2e-$HOME-literal";
const HEADER_VALUE = "team-$PATH";
const FAILING_MODEL = "fake-broken";
const EFFORT_MODEL = "fake-thinker";
const SAVED_EFFORTS = ["none", "low", "max"] as const;
const VISION_MODEL = "fake-vision";
const VENDOR_MODELS = ["@cf/openai/gpt-oss-120b", "OpenAI GPT OSS 120B"] as const;
const SESSION_HEADER = "commandcode-session-id";
const SESSION_MODEL = "fake-session";
const OWN_SESSION_MODEL = "fake-own-session";
const OWN_SESSION = "my-own-session";
const SMALL_MODEL = "fake-small-window";
const SMALL_WINDOW = 1_024;
const LONG_CHAT_MODEL = "fake-long-chat";
const LONG_CHAT_WINDOW = 16_384;
const LONG_CHAT_TURNS = 24;
const OLD_CHAT_MODEL = "fake-old-chat";
const OLD_CHAT_TRIES = 3;
const LARGE_STEP = "Read and write the large files.";
const READ_FILE_COUNT = 12;
const DATA_STEP = "Write the data.";
const DATA_CHARACTERS = [24_000, 30_000, 37_000, 46_000];
const DATA_TURNS = 4;
const LONG_TEXT = "lorem ipsum ".repeat(8_000);
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=",
  "base64",
);

interface Request {
  path: string;
  authorization: string | null;
  header: string | null;
  session: string | null;
  model: string | null;
  budget: number | null;
  reasoningEffort: string | null;
  images: number;
  tools: number;
  characters: number;
  startsLargeStep: boolean;
  startsDataStep: boolean;
  shortReads: number;
}

interface Report {
  passed: boolean;
  piVersion?: string;
  models?: string[];
  efforts?: Record<string, string[]>;
  requests: Request[];
  reply?: string;
  status?: string | null;
  failure?: { error: string | null; status: string | null; messages: string[] };
  unreachable?: { error: string | null; status: string | null };
  longChatTokens?: number[];
  oldChatTokens?: number[];
  dataTokens?: number[];
  smallWindow?: { error: string | null; status: string | null };
  extensionFiles?: string[];
  openCodeEndpoints?: string[];
  error?: string;
}

const report: Report = { passed: false, requests: [] };
const root = await mkdtemp(join(tmpdir(), "openbot-custom-pi-e2e-"));
const clients: AgentClient[] = [];
const largeFile = join(root, "large.txt");
const SHORT_READ = { path: largeFile, limit: 1 };
const LARGE_TEXT = "The roses grow in the garden bed near the wall.\n".repeat(1_200);

function header(request: IncomingMessage, name: string): string | null {
  const value = request.headers[name];
  return typeof value === "string" ? value : null;
}

async function requestedModel(
  request: IncomingMessage,
): Promise<
  Pick<
    Request,
    | "model"
    | "budget"
    | "reasoningEffort"
    | "images"
    | "tools"
    | "characters"
    | "startsLargeStep"
    | "startsDataStep"
    | "shortReads"
  >
> {
  const chunks: Buffer[] = [];
  for await (const part of request) chunks.push(Buffer.from(part));
  const text = Buffer.concat(chunks).toString("utf8");
  const value = text ? JSON.parse(text) : null;
  const sent = isRecord(value) ? (value.max_completion_tokens ?? value.max_tokens) : null;
  const budget = typeof sent === "number" ? sent : null;
  const tools = getArray(value, "tools").length;
  const newest = getArray(value, "messages").at(-1);
  const starts = (step: string) =>
    getString(newest, "role") === "user" && JSON.stringify(newest).includes(step) && tools > 0;
  const images = getArray(value, "messages")
    .flatMap((message) => getArray(message, "content"))
    .filter((part) => getString(part, "type") === "image_url").length;
  const shortReads = getArray(value, "messages")
    .flatMap((message) => getArray(message, "tool_calls"))
    .filter((call) => getString(getRecord(call, "function"), "arguments") === JSON.stringify(SHORT_READ)).length;
  return {
    shortReads,
    model: getString(value, "model"),
    budget,
    reasoningEffort: getString(value, "reasoning_effort"),
    images,
    tools,
    characters: text.length,
    startsLargeStep: starts(LARGE_STEP),
    startsDataStep: starts(DATA_STEP),
  };
}

interface ToolCall {
  name: string;
  input: { path: string; limit?: number; content?: string; edits?: { oldText: string; newText: string }[] };
}

function largeStep(): ToolCall[] {
  const reads = Array.from({ length: READ_FILE_COUNT }, () => ({
    name: "read",
    input: { path: largeFile, limit: 150 },
  }));
  const write = { name: "write", input: { path: join(root, "copy.txt"), content: LARGE_TEXT } };
  const longRead = { name: "read", input: { path: largeFile } };
  return [...reads, longRead, write];
}

function jsonWrite(characters: number): ToolCall {
  const beds = Array.from({ length: Math.ceil(characters / 40) }, (_, bed) => ({ bed, plants: ["rose", "tulip"] }));
  const content = JSON.stringify(beds, null, 1).slice(0, characters);
  return { name: "write", input: { path: join(root, "beds.json"), content } };
}

function shortEdits(characters: number): ToolCall {
  const edits = Array.from({ length: Math.ceil(characters / 80) }, (_, bed) => ({
    oldText: `Bed ${bed} has roses.`,
    newText: `Bed ${bed} has tulips.`,
  }));
  return { name: "edit", input: { path: largeFile, edits } };
}

let dataSteps: readonly ToolCall[] = [];

function toolCalls(model: string, steps: readonly ToolCall[]): string {
  const calls = steps.map(({ name, input }, index) => ({
    index,
    id: `call_${index}`,
    type: "function",
    function: { name, arguments: JSON.stringify(input) },
  }));
  return [
    { index: 0, delta: { role: "assistant", content: null, tool_calls: calls }, finish_reason: null },
    { index: 0, delta: {}, finish_reason: "tool_calls" },
  ]
    .map((choice) => ({ id: "chatcmpl-e2e", object: "chat.completion.chunk", created: 0, model, choices: [choice] }))
    .map((value) => `data: ${JSON.stringify(value)}\n\n`)
    .join("");
}

function chunk(model: string, content: string | null): string {
  const choice = content
    ? { index: 0, delta: { role: "assistant", content }, finish_reason: null }
    : { index: 0, delta: {}, finish_reason: "stop" };
  const value = { id: "chatcmpl-e2e", object: "chat.completion.chunk", created: 0, model, choices: [choice] };
  return `data: ${JSON.stringify(value)}\n\n`;
}

const OLLAMA_ANSWERS: ReadonlyMap<string, string> = new Map([
  ["/api/version", JSON.stringify({ version: "0.0.0-e2e" })],
  ["/api/show", JSON.stringify({ capabilities: ["completion", "tools"] })],
  ["/api/generate", JSON.stringify({ done: true, done_reason: "load" })],
  [
    "/api/ps",
    JSON.stringify({
      models: [
        { model: SMALL_MODEL, context_length: SMALL_WINDOW },
        { model: LONG_CHAT_MODEL, context_length: LONG_CHAT_WINDOW },
        { model: OLD_CHAT_MODEL, context_length: LONG_CHAT_WINDOW },
      ],
    }),
  ],
]);

const server = createServer((request: IncomingMessage, response: ServerResponse) => {
  void (async () => {
    const ollamaAnswer = OLLAMA_ANSWERS.get(request.url ?? "");
    if (ollamaAnswer) {
      request.resume();
      response.writeHead(200, { "content-type": "application/json" });
      response.end(ollamaAnswer);
      return;
    }
    const sent = await requestedModel(request);
    const { model } = sent;
    const authorization = header(request, "authorization");
    const session = header(request, SESSION_HEADER);
    report.requests.push({
      path: request.url ?? "",
      authorization,
      header: header(request, "x-e2e"),
      session,
      ...sent,
    });
    if (model === SESSION_MODEL && !session) {
      response.writeHead(400, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { message: "No session ID.", code: "session_id_required" } }));
      return;
    }
    if (model === FAILING_MODEL) {
      response.writeHead(401, { "content-type": "application/json" });
      response.end(JSON.stringify({ error: { message: `Key refused: ${authorization}`, type: "invalid_key" } }));
      return;
    }
    response.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache" });
    if (sent.startsLargeStep || sent.startsDataStep) {
      const steps = sent.startsLargeStep ? largeStep() : dataSteps;
      response.end(`${toolCalls(model ?? "", steps)}data: [DONE]\n\n`);
      return;
    }
    response.write(chunk(model ?? "", REPLY));
    response.write(chunk(model ?? "", null));
    response.end("data: [DONE]\n\n");
  })().catch((error: unknown) => {
    response.writeHead(500);
    response.end(String(error));
  });
});

server.on("connect", (_request, client, head) => {
  const address = server.address();
  if (!address || typeof address === "string") {
    client.destroy();
    return;
  }
  const upstream = connect(address.port, "127.0.0.1", () => {
    client.write("HTTP/1.1 200 Connection Established\r\n\r\n");
    upstream.write(head);
    upstream.pipe(client).pipe(upstream);
  });
  upstream.on("error", () => client.destroy());
  client.on("error", () => upstream.destroy());
});

function sessionsOf(model: string): (string | null)[] {
  return report.requests.filter((request) => request.model === model).map((request) => request.session);
}

async function closedLocalHost(): Promise<string> {
  const probe = createServer();
  await new Promise<void>((listening) => probe.listen(0, "127.0.0.1", listening));
  const address = probe.address();
  await new Promise<void>((closed) => probe.close(() => closed()));
  if (!address || typeof address === "string") throw new Error("The closed port probe has no port.");
  return `127.0.0.1:${address.port}`;
}

async function extensionFiles(directory: string): Promise<{ names: string[]; text: string }> {
  const names: string[] = [];
  let text = "";
  for (const folder of await readdir(directory).catch(() => [])) {
    if (!folder.startsWith("openbot-pi-")) continue;
    for (const name of await readdir(join(directory, folder)).catch(() => [])) {
      names.push(`${folder}/${name}`);
      if (name.endsWith(".mjs")) text += await readFile(join(directory, folder, name), "utf8").catch(() => "");
    }
  }
  return { names, text };
}

async function idleThreadsClosed(directory: string): Promise<void> {
  const openThreads = async () =>
    (await extensionFiles(directory)).names.filter((name) => name.endsWith("/startup-dialogs.mjs")).length;
  const deadline = Date.now() + 20_000;
  while ((await openThreads()) > 1) {
    assert.ok(Date.now() < deadline, "Pi must close the threads that are idle.");
    await sleep(50);
  }
}

try {
  await new Promise<void>((listening) => server.listen(0, "127.0.0.1", listening));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("The fake endpoint has no port.");
  const baseUrl = `http://127.0.0.1:${address.port}/v1`;
  for (const name of ["HTTP_PROXY", "http_proxy"]) process.env[name] = `http://127.0.0.1:${address.port}`;
  for (const name of ["NO_PROXY", "no_proxy"]) process.env[name] = "127.0.0.1";
  const closedHost = await closedLocalHost();

  const agentDirectory = join(root, "agent");
  await mkdir(agentDirectory, { recursive: true });
  await writeFile(join(agentDirectory, "settings.json"), "{}\n");
  await writeFile(join(agentDirectory, "auth.json"), "{}");
  process.env.PI_CODING_AGENT_DIR = agentDirectory;
  const stateDirectory = join(root, "state");
  const workspace = join(root, "workspace");
  await mkdir(workspace, { recursive: true });

  const onPi: CustomProviderConfig = {
    id: "spark-e2e",
    name: "Spark E2E",
    baseUrl,
    apiKey: KEY,
    headers: [{ name: "X-E2E", value: HEADER_VALUE }],
    models: [
      { id: "fake-coder", name: "Fake coder", contextWindow: 32_768, maxOutput: 12_000 },
      { id: FAILING_MODEL, name: "Fake broken" },
      { id: EFFORT_MODEL, name: "Fake thinker", reasoningEfforts: [...SAVED_EFFORTS] },
      { id: VISION_MODEL, name: "Fake vision", inputs: ["image", "pdf"] },
      { id: SMALL_MODEL, name: "Fake small window" },
      { id: LONG_CHAT_MODEL, name: "Fake long chat" },
      { id: OLD_CHAT_MODEL, name: "Fake old chat" },
      ...VENDOR_MODELS.map((id) => ({ id, name: id })),
    ],
    harness: "pi",
  };
  const onOpenCode: CustomProviderConfig = {
    id: "oc-only",
    name: "OpenCode only",
    baseUrl,
    apiKey: null,
    headers: [],
    models: [{ id: "oc-model", name: "OpenCode model" }],
    harness: "opencode",
  };
  const commandCode: CustomProviderConfig = {
    id: "command-e2e",
    name: "Command E2E",
    baseUrl: "http://api.commandcode.ai/provider/v1",
    apiKey: KEY,
    headers: [],
    models: [{ id: SESSION_MODEL, name: "Fake session", contextWindow: 200_000 }],
    harness: "pi",
  };
  const ownSession: CustomProviderConfig = {
    ...commandCode,
    id: "command-own-e2e",
    headers: [{ name: SESSION_HEADER, value: OWN_SESSION }],
    models: [{ id: OWN_SESSION_MODEL, name: "Fake own session" }],
  };
  const stopped: CustomProviderConfig = {
    id: "stopped-e2e",
    name: "Stopped E2E",
    baseUrl: `http://${closedHost}/v1`,
    apiKey: null,
    headers: [],
    models: [{ id: "stopped-model", name: "Stopped model" }],
    harness: "pi",
  };
  const windows = createServedWindows(() => [onPi, onOpenCode, commandCode, ownSession, stopped]);
  const source = () => windows.configs();
  assert.equal(await runCauseEffect(windows.refresh(`spark-e2e/${SMALL_MODEL}`, () => true)), true);
  assert.equal(await runCauseEffect(windows.refresh(`spark-e2e/${LONG_CHAT_MODEL}`, () => true)), true);
  assert.equal(await runCauseEffect(windows.refresh("stopped-e2e/stopped-model", () => true)), false);
  assert.equal(
    source()[0]?.models.find(({ id }) => id === SMALL_MODEL)?.contextWindow,
    SMALL_WINDOW,
    "An empty context window must take the window of the server.",
  );

  const layer = openCodeConfigEnv(OPENCODE_PROFILE_CONFIG, customProvidersOn(source, "opencode"), null);
  report.openCodeEndpoints = Object.keys(
    getRecord(JSON.parse(layer.OPENCODE_CONFIG_CONTENT ?? "{}"), "provider") ?? {},
  );
  assert.ok(report.openCodeEndpoints.includes("oc-only"), "OpenCode must get its endpoint.");
  assert.ok(!report.openCodeEndpoints.includes("spark-e2e"), "OpenCode must not get the endpoint that runs on Pi.");

  const cli = await runCauseEffect(resolvePiCli({ bundledExecutable: process.env.PI_CLI }));
  report.piVersion = cli.version;
  const client = requireProviderDriver("pi").createClient(cli, 60_000, {
    apiKey: () => null,
    customProviders: source,
    mcpServers: () => [],
    providerStateDirectory: stateDirectory,
  });
  clients.push(client);
  const messages: string[] = [];
  client.on("diagnostic", (text: string) => messages.push(text));
  client.on("notification", (notification) => messages.push(JSON.stringify(notification.params)));
  client.start();

  const listed = await runCauseEffect(client.request("model/list", {}, (value) => value));
  report.models = getArray(listed, "data").flatMap((model) => getString(model, "model") ?? []);
  assert.ok(report.models.includes("spark-e2e/fake-coder"), "Pi must list the endpoint's model.");
  assert.ok(!report.models.some((model) => model.startsWith("oc-only/")), "Pi must not list the OpenCode endpoint.");
  report.efforts = Object.fromEntries(
    getArray(listed, "data").map((model) => [
      getString(model, "model") ?? "",
      getArray(model, "supportedReasoningEfforts").flatMap((effort) => getString(effort, "reasoningEffort") ?? []),
    ]),
  );
  assert.deepEqual(
    report.efforts[`spark-e2e/${EFFORT_MODEL}`],
    [...SAVED_EFFORTS],
    "A model with saved efforts must list exactly those efforts.",
  );
  assert.deepEqual(report.efforts["spark-e2e/fake-coder"], [], "A model with no saved efforts must not reason.");

  const thread = await startThread(client, { cwd: workspace, model: "spark-e2e/fake-coder" });
  const files = await extensionFiles(stateDirectory);
  report.extensionFiles = files.names;
  assert.ok(
    files.names.some((name) => name.endsWith("custom-endpoints.mjs")),
    "Pi must get the extension.",
  );
  assert.ok(!files.text.includes("sk-e2e"), "The extension file must not hold the key.");
  assert.ok(!files.text.includes(HEADER_VALUE), "The extension file must not hold the header value.");

  const turn = await runTurn(client, thread, { text: "Say pong.", timeoutMs: 60_000 });
  report.reply = turn.reply;
  report.status = turn.status;
  assert.equal(turn.error, null, `The turn failed: ${turn.error}`);
  assert.match(turn.reply, new RegExp(REPLY, "u"));
  const sent = report.requests.find((request) => request.model === "fake-coder");
  assert.ok(sent, "The endpoint got no request for fake-coder.");
  assert.equal(sent.path, "/v1/chat/completions");
  assert.equal(sent.authorization, `Bearer ${KEY}`, "Pi must send the key literally.");
  assert.equal(sent.header, HEADER_VALUE, "Pi must send the header literally.");
  assert.equal(sent.budget, 12_000, "Pi must ask for the saved output limit.");
  assert.equal(sent.reasoningEffort, null, "A model with no saved efforts must not send an effort.");

  for (const vendorId of VENDOR_MODELS) {
    const vendorModel = savedCustomModelId("spark-e2e", "pi", vendorId);
    assert.ok(isAgentModel(vendorModel), `${vendorModel} must be a valid model id.`);
    assert.ok(report.models.includes(vendorModel), `Pi must list ${vendorId} as ${vendorModel}.`);
    const vendorTurn = await runTurn(client, thread, { model: vendorModel, text: "Say pong.", timeoutMs: 60_000 });
    assert.equal(vendorTurn.error, null, `The turn on ${vendorModel} failed: ${vendorTurn.error}`);
    assert.ok(
      report.requests.some((request) => request.model === vendorId),
      "A turn must send the vendor's own model id.",
    );
  }

  for (const effort of ["max", "none"] as const) {
    const effortTurn = await runTurn(client, thread, {
      model: `spark-e2e/${EFFORT_MODEL}`,
      effort,
      text: "Think.",
      timeoutMs: 60_000,
    });
    assert.equal(effortTurn.error, null, `The turn at ${effort} failed: ${effortTurn.error}`);
    const last = report.requests.filter((request) => request.model === EFFORT_MODEL).at(-1);
    assert.equal(last?.reasoningEffort, effort, `Pi must send the effort ${effort}.`);
  }

  const image = join(workspace, "pixel.png");
  await writeFile(image, PNG);
  const visionTurn = await runTurn(client, thread, {
    model: `spark-e2e/${VISION_MODEL}`,
    text: "What is in the image?",
    images: [image],
    timeoutMs: 60_000,
  });
  assert.equal(visionTurn.error, null, `The turn with an image failed: ${visionTurn.error}`);
  const visionRequest = report.requests.filter((request) => request.model === VISION_MODEL).at(-1);
  assert.ok(visionRequest, `The endpoint got no request for ${VISION_MODEL}.`);
  assert.equal(visionRequest.images, 1, "Pi must send the image to a model saved with image input.");
  const textTurns = report.requests.filter((request) => request.model === "fake-coder").length;
  await runTurn(client, thread, {
    model: "spark-e2e/fake-coder",
    text: "What is in the image?",
    images: [image],
    timeoutMs: 60_000,
  });
  const textRequests = report.requests.filter((request) => request.model === "fake-coder").slice(textTurns);
  assert.ok(textRequests.length > 0, "The endpoint got no request for the text-only model.");
  for (const request of textRequests) {
    assert.equal(request.images, 0, "Pi must not send an image to a text-only model.");
  }

  const sessionThread = await startThread(client, { cwd: workspace, model: `command-e2e/${SESSION_MODEL}` });
  for (let turn = 1; turn <= 3; turn++) {
    const sessionTurn = await runTurn(client, sessionThread, { text: LONG_TEXT, timeoutMs: 60_000 });
    assert.equal(sessionTurn.error, null, `Command Code turn ${turn} failed: ${sessionTurn.error}`);
  }
  const chatSessions = sessionsOf(SESSION_MODEL);
  await runCauseEffect(client.request("thread/compact/start", { threadId: sessionThread }, (value) => value));
  const sessions = sessionsOf(SESSION_MODEL);
  assert.ok(sessions.length > chatSessions.length, "Compaction must send a request to Command Code.");
  assert.equal(new Set(sessions).size, 1, "Each request of one chat must send the same session ID.");
  const otherThread = await startThread(client, { cwd: workspace, model: `command-e2e/${SESSION_MODEL}` });
  const otherTurn = await runTurn(client, otherThread, { text: "Say pong.", timeoutMs: 60_000 });
  assert.equal(otherTurn.error, null, `The turn in the second chat failed: ${otherTurn.error}`);
  assert.notEqual(sessionsOf(SESSION_MODEL).at(-1), sessions[0], "A second chat must send its own session ID.");
  assert.ok(!sessions.includes("openbot-session-id"), "Pi must replace the placeholder.");
  const ownTurn = await runTurn(client, otherThread, {
    model: `command-own-e2e/${OWN_SESSION_MODEL}`,
    text: "Say pong.",
    timeoutMs: 60_000,
  });
  assert.equal(ownTurn.error, null, `The turn with a saved session header failed: ${ownTurn.error}`);
  assert.deepEqual([...new Set(sessionsOf(OWN_SESSION_MODEL))], [OWN_SESSION], "A saved session header must stay.");
  assert.deepEqual([...new Set(sessionsOf("fake-coder"))], [null], "Another endpoint must get no session header.");

  const failure = await runTurn(client, thread, {
    model: `spark-e2e/${FAILING_MODEL}`,
    text: "Fail.",
    timeoutMs: 60_000,
  });
  const refused = messages.filter((message) => message.includes("Key refused"));
  report.failure = { error: failure.error, status: failure.status, messages: refused };
  assert.ok(refused.length > 0, "The refusal must reach OpenBot.");
  assert.ok(
    report.requests.some((request) => request.model === FAILING_MODEL),
    "The endpoint got no request for the failing model.",
  );
  assert.ok(failure.error, "A refused key must fail the turn.");
  const shownErrors: string[] = [];
  client.on("notification", (notification) => {
    if (notification.method !== "error" || getString(notification.params, "threadId") !== thread) return;
    const shown = getString(getRecord(notification.params, "error"), "message");
    if (shown) shownErrors.push(shown);
  });
  const unreachableTurn = await runTurn(client, thread, {
    model: "stopped-e2e/stopped-model",
    text: "Reach the stopped service.",
    timeoutMs: 120_000,
  });
  const unreachable = { error: shownErrors.at(-1) ?? null, status: unreachableTurn.status };
  report.unreachable = unreachable;
  const [unreachableAdvice] = sourceText("error.provider.customEndpointRefused", {
    provider: stopped.name,
    host: closedHost,
    detail: "",
  }).split("\n");
  assert.ok(unreachableAdvice, "The unreachable endpoint text must have a first line.");
  assert.ok(
    unreachable.error?.startsWith(`${unreachableAdvice}\n`),
    `A refused connection must name the endpoint and its host: ${unreachable.error}`,
  );

  const smallThread = await startThread(client, { cwd: workspace, model: `spark-e2e/${SMALL_MODEL}` });
  const longThread = await startThread(client, { cwd: workspace, model: `spark-e2e/${LONG_CHAT_MODEL}` });
  for (let turn = 1; turn <= LONG_CHAT_TURNS; turn += 1) {
    const longTurn = await runTurn(client, longThread, {
      text: `Note ${turn}. ${"The garden has roses. ".repeat(200)}`,
      timeoutMs: 60_000,
    });
    assert.equal(longTurn.status, "completed", `Turn ${turn} of a long chat must complete: ${longTurn.error}`);
    assert.match(longTurn.reply, new RegExp(REPLY, "u"));
  }
  const longSizes = report.requests
    .filter((request) => request.model === LONG_CHAT_MODEL && request.tools > 0)
    .map((request) => Math.ceil(request.characters / 4));
  report.longChatTokens = longSizes;
  assert.ok(longSizes.length >= LONG_CHAT_TURNS, "Each turn of a long chat must reach the server.");
  assert.ok(Math.max(...longSizes) <= LONG_CHAT_WINDOW, "Pi must compact before the server cuts the chat.");

  await writeFile(largeFile, LARGE_TEXT);
  const stepThread = await startThread(client, { cwd: workspace, model: `spark-e2e/${LONG_CHAT_MODEL}` });
  const stepStart = report.requests.length;
  const stepTurn = await runTurn(client, stepThread, { text: LARGE_STEP, timeoutMs: 60_000 });
  assert.equal(
    stepTurn.status,
    "completed",
    "A turn that reads and writes files larger than the window must complete.",
  );
  const stepSizes = report.requests.slice(stepStart).map((request) => Math.ceil(request.characters / 4));
  assert.ok(
    Math.max(...stepSizes) <= LONG_CHAT_WINDOW,
    "Pi must shorten large tool calls and results that do not fit.",
  );
  const nextStep = report.requests.slice(stepStart).find((request) => request.tools > 0 && !request.startsLargeStep);
  assert.ok(
    nextStep && Math.ceil(nextStep.characters / 4) > LONG_CHAT_WINDOW / 2,
    "Pi must not shorten more than is necessary.",
  );

  assert.ok(client.releaseIdleThreads, "Pi must release idle threads.");
  const dataStart = report.requests.length;
  for (const step of DATA_CHARACTERS.flatMap((characters) => [jsonWrite(characters), shortEdits(characters * 2)])) {
    dataSteps = [step, { name: "read", input: SHORT_READ }];
    const dataThread = await startThread(client, { cwd: workspace, model: `spark-e2e/${LONG_CHAT_MODEL}` });
    for (let turn = 1; turn <= DATA_TURNS; turn += 1) {
      const text = turn === 1 ? DATA_STEP : "Say pong.";
      const dataTurn = await runTurn(client, dataThread, { text, timeoutMs: 60_000 });
      const size = JSON.stringify(step.input).length;
      assert.equal(
        dataTurn.status,
        "completed",
        `Turn ${turn} of a chat with a ${step.name} of ${size} characters must complete.`,
      );
      assert.equal(report.requests.at(-1)?.shortReads, 1, "Pi must not change a tool call that is already short.");
      if (turn === 2) await runCauseEffect(client.releaseIdleThreads());
    }
  }
  report.dataTokens = report.requests.slice(dataStart).map((request) => Math.ceil(request.characters / 4));
  assert.ok(Math.max(...report.dataTokens) <= LONG_CHAT_WINDOW, "Pi must shorten a large tool call that does not fit.");

  const oldThread = await startThread(client, { cwd: workspace, model: `spark-e2e/${OLD_CHAT_MODEL}` });
  for (let turn = 1; turn <= LONG_CHAT_TURNS; turn += 1)
    await runTurn(client, oldThread, {
      text: `Note ${turn}. ${"The garden has roses. ".repeat(200)}`,
      timeoutMs: 60_000,
    });
  const sizesOf = (requests: readonly Request[]) =>
    requests.filter((request) => request.model === OLD_CHAT_MODEL).map((request) => Math.ceil(request.characters / 4));
  assert.ok(Math.max(...sizesOf(report.requests)) > LONG_CHAT_WINDOW, "The old chat must be larger than the window.");
  assert.equal(await runCauseEffect(windows.refresh(`spark-e2e/${OLD_CHAT_MODEL}`, () => true)), true);
  await runCauseEffect(client.releaseIdleThreads());
  const oldRequests = report.requests.length;
  let oldStatus: string | null = null;
  for (let attempt = 1; attempt <= OLD_CHAT_TRIES && oldStatus !== "completed"; attempt += 1)
    oldStatus = (await runTurn(client, oldThread, { text: "Say pong.", timeoutMs: 60_000 })).status;
  report.oldChatTokens = sizesOf(report.requests.slice(oldRequests));
  assert.equal(oldStatus, "completed", "A chat that is larger than a new window must continue.");
  assert.ok(Math.max(...report.oldChatTokens) <= LONG_CHAT_WINDOW, "Pi must summarize an old chat in parts that fit.");

  const smallErrors: string[] = [];
  client.on("notification", (notification) => {
    if (notification.method !== "error" || getString(notification.params, "threadId") !== smallThread) return;
    smallErrors.push(getString(getRecord(notification.params, "error"), "message") ?? "");
  });
  const smallTurn = await runTurn(client, smallThread, { text: "Say pong.", timeoutMs: 60_000 });
  report.smallWindow = { error: smallErrors.at(-1) ?? null, status: smallTurn.status };
  assert.equal(smallTurn.status, "failed");
  assert.equal(smallErrors.at(-1), sourceText("error.provider.opencodeContextTooSmall"));
  assert.ok(
    !report.requests.some(
      (request) => request.model === SMALL_MODEL && Math.ceil(request.characters / 4) > SMALL_WINDOW,
    ),
    "A request that the server would cut must not go out.",
  );

  for (const message of messages) {
    assert.ok(!message.includes("sk-e2e"), `A message holds the key: ${message}`);
    assert.ok(!message.includes(HEADER_VALUE), `A message holds the header value: ${message}`);
  }

  await idleThreadsClosed(stateDirectory);
  await stopClients(clients);
  assert.deepEqual((await extensionFiles(stateDirectory)).names, [], "The client must remove the extension.");
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  await stopClients(clients);
  server.close();
  await rm(root, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${report.passed ? "passed" : "failed"}: ${join(OUT, "report.json")}\n`);
}
