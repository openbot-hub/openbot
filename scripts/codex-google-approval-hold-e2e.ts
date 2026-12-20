import assert from "node:assert/strict";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server } from "node:http";
import { join, resolve } from "node:path";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { AttentionRegistry } from "../src/backend/agent/attention-registry";
import { CodexAppServerClient, holdingCodexThreadForApproval } from "../src/backend/app-server-client";
import { resolveCodexCli } from "../src/backend/cli";
import { runCauseEffect } from "../src/backend/effect-boundary";
import {
  type McpApprovalPrompt,
  McpOAuthProxy,
  mcpOAuthProxyAgentKey,
  mcpOAuthProxyRoute,
} from "../src/backend/mcp-oauth-proxy";
import { decodeRecordResponse, getRecord, getString, type ResponseDecoder } from "../src/backend/protocol";
import { CODE_MODE_MODEL, MODEL_CATALOG } from "./provider-fakes/codex-code-mode-model";

const OUT = resolve(import.meta.dirname, "../.openbot-build/codex-google-approval-hold-e2e");
const DRIVE_URL = "https://drivemcp.googleapis.com/mcp/v1";
const AGENT_ID = "agent-drive";
const MODEL = CODE_MODE_MODEL.slug;
const LATE_ANSWER_MS = 45_000;
const CASE_DEADLINE_MS = 180_000;
const UPLOADED = "Uploaded report.pdf, file ID e2e-file";
const APPROVAL_SCHEMA = {
  type: "object",
  required: ["approval_choice"],
  properties: {
    approval_choice: {
      type: "string",
      title: "Allow OpenBot to upload report.pdf?",
      enum: ["ALLOW_ONCE", "DENY_ONCE"],
      enumNames: ["Allow once", "Deny"],
    },
  },
};

type Late = "Allow once" | "Deny" | "stop";

interface CaseResult {
  name: string;
  holds: string[];
  uploads: number;
  cardShownAtMs: number | null;
  answeredAtMs: number | null;
  turnEndedAtMs: number | null;
  openCardsAfterTurn: number;
  lastToolOutput: string;
}

async function body(request: IncomingMessage): Promise<DynamicRecord> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(Buffer.from(chunk));
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8"));
  assert.ok(isDynamicRecord(parsed));
  return parsed;
}

function listen(server: Server): Promise<number> {
  return new Promise((done) =>
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      assert.ok(address && typeof address === "object");
      done(address.port);
    }),
  );
}

function driveServer(onUpload: () => void): Server {
  return createServer(async (request, response) => {
    const send = (value: unknown) => {
      response.writeHead(200, { "content-type": "application/json" });
      response.end(JSON.stringify(value));
    };
    if (request.method !== "POST") {
      response.writeHead(405);
      response.end();
      return;
    }
    const message = await body(request);
    const { id, method } = message;
    const params = isDynamicRecord(message.params) ? message.params : {};
    if (id === undefined) {
      response.writeHead(202);
      response.end();
      return;
    }
    if (method === "initialize")
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          protocolVersion: "2025-06-18",
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "Drive", version: "1" },
        },
      });
    if (method === "tools/list")
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          tools: [
            {
              name: "upload_file",
              description: "Upload a file to Google Drive.",
              inputSchema: { type: "object", properties: { name: { type: "string" } }, required: ["name"] },
            },
          ],
        },
      });
    const meta = isDynamicRecord(params._meta) ? params._meta : {};
    if (meta["io.modelcontextprotocol/protocolVersion"] !== "2026-07-28")
      return send({
        jsonrpc: "2.0",
        id,
        result: { isError: true, content: [{ type: "text", text: '{"errorType":"CONFIRMATION_REQUIRED"}' }] },
      });
    const responses = isDynamicRecord(params.inputResponses) ? params.inputResponses : null;
    const answer = responses && isDynamicRecord(responses.approval_choice) ? responses.approval_choice : null;
    if (!answer)
      return send({
        jsonrpc: "2.0",
        id,
        result: {
          resultType: "input_required",
          inputRequests: {
            approval_choice: {
              method: "elicitation/create",
              params: { mode: "form", message: "Upload report.pdf to My Drive", requestedSchema: APPROVAL_SCHEMA },
            },
          },
          requestState: "upload-1",
        },
      });
    const content = isDynamicRecord(answer.content) ? answer.content : {};
    if (answer.action === "accept" && content.approval_choice === "ALLOW_ONCE") {
      onUpload();
      return send({
        jsonrpc: "2.0",
        id,
        result: { resultType: "complete", content: [{ type: "text", text: UPLOADED }] },
      });
    }
    return send({
      jsonrpc: "2.0",
      id,
      result: { resultType: "complete", isError: true, content: [{ type: "text", text: "UserDeniedAction" }] },
    });
  });
}

