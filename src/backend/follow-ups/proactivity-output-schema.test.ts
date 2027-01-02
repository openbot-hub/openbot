import { EventEmitter } from "node:events";
import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import type { AgentModelOption, AgentSummary } from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { defaultFollowUpSettings, type FollowUpItem } from "@openbot/contracts/team-protocol/follow-ups-v1";
import { Effect, Schema } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { ProfileClients } from "../agent/profile-clients";
import { generateTextWithoutTools } from "../agent/profile-generation";
import { WarmGenerations } from "../agent/warm-generations";
import type { AgentClient, AgentProvider, DiagnosticOrigin } from "../agent-client";
import { runCauseEffect } from "../effect-boundary";
import { OpenBotDatabase } from "../openbot-database";
import { PiAgentClient } from "../pi-client";
import { writePiOutputSchemaExtension } from "../pi-output-schema";
import type { AppServerNotification, AppServerRequest, RequestId, ResponseDecoder, RpcError } from "../protocol";
import { isStrictOutputSchema, portableOutputSchema } from "../structured-output";
import { workflowAnswerJsonSchema } from "../workflows/workflow-answers";
import {
  ASSISTANCE_RESULT_OUTPUT_SCHEMA,
  assistanceModel,
  CONFLICT_DECISION_OUTPUT_SCHEMA,
  decodeAssistanceReview,
  STILL_OPEN_OUTPUT_SCHEMA,
  stillOpenCheck,
} from "./assistance-review";
import { type FollowUpModel, followUpReviewer, REVIEW_OUTPUT_SCHEMA, Review, type ReviewInput } from "./review";

const FALLBACK_INSTALLED = Symbol.for("openbot.pi.outputSchemaFallback");
const FALLBACK_STATE = Symbol.for("openbot.pi.outputSchemaState");

const TEST_MODEL: AgentModelOption = {
  provider: "pi",
  id: "local-server/example-model",
  name: "Example Model",
  description: "Test model",
  supportedReasoningEfforts: ["none"],
  defaultReasoningEffort: "none",
};

function expectRecord(value: unknown, label = "record"): DynamicRecord {
  if (!isDynamicRecord(value)) throw new Error(`Expected ${label} to be an object record.`);
  return value;
}

function parseJsonRecord(text: string): DynamicRecord {
  return expectRecord(JSON.parse(text), "JSON payload");
}

function parseStringArray(text: string): readonly string[] {
  return Schema.decodeUnknownSync(Schema.Array(Schema.String))(JSON.parse(text));
}

function setMockFetch(handler: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>): void {
  const wrapped: typeof fetch = Object.assign(handler, { preconnect: originalFetch.preconnect });
  globalThis.fetch = wrapped;
}

function makeAgent(provider: AgentProvider = "pi"): AgentSummary {
  return {
    id: "agent-1",
    name: "Helper",
    title: "",
    description: "",
    notifications: true,
    provider,
    model: TEST_MODEL.id,
    reasoningEffort: "none",
    threadId: "thread-1",
    workspacePath: "/tmp",
    preview: "",
    updatedAt: null,
    avatarSeed: "helper",
    avatarHue: null,
    avatarUrl: null,
  };
}

function makeReviewInput(agent: AgentSummary): ReviewInput {
  return {
    agent,
    settings: defaultFollowUpSettings("UTC"),
    now: Date.parse("2027-01-01T10:00:00.000Z"),
    sources: [
      {
        signal: {
          agentId: agent.id,
          providerKey: "pi:default",
          messageId: "m1",
          at: "2027-01-01T09:50:00.000Z",
          mail: null,
        },
        text: "I will send the updated contract to Alex tomorrow morning.",
      },
    ],
    open: [],
    current: () => true,
  };
}

interface PiExtensionEvent {
  readonly payload: DynamicRecord;
}

interface PiExtensionContext {
  readonly model?: { readonly api?: string };
}

type BeforeRequestHandler = (event: PiExtensionEvent, ctx?: PiExtensionContext) => DynamicRecord | undefined;

