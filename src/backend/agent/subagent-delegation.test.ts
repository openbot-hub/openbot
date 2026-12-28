import { EventEmitter } from "node:events";
import {
  type AgentModelOption,
  type ConversationSubagent,
  clampConversationSubagents,
  isConversationSubagents,
} from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import type { AgentClient, AgentProvider } from "../agent-client";
import type { ProcessConfinement } from "../process-confinement";
import type { AppServerNotification, RequestId, RpcError } from "../protocol";
import {
  DelegatedSubagentFailed,
  type DelegatedSubagentParent,
  DelegatedSubagentRunner,
  delegatedChildStep,
  resolveDelegatedModel,
} from "./subagent-delegation";

class FakeAgentClient extends EventEmitter implements AgentClient {
  readonly provider: AgentProvider;
  readonly requests: { method: string; params: unknown }[] = [];
  readonly responses: { id: RequestId; result: unknown }[] = [];
  readonly errorResponses: { id: RequestId; error: RpcError }[] = [];
  running = false;
  started = false;
  stopped = false;
  onTurnStart?: (client: FakeAgentClient, params: unknown) => void;
  stopEffect?: () => Effect.Effect<void>;

  constructor(provider: AgentProvider) {
    super();
    this.provider = provider;
  }

  start(): void {
    this.started = true;
    this.running = true;
  }

  stop(): Effect.Effect<void> {
    if (this.stopEffect) return this.stopEffect();
    return Effect.sync(() => {
      this.stopped = true;
      this.running = false;
    });
  }

  notify(_method: string, _params?: unknown): void {}

  respond(id: RequestId, result: unknown): void {
    this.responses.push({ id, result });
  }

  respondError(id: RequestId, error: RpcError): void {
    this.errorResponses.push({ id, error });
  }

  request<T>(method: string, params: unknown, decode: (value: unknown) => T): Effect.Effect<T> {
    return Effect.sync(() => {
      this.requests.push({ method, params });
      if (method === "initialize") return decode({});
      if (method === "config/read") return decode({ config: { mcp_servers: { demo: { command: "demo" } } } });
      if (method === "thread/start") return decode({ thread: { id: "child-thread-1" } });
      if (method === "turn/start") {
        queueMicrotask(() => this.onTurnStart?.(this, params));
        return decode({ turn: { id: "child-turn-1" } });
      }
      return decode({});
    });
  }

  emitNotification(notification: AppServerNotification): void {
    this.emit("notification", notification);
  }
}

const PARENT_AGENT: DelegatedSubagentParent = {
  id: "agent-chief",
  provider: "claude",
  model: "claude-haiku-4-5",
  reasoningEffort: "medium",
  workspacePath: "/tmp/openbot-workspace",
  access: "workspace",
  additionalFolders: [],
  excludedFolders: ["/tmp/openbot-workspace/secrets"],
};

const MODELS: AgentModelOption[] = [
  {
    id: "claude-haiku-4-5",
    name: "Claude Haiku 4.5",
    description: "",
    provider: "claude",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: ["low", "medium", "high"],
  },
  {
    id: "claude-sonnet-4-6",
    name: "Claude Sonnet 4.6",
    description: "",
    provider: "claude",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: ["low", "medium", "high"],
  },
  {
    id: "gpt-5.3-codex",
    name: "GPT 5.3 Codex",
    description: "",
    provider: "codex",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: ["low", "medium", "high"],
  },
  {
    id: "gemini-3-pro",
    name: "Gemini 3 Pro",
    description: "",
    provider: "antigravity",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: ["low", "medium", "high"],
  },
  {
    id: "muse-1",
    name: "Muse 1",
    description: "",
    provider: "muse",
    defaultReasoningEffort: "medium",
    supportedReasoningEfforts: ["medium"],
  },
];