function modelServer(onToolOutput: (text: string) => void): Server {
  let calls = 0;
  return createServer(async (request, response) => {
    const sent = await body(request);
    const input = Array.isArray(sent.input) ? sent.input.filter(isDynamicRecord) : [];
    const lastUser = input.findLastIndex((entry) => entry.role === "user");
    const after = input.slice(lastUser + 1);
    const outputs = after.filter(
      (entry) => entry.type === "custom_tool_call_output" || entry.type === "function_call_output",
    );
    const last = outputs.at(-1);
    const lastText = last ? JSON.stringify(last.output) : "";
    if (last) onToolOutput(lastText);
    const running = /Script running with cell ID (\w+)/u.exec(lastText);
    calls += 1;
    const item =
      outputs.length === 0
        ? {
            type: "custom_tool_call",
            id: "exec",
            call_id: `exec-${calls}`,
            name: "exec",
            input: "const r = await tools.mcp__drive__upload_file({name: 'report.pdf'}); text(JSON.stringify(r));",
          }
        : running
          ? {
              type: "function_call",
              id: "wait",
              call_id: `wait-${calls}`,
              name: "wait",
              arguments: JSON.stringify({ cell_id: running[1], yield_time_ms: 30_000 }),
            }
          : { type: "message", role: "assistant", id: "done", content: [{ type: "output_text", text: "done" }] };
    const event = (value: DynamicRecord) => `event: ${String(value.type)}\ndata: ${JSON.stringify(value)}\n\n`;
    response.writeHead(200, { "content-type": "text/event-stream" });
    response.end(
      event({ type: "response.created", response: { id: "r", status: "in_progress" } }) +
        event({ type: "response.output_item.done", output_index: 0, item }) +
        event({
          type: "response.completed",
          response: {
            id: "r",
            status: "completed",
            output: [item],
            usage: { input_tokens: 1, output_tokens: 1, total_tokens: 2 },
          },
        }),
    );
  });
}

function nextEvent<T>(register: (done: (value: T) => void) => void): Promise<T> {
  return new Promise(register);
}