async function loadPiExtension(folder: string, schema: DynamicRecord): Promise<BeforeRequestHandler> {
  const path = await runCauseEffect(writePiOutputSchemaExtension(folder, schema));
  const moduleUrl = `${pathToFileURL(path).href}?t=${Date.now()}-${Math.random()}`;
  const loaded: { default: (pi: { on: (name: string, fn: BeforeRequestHandler) => void }) => void } = await import(
    moduleUrl
  );
  let handler: BeforeRequestHandler | null = null;
  loaded.default({
    on: (name, fn) => {
      if (name === "before_provider_request") handler = fn;
    },
  });
  if (!handler) throw new Error("before_provider_request handler was not registered");
  return handler;
}

interface MockClientEvents {
  notification: [AppServerNotification];
  request: [AppServerRequest];
  exit: [Error];
  diagnostic: [string, DiagnosticOrigin?];
}

class MockAgentClient extends EventEmitter<MockClientEvents> implements AgentClient {
  readonly running = true;
  readonly structuredOutput?: boolean;
  readonly threadStarts: DynamicRecord[];
  readonly releasedThreads: string[] = [];
  #turnCount = 0;

  constructor(
    readonly provider: AgentProvider,
    structuredOutput: boolean | undefined,
    private readonly answer: string,
    threadStarts: DynamicRecord[] = [],
    private readonly failFirstTurnWith?: string,
  ) {
    super();
    if (structuredOutput !== undefined) this.structuredOutput = structuredOutput;
    this.threadStarts = threadStarts;
  }

  start(): void {}

  stop() {
    return Effect.void;
  }

  releaseThread(externalThreadId: string) {
    this.releasedThreads.push(externalThreadId);
    return Effect.void;
  }

  notify(_method: string, _params?: unknown): void {}

  respond(_id: RequestId, _result: unknown): void {}

  respondError(_id: RequestId, _error: RpcError): void {}

  request<T>(method: string, params: unknown, decode: ResponseDecoder<T>) {
    if (method === "initialize") return Effect.succeed(decode({}));
    if (method === "config/read") return Effect.succeed(decode({ config: {} }));
    if (method === "thread/start") {
      if (isDynamicRecord(params)) this.threadStarts.push(params);
      return Effect.succeed(decode({ thread: { id: `thread-test-${this.threadStarts.length}` } }));
    }
    if (method === "turn/start") {
      this.#turnCount += 1;
      const attempt = this.#turnCount;
      const threadId = `thread-test-${this.threadStarts.length}`;
      const turnId = `turn-${attempt}`;
      queueMicrotask(() => {
        if (attempt === 1 && this.failFirstTurnWith) {
          this.emit("notification", {
            method: "turn/completed",
            params: {
              threadId,
              turn: { id: turnId, status: "failed", error: { message: this.failFirstTurnWith } },
            },
          });
          return;
        }
        this.emit("notification", {
          method: "item/completed",
          params: { threadId, item: { id: `msg-${attempt}`, type: "agentMessage", text: this.answer } },
        });
        this.emit("notification", {
          method: "turn/completed",
          params: { threadId, turn: { id: turnId, status: "completed" } },
        });
      });
      return Effect.succeed(decode({ turn: { id: turnId } }));
    }
    return Effect.succeed(decode({}));
  }
}

const tempFolders: string[] = [];
const openDatabases: OpenBotDatabase[] = [];
const originalFetch = globalThis.fetch;

async function makeTempFolder(): Promise<string> {
  const folder = await mkdtemp(join(tmpdir(), "openbot-proactivity-schema-test-"));
  tempFolders.push(folder);
  return folder;
}

interface GlobalFallbackStore {
  fetch: typeof fetch;
  [FALLBACK_INSTALLED]?: boolean;
  [FALLBACK_STATE]?: DynamicRecord;
}