const STATUSES = [
  { id: "claude" as const, off: false, state: "available" as const, message: null, lastError: null },
  { id: "codex" as const, off: false, state: "available" as const, message: null, lastError: null },
  { id: "antigravity" as const, off: false, state: "available" as const, message: null, lastError: null },
  { id: "muse" as const, off: false, state: "available" as const, message: null, lastError: null },
  { id: "grok" as const, off: true, state: "sign-in-required" as const, message: null, lastError: null },
];

function makeRunner(
  clientFactory: (provider: AgentProvider, confinement?: ProcessConfinement) => FakeAgentClient,
  updates: ConversationSubagent[],
  redact = (text: string) => text,
  autoApproves: (agentId: string) => boolean = () => true,
) {
  return new DelegatedSubagentRunner({
    listModels: () => MODELS,
    agentModels: () => MODELS,
    hiddenModels: () => undefined,
    providerStatuses: () => STATUSES,
    customEndpoints: () => [],
    recheckMissingProviders: () => Effect.void,
    ensureProvider: () => Effect.void,
    createSubagentClient: (provider, _accountId, _tools, confinement) => clientFactory(provider, confinement),
    sharedRoot: () => "/tmp/openbot-shared",
    writeAreas: () => ["/tmp/openbot-workspace", "/tmp/openbot-shared"],
    autoApproves,
    upsertSubagent: (_agentId, _threadId, _turnId, row) => {
      updates.push(row);
    },
    redact,
  });
}