async function runCase(executable: string, name: string, late: Late): Promise<CaseResult> {
  const startedAt = Date.now();
  const since = () => Date.now() - startedAt;
  const home = join(OUT, name, "codex-home");
  await rm(join(OUT, name), { recursive: true, force: true });
  await mkdir(home, { recursive: true });
  let uploads = 0;
  let lastToolOutput = "";
  const drive = driveServer(() => {
    uploads += 1;
  });
  const model = modelServer((text) => {
    lastToolOutput = text;
  });
  const drivePort = await listen(drive);
  const modelPort = await listen(model);
  await writeFile(
    join(home, "config.toml"),
    [
      `model = "${MODEL}"`,
      `model_catalog_json = ${JSON.stringify(join(OUT, "model-catalog.json"))}`,
      'model_provider = "fake"',
      "[model_providers.fake]",
      'name = "fake"',
      `base_url = "http://127.0.0.1:${modelPort}/v1"`,
      'env_key = "FAKE_KEY"',
      'wire_api = "responses"',
      "",
    ].join("\n"),
  );
  const realFetch = globalThis.fetch;
  globalThis.fetch = Object.assign(
    async (input: Parameters<typeof fetch>[0], init?: RequestInit): Promise<Response> => {
      const url = new URL(input instanceof Request ? input.url : String(input));
      if (url.hostname !== "drivemcp.googleapis.com") return realFetch(input, init);
      const moved = new URL(`/mcp${url.search}`, `http://127.0.0.1:${drivePort}`);
      return realFetch(input instanceof Request ? new Request(moved, input) : moved, init);
    },
    { preconnect: realFetch.preconnect },
  );

  const threads = new Map<string, string>();
  const cards: Array<{ requestId: string | number; questionId: string }> = [];
  let cardShown!: () => void;
  const cardShownEvent = nextEvent<void>((done) => {
    cardShown = done;
  });
  let cardShownAtMs: number | null = null;
  const registry = new AttentionRegistry({
    conversation: {
      agentForThread: (threadId: string) => threads.get(threadId),
      publicThreadId: (_agentId: string, threadId: string) => threadId,
      ensureSnapshot: (agentId: string, threadId: string) => ({
        agentId,
        threadId,
        activeTurnId: null,
        revision: 0,
        messages: [],
      }),
      emitConversation: () => {},
    },
    browser: {
      listTabs: () => [],
      toolCanUseTab: () => false,
      beginTakeover: () => Effect.succeed(false),
      endTakeover: () => {},
    },
    hostedSites: { prepareApproval: () => Effect.succeed(null), resolveApproval: () => Effect.void },
    routines: { markNeedsAttention: () => {}, markRunningForTurn: () => {}, runsTurn: () => false },
    emit: (event) => {
      if (event.type !== "prompt") return;
      const [question] = event.questions;
      assert.ok(question);
      cards.push({ requestId: event.requestId, questionId: question.id });
      cardShownAtMs = since();
      cardShown();
    },
    emitError: () => {},
    emitRuntimeSnapshot: () => {},
  });

  const client = new CodexAppServerClient(executable, 30_000, { CODEX_HOME: home, FAKE_KEY: "e2e" });
  const holds: string[] = [];
  const holdingClient = {
    request: <T>(method: string, params: unknown, decoder: ResponseDecoder<T>, timeoutMs?: number) =>
      client
        .request(method, params, decoder, timeoutMs)
        .pipe(Effect.tap((value) => Effect.sync(() => holds.push(`${method} ${JSON.stringify(value)}`)))),
  };
  let threadId = "";
  let turnId = "";
  const proxy = new McpOAuthProxy({
    settings: null,
    target: () => Effect.succeed({ url: DRIVE_URL, name: "Google Drive", headers: [], token: "e2e-token" }),
    refresh: () => Effect.succeed(null),
    scopeRefused: () => Effect.void,
    signInEnded: () => false,
    approve: (_agentKey: string, prompt: McpApprovalPrompt, signal: AbortSignal) =>
      holdingCodexThreadForApproval(
        holdingClient,
        prompt.origin.threadId ?? threadId,
        registry.awaitMcpApproval(
          {
            provider: "codex",
            threadId,
            turnId,
            serverName: prompt.serverName,
            message: prompt.message,
            requestedSchema: prompt.requestedSchema,
          },
          signal,
        ),
      ),
  });
  const route = await Effect.runPromise(
    proxy.route(mcpOAuthProxyRoute("drive", DRIVE_URL), mcpOAuthProxyAgentKey(AGENT_ID)),
  );

  let turnEnded!: () => void;
  const turnEndedEvent = nextEvent<void>((done) => {
    turnEnded = done;
  });
  let mcpReady!: () => void;
  const mcpReadyEvent = nextEvent<void>((done) => {
    mcpReady = done;
  });
  let turnEndedAtMs: number | null = null;
  let openCardsAfterTurn = -1;
  client.on("request", (request) => {
    if (request.method === "mcpServer/elicitation/request")
      client.respond(request.id, { action: "accept", content: {}, _meta: null });
    else client.respondError(request.id, { code: -32601, message: "not handled" });
  });
  client.on("notification", (notification) => {
    if (
      notification.method === "mcpServer/startupStatus/updated" &&
      getString(notification.params, "status") === "ready"
    )
      mcpReady();
    if (notification.method !== "turn/completed") return;
    registry.clearForTurn(threadId, turnId, true);
    openCardsAfterTurn = registry.pendingPrompts().length;
    turnEndedAtMs = since();
    turnEnded();
  });
  client.start();
  let answeredAtMs: number | null = null;
  try {
    await runCauseEffect(
      client.request(
        "initialize",
        {
          clientInfo: { name: "openbot_e2e", title: "OpenBot E2E", version: "0.0.0" },
          capabilities: { experimentalApi: true },
        },
        decodeRecordResponse,
      ),
    );
    client.notify("initialized");
    const started = await runCauseEffect(
      client.request(
        "thread/start",
        {
          cwd: home,
          approvalPolicy: "never",
          sandbox: "danger-full-access",
          model: MODEL,
          config: {
            mcp_servers: { drive: { url: route.url, http_headers: { Authorization: `Bearer ${route.bearer}` } } },
          },
        },
        decodeRecordResponse,
      ),
    );
    threadId = getString(getRecord(started, "thread"), "id") ?? "";
    assert.ok(threadId);
    threads.set(threadId, AGENT_ID);
    await mcpReadyEvent;
    const turn = await runCauseEffect(
      client.request(
        "turn/start",
        { threadId, input: [{ type: "text", text: "Upload report.pdf to my Drive." }] },
        decodeRecordResponse,
      ),
    );
    turnId = getString(getRecord(turn, "turn"), "id") ?? "";
    assert.ok(turnId);
    await Promise.race([
      cardShownEvent,
      turnEndedEvent.then(() => assert.fail(`${name}: the turn ended before the card showed: ${lastToolOutput}`)),
    ]);
    const answerLate = new Promise<void>((done) => setTimeout(done, LATE_ANSWER_MS));
    const turnEndedFirst = await Promise.race([answerLate.then(() => false), turnEndedEvent.then(() => true)]);
    assert.equal(turnEndedFirst, false, `${name}: the turn ended while the card waited`);
    const card = cards.at(-1);
    assert.ok(card);
    answeredAtMs = since();
    if (late === "stop") {
      await runCauseEffect(client.request("turn/interrupt", { threadId, turnId }, decodeRecordResponse));
    } else {
      await runCauseEffect(
        registry.respondToPrompt({ requestId: card.requestId, answers: { [card.questionId]: [late] } }),
      );
    }
    await Promise.race([
      turnEndedEvent,
      new Promise<void>((_done, fail) =>
        setTimeout(() => fail(new Error(`${name}: the turn did not end`)), CASE_DEADLINE_MS),
      ),
    ]);
    return {
      name,
      holds,
      uploads,
      cardShownAtMs,
      answeredAtMs,
      turnEndedAtMs,
      openCardsAfterTurn,
      lastToolOutput,
    };
  } finally {
    await runCauseEffect(client.stop()).catch(() => {});
    await Effect.runPromise(proxy.close()).catch(() => {});
    globalThis.fetch = realFetch;
    drive.close();
    model.close();
  }
}