afterEach(async () => {
  globalThis.fetch = originalFetch;
  const globalStore: GlobalFallbackStore = globalThis;
  delete globalStore[FALLBACK_INSTALLED];
  delete globalStore[FALLBACK_STATE];
  for (const database of openDatabases.splice(0)) database.close();
  for (const folder of tempFolders.splice(0)) await rm(folder, { recursive: true, force: true });
});

describe("proactivity outputSchema definitions and portable adapter", () => {
  it("builds strict JSON schemas that round-trip through Effect schemas", async () => {
    expect(isStrictOutputSchema(REVIEW_OUTPUT_SCHEMA)).toBe(true);
    expect(isStrictOutputSchema(ASSISTANCE_RESULT_OUTPUT_SCHEMA)).toBe(true);
    expect(isStrictOutputSchema(CONFLICT_DECISION_OUTPUT_SCHEMA)).toBe(true);
    expect(isStrictOutputSchema(STILL_OPEN_OUTPUT_SCHEMA)).toBe(true);

    const reviewPayload = {
      items: [
        {
          source: 0,
          evidence: "I will send the updated contract to Alex tomorrow morning.",
          match: null,
          topic: "commitment",
          title: "Send updated contract to Alex",
          reason: "Promised to send tomorrow morning",
          draft: null,
          due: "2027-01-02T09:00",
          dateQuote: "tomorrow morning",
          wait: {
            person: "Alex",
            subject: "updated contract",
            kind: "reply",
            beforeDay: false,
          },
          earlier: null,
          replaces: null,
          reminder: false,
          change: null,
        },
      ],
      resolved: [],
    };
    const decodedReview = await Effect.runPromise(Schema.decodeUnknownEffect(Review)(reviewPayload));
    expect(decodedReview.items).toHaveLength(1);
    expect(decodedReview.items[0]?.wait?.beforeDay).toBe(false);

    const assistancePayload = {
      ...reviewPayload,
      offer: {
        kind: "nextStep",
        source: 0,
        evidence: "I will send the updated contract to Alex tomorrow morning.",
        earlier: null,
        message: "You planned to send the updated contract to Alex. I drafted a short note.",
        draft: "Hi Alex, here is the updated contract.",
      },
      need: null,
    };
    const decodedAssistance = await Effect.runPromise(decodeAssistanceReview(JSON.stringify(assistancePayload), null));
    expect(decodedAssistance.offer?.kind).toBe("nextStep");

    const conflictPayload = {
      conflict: {
        message: "Your flight lands after the client meeting starts.",
        draft: "Hi, my flight arrives late. Can we move our meeting by 45 minutes?",
      },
    };
    const decodedConflict = await Effect.runPromise(
      decodeAssistanceReview(JSON.stringify(conflictPayload), {
        source: 0,
        earlier: "Client meeting at 14:00",
        evidence: "Flight lands at 14:30",
      }),
    );
    expect(decodedConflict.offer?.kind).toBe("conflict");

    const plan: FollowUpItem = {
      id: "f1",
      agentId: "agent-1",
      topic: "commitment",
      source: "chat",
      messageId: "m1",
      title: "Send updated contract to Alex",
      reason: "Promised to send tomorrow",
      evidence: "I will send the updated contract to Alex tomorrow morning.",
      draft: null,
      dueAt: null,
      snoozedUntil: null,
      state: "open",
      pinned: false,
      sourceAt: "2027-01-01T09:50:00.000Z",
      updatedAt: "2027-01-01T09:50:00.000Z",
    };
    const stillOpen = stillOpenCheck(
      plan,
      { message: "Ready to send?", draft: "Hi Alex, attached." },
      [{ id: "c1", from: "user", text: "I just sent the updated contract to Alex." }],
      (text) => text,
    );
    expect(stillOpen.outputSchema).toEqual(STILL_OPEN_OUTPUT_SCHEMA);
    const decodedStillOpen = await Effect.runPromise(
      stillOpen.decode(
        JSON.stringify({
          userStep: null,
          state: "finished",
          outdated: true,
          quote: "I just sent the updated contract to Alex.",
        }),
      ),
    );
    expect(decodedStillOpen).toEqual({ over: "finished", outdated: true });
  });

  it("strips schema bounds in portableOutputSchema while preserving property names", () => {
    const schemaWithNamedField: DynamicRecord = {
      type: "object",
      additionalProperties: false,
      required: ["maxLength", "items"],
      properties: {
        maxLength: { type: "string", minLength: 1, maxLength: 240 },
        items: {
          type: "array",
          maxItems: 6,
          items: { type: "string", enum: ["done", "dismissed"] },
        },
      },
    };
    const portable = portableOutputSchema(schemaWithNamedField);
    const properties = expectRecord(portable.properties, "properties");
    expect(properties.maxLength).toEqual({ type: "string" });
    expect(properties.items).toEqual({
      type: "array",
      items: { type: "string", enum: ["done", "dismissed"] },
    });
    expect(isStrictOutputSchema(portable)).toBe(true);

    const optionalWorkflowSchema = workflowAnswerJsonSchema([
      { name: "summary", type: "text", optional: false, labels: [] },
      { name: "note", type: "text", optional: true, labels: [] },
    ]);
    expect(isStrictOutputSchema(optionalWorkflowSchema)).toBe(false);
  });
});