describe("subagent-delegation", () => {
  it("resolves another connected provider and inherits parent account on same-provider model-only calls", () => {
    const deps = {
      listModels: () => MODELS,
      agentModels: () => MODELS.filter((model) => model.provider === "claude"),
      hiddenModels: () => undefined,
      providerStatuses: () => STATUSES,
      customEndpoints: () => [],
    };
    const cross = resolveDelegatedModel(
      PARENT_AGENT,
      { provider: "codex", model: "gpt-5.3-codex", reasoningEffort: "high" },
      deps,
    );
    expect(cross.provider).toBe("codex");
    expect(cross.model.id).toBe("gpt-5.3-codex");
    expect(cross.model.defaultReasoningEffort).toBe("high");
    expect(cross.accountId).toBeUndefined();

    const sameAccount = resolveDelegatedModel(
      { ...PARENT_AGENT, providerAccountId: "acct-work" },
      { model: "claude-sonnet-4-6" },
      deps,
    );
    expect(sameAccount.provider).toBe("claude");
    expect(sameAccount.model.id).toBe("claude-sonnet-4-6");
    expect(sameAccount.accountId).toBe("acct-work");
  });

  it("streams live steps, redacts secrets, enforces read-only sandbox, and declines write approvals cleanly", async () => {
    const updates: ConversationSubagent[] = [];
    const client = new FakeAgentClient("codex");
    client.onTurnStart = (fake) => {
      fake.emit("request", {
        id: "approval-1",
        method: "item/fileChange/requestApproval",
        params: { filePaths: ["/tmp/openbot-workspace/a.ts"] },
      });
      fake.emitNotification({
        method: "item/started",
        params: {
          item: { id: "step-1", type: "commandExecution", command: "git status --token my-vault-secret" },
        },
      });
      fake.emitNotification({
        method: "item/agentMessage/delta",
        params: { itemId: "msg-0", delta: "Earlier preamble text. " },
      });
      fake.emitNotification({
        method: "item/agentMessage/delta",
        params: { itemId: "msg-1", delta: "Found 2 risks using my-vault-secret." },
      });
      fake.emitNotification({
        method: "item/completed",
        params: { item: { id: "msg-1", type: "agentMessage", text: "" } },
      });
      fake.emitNotification({
        method: "turn/completed",
        params: { turn: { status: "completed" } },
      });
    };

    const runner = makeRunner(
      () => client,
      updates,
      (text) => text.replaceAll("my-vault-secret", "[REDACTED]"),
    );

    const result = await Effect.runPromise(
      runner.run(
        { agent: PARENT_AGENT, threadId: "thread-1", turnId: "turn-1" },
        {
          title: "Codex code review",
          role: "research",
          provider: "codex",
          model: "gpt-5.3-codex",
          task: "Inspect git status and summarize launch risks.",
        },
      ),
    );

    expect(result.provider).toBe("codex");
    expect(result.model).toBe("gpt-5.3-codex");
    expect(result.summary).toBe("Found 2 risks using [REDACTED].");
    expect(client.stopped).toBe(true);
    expect(client.responses).toEqual([{ id: "approval-1", result: { decision: "decline" } }]);
    expect(client.errorResponses).toEqual([]);

    const threadStart = client.requests.find((entry) => entry.method === "thread/start");
    expect(threadStart?.params).toMatchObject({
      sandbox: "read-only",
      workspaceOnly: true,
      delegatedSubagent: true,
      excludedFolders: ["/tmp/openbot-workspace/secrets"],
      approvalPolicy: "never",
      dynamicTools: [],
      config: {
        agents: { enabled: false },
        features: { multi_agent: false, multi_agent_v2: false, collab: false },
      },
    });

    const first = updates[0];
    const last = updates.at(-1);
    expect(first?.status).toBe("running");
    expect(first?.provider).toBe("codex");
    expect(last?.status).toBe("completed");
    expect(last?.steps.map((step) => [step.kind, step.text])).toEqual([
      ["command", "git status --token [REDACTED]"],
      ["text", "Found 2 risks using [REDACTED]."],
    ]);
  });

  it("stops in-flight child subagents immediately even when client.stop() does not emit exit", async () => {
    const updates: ConversationSubagent[] = [];
    const client = new FakeAgentClient("antigravity");
    const runner = makeRunner(() => client, updates);

    client.onTurnStart = () => {
      runner.stopTurn("turn-cancel");
    };

    const outcome = await Effect.runPromise(
      runner
        .run(
          { agent: PARENT_AGENT, threadId: "thread-1", turnId: "turn-cancel" },
          {
            provider: "antigravity",
            task: "Long research job",
            tools: false,
          },
        )
        .pipe(Effect.result),
    );

    expect(outcome._tag).toBe("Failure");
    if (outcome._tag === "Failure") {
      expect(outcome.failure).toBeInstanceOf(DelegatedSubagentFailed);
      expect(outcome.failure.stopped).toBe(true);
    }
    expect(client.stopped).toBe(true);
    expect(updates.at(-1)?.status).toBe("stopped");
    expect(runner.activeCount()).toBe(0);
  });

  it("refuses non-read-only write tools for ask-mode parents and awaits in-flight stop during dispose", async () => {
    const updates: ConversationSubagent[] = [];
    const askParent: DelegatedSubagentParent = { ...PARENT_AGENT, access: "full" };
    const stopGate = { resolve: () => {} };
    const client = new FakeAgentClient("antigravity");
    client.stopEffect = () =>
      Effect.promise(
        () =>
          new Promise<void>((resolve) => {
            stopGate.resolve = () => {
              client.stopped = true;
              client.running = false;
              resolve();
            };
          }),
      );
    const runner = makeRunner(
      () => client,
      updates,
      (text) => text,
      () => false,
    );

    const refused = await Effect.runPromise(
      runner
        .run(
          { agent: askParent, threadId: "thread-ask", turnId: "turn-ask-write" },
          { provider: "codex", role: "implementation", tools: true, task: "Edit files" },
        )
        .pipe(Effect.result),
    );
    expect(refused._tag).toBe("Failure");
    if (refused._tag === "Failure") {
      expect(refused.failure.reason).toContain("user approval");
    }

    let notifyStopStarted: (() => void) | null = null;
    const stopStarted = new Promise<void>((resolve) => {
      notifyStopStarted = resolve;
    });
    client.onTurnStart = () => {
      runner.stopTurn("turn-dispose");
      notifyStopStarted?.();
    };
    const runPromise = Effect.runPromise(
      runner
        .run(
          { agent: askParent, threadId: "thread-ask", turnId: "turn-dispose" },
          { provider: "antigravity", role: "research", tools: false, task: "Read-only check" },
        )
        .pipe(Effect.result),
    );
    await stopStarted;

    let disposeDone = false;
    const disposePromise = Effect.runPromise(runner.dispose()).then(() => {
      disposeDone = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(disposeDone).toBe(false);
    stopGate.resolve();
    await disposePromise;
    await runPromise;
    expect(disposeDone).toBe(true);
    expect(client.stopped).toBe(true);
  });

  it("rejects muse with tools: false and enforces synchronous concurrency limit", async () => {
    const updates: ConversationSubagent[] = [];
    const clients: FakeAgentClient[] = [];
    const runner = makeRunner((provider) => {
      const client = new FakeAgentClient(provider);
      clients.push(client);
      return client;
    }, updates);

    const museOutcome = await Effect.runPromise(
      runner
        .run(
          { agent: PARENT_AGENT, threadId: "thread-1", turnId: "turn-muse" },
          { provider: "muse", tools: false, task: "Say hello" },
        )
        .pipe(Effect.result),
    );
    expect(museOutcome._tag).toBe("Failure");

    const runs = Array.from({ length: 7 }, (_, index) =>
      Effect.runPromise(
        runner
          .run(
            { agent: PARENT_AGENT, threadId: "thread-1", turnId: `turn-cap-${index}` },
            { provider: "claude", tools: false, task: `Task ${index}` },
          )
          .pipe(Effect.result),
      ),
    );
    const seventh = await runs[6];
    expect(seventh?._tag).toBe("Failure");
    if (seventh?._tag === "Failure") {
      expect(seventh.failure.reason).toContain("limit 6");
    }
    await Effect.runPromise(runner.dispose());
    await Promise.all(runs);
    expect(runner.activeCount()).toBe(0);
  });

  it("maps provider child items including Claude/ACP toolCall and Pi reasoning", () => {
    expect(
      delegatedChildStep({ id: "a", type: "fileChange", changes: [{ path: "a.ts" }, { path: "b.ts" }] }, (s) => s),
    ).toEqual({ id: "a", kind: "edit", text: "a.ts, b.ts" });
    expect(delegatedChildStep({ id: "b", type: "webSearch", query: "openbot" }, (s) => s)).toEqual({
      id: "b",
      kind: "web",
      text: "openbot",
    });
    expect(
      delegatedChildStep({ id: "c", type: "toolCall", name: "Read", arguments: { file_path: "src/app.ts" } }, (s) => s),
    ).toEqual({ id: "c", kind: "read", text: "src/app.ts" });
    expect(delegatedChildStep({ id: "d", type: "reasoning", text: "Checking routes" }, (s) => s)).toEqual({
      id: "d",
      kind: "thinking",
      text: "Checking routes",
    });
  });

  it("validates and preserves ConversationSubagent provider across known, foreign, and omitted values", () => {
    const sample = [
      {
        id: "s1",
        title: "Claude check",
        provider: "claude",
        agentType: null,
        prompt: null,
        status: "completed",
        startedAt: "2026-12-28T10:00:00.000Z",
        endedAt: "2026-12-28T10:00:05.000Z",
        steps: [],
        error: null,
      },
      {
        id: "s2",
        title: "Future provider",
        provider: "future-ai",
        agentType: null,
        prompt: null,
        status: "completed",
        startedAt: "2026-12-28T10:00:00.000Z",
        endedAt: "2026-12-28T10:00:05.000Z",
        steps: [],
        error: null,
      },
      {
        id: "s3",
        title: "Legacy row",
        agentType: null,
        prompt: null,
        status: "completed",
        startedAt: "2026-12-28T10:00:00.000Z",
        endedAt: "2026-12-28T10:00:05.000Z",
        steps: [],
        error: null,
      },
    ];
    expect(isConversationSubagents(sample)).toBe(true);
    if (!isConversationSubagents(sample)) return;
    const clamped = clampConversationSubagents(sample);
    expect(clamped?.map((row) => row.provider)).toEqual(["claude", "future-ai", undefined]);
  });
});