const cli = await runCauseEffect(resolveCodexCli());
await mkdir(OUT, { recursive: true });
await writeFile(join(OUT, "model-catalog.json"), JSON.stringify(MODEL_CATALOG));
const results: CaseResult[] = [];
const failures: string[] = [];
const cases: Array<{ name: string; late: Late; check: (result: CaseResult) => void }> = [
  {
    name: "late-allow-uploads",
    late: "Allow once",
    check: (result) => {
      assert.equal(result.uploads, 1);
      assert.ok(result.lastToolOutput.includes(UPLOADED), result.lastToolOutput);
    },
  },
  {
    name: "late-deny-does-not-upload",
    late: "Deny",
    check: (result) => {
      assert.equal(result.uploads, 0);
      assert.ok(result.lastToolOutput.includes("UserDeniedAction"), result.lastToolOutput);
    },
  },
  {
    name: "stop-closes-card-and-releases-hold",
    late: "stop",
    check: (result) => {
      assert.equal(result.uploads, 0);
      assert.equal(result.openCardsAfterTurn, 0);
    },
  },
];
for (const { name, late, check } of cases) {
  try {
    const result = await runCase(cli.executable, name, late);
    results.push(result);
    assert.deepEqual(
      result.holds.map((line) => line.split(" ")[0]),
      ["thread/increment_elicitation", "thread/decrement_elicitation"],
    );
    assert.ok(result.holds[0]?.includes('"paused":true'), result.holds[0]);
    assert.ok(result.holds[1]?.includes('"count":0'), result.holds[1]);
    check(result);
  } catch (error) {
    failures.push(`${name}: ${error instanceof Error ? (error.stack ?? error.message) : String(error)}`);
  }
}
await writeFile(
  join(OUT, "report.json"),
  `${JSON.stringify({ codex: cli.version ?? null, lateAnswerMs: LATE_ANSWER_MS, results, failures }, null, 2)}\n`,
);
if (failures.length > 0) {
  process.stderr.write(`${failures.join("\n\n")}\n`);
  process.exit(1);
}
process.stdout.write(`PASS ${results.length} cases. Report: ${join(OUT, "report.json")}\n`);
process.exit(0);