describe("followUpReviewer and assistanceModel outputSchema wiring", () => {
  it("passes REVIEW_OUTPUT_SCHEMA from followUpReviewer through WarmGenerations to thread/start", async () => {
    const threadStarts: DynamicRecord[] = [];
    const profileClients = new ProfileClients();
    const warmGenerations = new WarmGenerations({
      ownerFor: () => null,
      createClient: (provider) => new MockAgentClient(provider, true, '{"items":[],"resolved":[]}', threadStarts),
      profileClients,
    });
    const options: FollowUpModel = {
      profileClients,
      warmGenerations,
      models: () => Effect.succeed([TEST_MODEL]),
      redact: (text) => text,
      usageObserver: () => () => {},
    };
    const reviewer = followUpReviewer(options);
    const result = await Effect.runPromise(reviewer(makeReviewInput(makeAgent("pi")), () => "session-1"));
    expect(result).toEqual({ items: [], resolved: [] });
    expect(threadStarts).toHaveLength(1);
    expect(threadStarts[0]?.outputSchema).toEqual(REVIEW_OUTPUT_SCHEMA);
  });

  it("forwards ASSISTANCE_RESULT_OUTPUT_SCHEMA, CONFLICT_DECISION_OUTPUT_SCHEMA, and null in assistanceModel", async () => {
    const folder = await makeTempFolder();
    const database = new OpenBotDatabase(folder);
    openDatabases.push(database);
    const threadStarts: DynamicRecord[] = [];
    const profileClients = new ProfileClients();
    const warmGenerations = new WarmGenerations({
      ownerFor: () => null,
      createClient: (provider) => new MockAgentClient(provider, true, '{"conflict":null}', threadStarts),
      profileClients,
    });
    const options: FollowUpModel = {
      profileClients,
      warmGenerations,
      models: () => Effect.succeed([TEST_MODEL]),
      redact: (text) => text,
      usageObserver: () => () => {},
    };
    const model = assistanceModel(options, database.usage, {
      describe: () => ({ model: TEST_MODEL.id, remainingPercent: null }),
      available: () => true,
    });
    const agent = makeAgent("pi");

    await Effect.runPromise(
      model.generate({
        agent,
        model: TEST_MODEL.id,
        start: () => "res-1",
        investigation: false,
        prompt: "check conflict",
        outputSchema: CONFLICT_DECISION_OUTPUT_SCHEMA,
        current: () => true,
      }),
    );
    await Effect.runPromise(
      model.generate({
        agent,
        model: TEST_MODEL.id,
        start: () => "res-2",
        investigation: false,
        prompt: "check assistance",
        outputSchema: ASSISTANCE_RESULT_OUTPUT_SCHEMA,
        current: () => true,
      }),
    );
    await Effect.runPromise(
      model.generate({
        agent,
        model: TEST_MODEL.id,
        start: () => "res-3",
        investigation: false,
        prompt: "no schema",
        current: () => true,
      }),
    );

    expect(threadStarts).toHaveLength(3);
    expect(threadStarts[0]?.outputSchema).toEqual(CONFLICT_DECISION_OUTPUT_SCHEMA);
    expect(threadStarts[1]?.outputSchema).toEqual(ASSISTANCE_RESULT_OUTPUT_SCHEMA);
    expect("outputSchema" in (threadStarts[2] ?? {})).toBe(false);
  });
});

describe("generateTextWithoutTools provider instruction and schema handling", () => {
  it("passes outputSchema to Pi with toolless text instructions instead of Claude StructuredOutput tool instructions", async () => {
    const client = new MockAgentClient("pi", true, '{"items":[],"resolved":[]}');
    const answer = await runCauseEffect(
      generateTextWithoutTools(client, TEST_MODEL, "review", () => false, undefined, "text", [], REVIEW_OUTPUT_SCHEMA),
    );
    expect(answer).toBe('{"items":[],"resolved":[]}');
    expect(client.threadStarts).toHaveLength(1);
    expect(client.threadStarts[0]?.outputSchema).toEqual(REVIEW_OUTPUT_SCHEMA);
    expect(String(client.threadStarts[0]?.developerInstructions)).not.toContain("StructuredOutput");
    expect(String(client.threadStarts[0]?.developerInstructions)).toContain("Tools are unavailable");
  });

  it("keeps Claude StructuredOutput tool instructions when provider is claude", async () => {
    const client = new MockAgentClient("claude", true, '{"items":[],"resolved":[]}');
    await runCauseEffect(
      generateTextWithoutTools(client, TEST_MODEL, "review", () => false, undefined, "text", [], REVIEW_OUTPUT_SCHEMA),
    );
    expect(client.threadStarts).toHaveLength(1);
    expect(client.threadStarts[0]?.outputSchema).toEqual(REVIEW_OUTPUT_SCHEMA);
    expect(String(client.threadStarts[0]?.developerInstructions)).toContain("StructuredOutput");
  });

  it("omits outputSchema gracefully for providers without structuredOutput support", async () => {
    const client = new MockAgentClient("opencode", undefined, '{"items":[],"resolved":[]}');
    const answer = await runCauseEffect(
      generateTextWithoutTools(client, TEST_MODEL, "review", () => false, undefined, "text", [], REVIEW_OUTPUT_SCHEMA),
    );
    expect(answer).toBe('{"items":[],"resolved":[]}');
    expect(client.threadStarts).toHaveLength(1);
    expect("outputSchema" in (client.threadStarts[0] ?? {})).toBe(false);
  });

  it("retries Claude prompt-only on schema rejection while retaining the single beforeStart reservation", async () => {
    const client = new MockAgentClient(
      "claude",
      true,
      '{"items":[],"resolved":[]}',
      [],
      "400 invalid_request_error: output_format json_schema is not supported",
    );
    let reservations = 0;
    const answer = await runCauseEffect(
      generateTextWithoutTools(
        client,
        TEST_MODEL,
        "review",
        () => false,
        {
          beforeStart: () => {
            reservations += 1;
            return reservations === 1;
          },
          observe: () => {},
        },
        "text",
        [],
        REVIEW_OUTPUT_SCHEMA,
      ),
    );
    expect(answer).toBe('{"items":[],"resolved":[]}');
    expect(reservations).toBe(1);
    expect(client.releasedThreads).toEqual(["thread-test-1"]);
    expect(client.threadStarts).toHaveLength(2);
    expect(client.threadStarts[0]?.outputSchema).toEqual(REVIEW_OUTPUT_SCHEMA);
    expect(String(client.threadStarts[0]?.developerInstructions)).toContain("StructuredOutput");
    expect("outputSchema" in (client.threadStarts[1] ?? {})).toBe(false);
    expect(String(client.threadStarts[1]?.developerInstructions)).not.toContain("StructuredOutput");
  });
});

describe("Pi output-schema extension injection and graceful 400 fallback", () => {
  it("injects strict response_format on openai-completions and falls back from full to portable to prompt-only on 400", async () => {
    const sentBodies: DynamicRecord[] = [];
    let call = 0;
    setMockFetch(async (_input, init) => {
      call += 1;
      const body = parseJsonRecord(String(init?.body ?? "{}"));
      sentBodies.push(body);
      if (call === 1)
        return new Response(JSON.stringify({ error: { message: "Invalid schema: maxLength is not supported" } }), {
          status: 400,
        });
      if (call === 2)
        return new Response(JSON.stringify({ error: { message: "response_format json_schema is not supported" } }), {
          status: 400,
        });
      return new Response(JSON.stringify({ choices: [{ message: { content: '{"items":[],"resolved":[]}' } }] }), {
        status: 200,
      });
    });

    const folder = await makeTempFolder();
    const beforeRequest = await loadPiExtension(folder, REVIEW_OUTPUT_SCHEMA);
    const basePayload: DynamicRecord = {
      model: "example-model",
      messages: [{ role: "user", content: "review" }],
    };
    const mutated = beforeRequest({ payload: basePayload }, { model: { api: "openai-completions" } });
    expect(mutated).toBeDefined();

    const response = await globalThis.fetch("http://127.0.0.1:9999/v1/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", "content-length": "9999" },
      body: JSON.stringify(mutated),
    });
    expect(response.status).toBe(200);
    expect(sentBodies).toHaveLength(3);

    const firstRf = expectRecord(sentBodies[0]?.response_format, "first response_format");
    const firstJs = expectRecord(firstRf.json_schema, "first json_schema");
    expect(firstJs.strict).toBe(true);
    expect(firstJs.schema).toEqual(REVIEW_OUTPUT_SCHEMA);

    const secondRf = expectRecord(sentBodies[1]?.response_format, "second response_format");
    const secondJs = expectRecord(secondRf.json_schema, "second json_schema");
    expect(secondJs.schema).toEqual(portableOutputSchema(REVIEW_OUTPUT_SCHEMA));

    expect("response_format" in (sentBodies[2] ?? {})).toBe(false);

    // Subsequent turns stay degraded to prompt-only without wasting another 400
    expect(beforeRequest({ payload: basePayload }, { model: { api: "openai-completions" } })).toBeUndefined();
  });

  it("caches portable mode when bounds are rejected but portable strict schema succeeds", async () => {
    const sentBodies: DynamicRecord[] = [];
    let call = 0;
    setMockFetch(async (_input, init) => {
      call += 1;
      const body = parseJsonRecord(String(init?.body ?? "{}"));
      sentBodies.push(body);
      if (call === 1)
        return new Response(JSON.stringify({ error: { message: "maxItems is not supported in strict mode" } }), {
          status: 400,
        });
      return new Response(JSON.stringify({ ok: true }), { status: 200 });
    });

    const folder = await makeTempFolder();
    const beforeRequest = await loadPiExtension(folder, REVIEW_OUTPUT_SCHEMA);
    const payload: DynamicRecord = { model: "gpt-4o-mini", messages: [{ role: "user", content: "review" }] };
    const first = beforeRequest({ payload }, { model: { api: "openai-completions" } });
    const response = await globalThis.fetch("https://api.example.test/v1/chat/completions", {
      method: "POST",
      body: JSON.stringify(first),
    });
    expect(response.status).toBe(200);
    expect(sentBodies).toHaveLength(2);

    const next = beforeRequest({ payload }, { model: { api: "openai-completions" } });
    const nextRf = expectRecord(next?.response_format, "next response_format");
    const nextJs = expectRecord(nextRf.json_schema, "next json_schema");
    expect(nextJs.schema).toEqual(portableOutputSchema(REVIEW_OUTPUT_SCHEMA));
  });

  it("does not retry unrelated non-schema 400 errors such as context_length_exceeded", async () => {
    let calls = 0;
    setMockFetch(async () => {
      calls += 1;
      return new Response(JSON.stringify({ error: { message: "context_length_exceeded" } }), { status: 400 });
    });

    const folder = await makeTempFolder();
    const beforeRequest = await loadPiExtension(folder, REVIEW_OUTPUT_SCHEMA);
    const mutated = beforeRequest(
      { payload: { model: "example-model", messages: [{ role: "user", content: "review" }] } },
      { model: { api: "openai-completions" } },
    );
    const response = await globalThis.fetch("http://127.0.0.1:9999/v1/chat/completions", {
      method: "POST",
      body: JSON.stringify(mutated),
    });
    expect(response.status).toBe(400);
    expect(calls).toBe(1);
  });

  it("supports openai-responses, google-generative-ai, anthropic-messages, and leaves tools or unknown APIs untouched", async () => {
    const sentBodies: DynamicRecord[] = [];
    let call = 0;
    setMockFetch(async (_input, init) => {
      call += 1;
      const body = parseJsonRecord(String(init?.body ?? "{}"));
      sentBodies.push(body);
      if (call === 1) return new Response("unsupported responseJsonSchema", { status: 400 });
      return new Response("{}", { status: 200 });
    });

    const folder = await makeTempFolder();
    const beforeRequest = await loadPiExtension(folder, CONFLICT_DECISION_OUTPUT_SCHEMA);

    const responsesPayload = beforeRequest(
      { payload: { model: "gpt-5", input: [{ role: "user", content: "hi" }], text: { verbosity: "low" } } },
      { model: { api: "openai-responses" } },
    );
    const responsesText = expectRecord(responsesPayload?.text, "responses text");
    expect(responsesText.verbosity).toBe("low");
    const responsesFormat = expectRecord(responsesText.format, "responses format");
    expect(responsesFormat.schema).toEqual(portableOutputSchema(CONFLICT_DECISION_OUTPUT_SCHEMA));

    const anthropicPayload = beforeRequest(
      { payload: { model: "claude", system: "sys", messages: [{ role: "user", content: "hi" }] } },
      { model: { api: "anthropic-messages" } },
    );
    const outputConfig = expectRecord(anthropicPayload?.output_config, "output_config");
    const outputFormat = expectRecord(outputConfig.format, "output_config.format");
    expect(outputFormat.schema).toEqual(portableOutputSchema(CONFLICT_DECISION_OUTPUT_SCHEMA));

    // Tools present or unknown API -> untouched
    expect(
      beforeRequest(
        { payload: { model: "m", messages: [], tools: [{ type: "function" }] } },
        { model: { api: "openai-completions" } },
      ),
    ).toBeUndefined();
    expect(
      beforeRequest({ payload: { model: "m", messages: [] } }, { model: { api: "bedrock-converse-stream" } }),
    ).toBeUndefined();

    // Google SDK passes generation settings in `config`, which @google/genai serializes into wire `generationConfig`
    const geminiSdkPayload = beforeRequest(
      { payload: { contents: [{ role: "user", parts: [{ text: "hi" }] }], config: { temperature: 0.2 } } },
      { model: { api: "google-generative-ai" } },
    );
    const geminiSdkConfig = expectRecord(geminiSdkPayload?.config, "gemini sdk config");
    expect(geminiSdkConfig.temperature).toBe(0.2);
    expect(geminiSdkConfig.responseMimeType).toBe("application/json");
    expect(geminiSdkConfig.responseJsonSchema).toEqual(CONFLICT_DECISION_OUTPUT_SCHEMA);

    const wireBody = {
      contents: geminiSdkPayload?.contents,
      generationConfig: geminiSdkConfig,
    };
    const res = await globalThis.fetch("https://generativelanguage.googleapis.com/v1beta/models/g:stream", {
      method: "POST",
      body: JSON.stringify(wireBody),
    });
    expect(res.status).toBe(200);
    expect(sentBodies).toHaveLength(2);
    const secondConfig = expectRecord(sentBodies[1]?.generationConfig, "second generationConfig");
    expect(secondConfig.temperature).toBe(0.2);
    expect(secondConfig.responseJsonSchema).toEqual(portableOutputSchema(CONFLICT_DECISION_OUTPUT_SCHEMA));
  });

  it("sets strict: false for non-strict schemas with optional properties", async () => {
    const folder = await makeTempFolder();
    const optionalSchema = workflowAnswerJsonSchema([
      { name: "summary", type: "text", optional: false, labels: [] },
      { name: "note", type: "text", optional: true, labels: [] },
    ]);
    const beforeRequest = await loadPiExtension(folder, optionalSchema);
    const mutated = beforeRequest(
      { payload: { model: "m", messages: [{ role: "user", content: "hi" }] } },
      { model: { api: "openai-completions" } },
    );
    const rf = expectRecord(mutated?.response_format, "response_format");
    const js = expectRecord(rf.json_schema, "json_schema");
    expect(js.strict).toBe(false);
  });
});

describe("PiAgentClient outputSchema spawn wiring", () => {
  it("attaches output-schema.mjs when profileGeneration receives outputSchema and omits it otherwise", async () => {
    const folder = await makeTempFolder();
    const argsLog = join(folder, "spawn-args.jsonl");
    const fakePi = join(folder, "fake-pi.mjs");
    await writeFile(
      fakePi,
      `#!${process.execPath}
import { appendFileSync } from "node:fs";
import { createInterface } from "node:readline";

appendFileSync(${JSON.stringify(argsLog)}, JSON.stringify(process.argv.slice(2)) + "\\n");
const sessionFile = ${JSON.stringify(join(folder, "session.jsonl"))};
createInterface({ input: process.stdin }).on("line", (line) => {
  if (!line.trim()) return;
  const cmd = JSON.parse(line);
  if (cmd.type === "get_state") {
    process.stdout.write(JSON.stringify({ type: "response", id: cmd.id, command: "get_state", success: true, data: { sessionFile } }) + "\\n");
  } else if (cmd.type === "get_available_models") {
    process.stdout.write(JSON.stringify({ type: "response", id: cmd.id, command: "get_available_models", success: true, data: { models: [{ provider: "local", id: "example" }] } }) + "\\n");
  } else {
    process.stdout.write(JSON.stringify({ type: "response", id: cmd.id, command: cmd.type, success: true, data: {} }) + "\\n");
  }
});
`,
      { mode: 0o755 },
    );
    await chmod(fakePi, 0o755);

    const client = new PiAgentClient(
      { executable: fakePi, version: "1.0.0", source: "system" },
      { profileGeneration: true, providerStateDirectory: folder },
    );
    expect(client.structuredOutput).toBe(true);
    client.start();
    try {
      await runCauseEffect(
        client.request(
          "thread/start",
          {
            cwd: folder,
            model: "local/example",
            profileGeneration: true,
            outputSchema: REVIEW_OUTPUT_SCHEMA,
          },
          (value) => (isDynamicRecord(value) ? value : {}),
        ),
      );
      await runCauseEffect(
        client.request(
          "thread/start",
          {
            cwd: folder,
            model: "local/example",
            profileGeneration: true,
          },
          (value) => (isDynamicRecord(value) ? value : {}),
        ),
      );
    } finally {
      await runCauseEffect(client.stop());
    }

    const lines = (await readFile(argsLog, "utf8")).trim().split("\n").map(parseStringArray);
    expect(lines).toHaveLength(2);
    const firstExtIndex = lines[0]?.indexOf("--extension") ?? -1;
    expect(firstExtIndex).toBeGreaterThanOrEqual(0);
    expect(lines[0]?.[firstExtIndex + 1]).toMatch(/output-schema\.mjs$/u);
    expect(lines[0]).toContain("--no-tools");
    expect(lines[0]).toContain("--no-mcp");
    expect(lines[1]?.some((arg) => arg.endsWith("output-schema.mjs"))).toBe(false);
  });
});
