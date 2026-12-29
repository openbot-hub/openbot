import { EventEmitter } from "node:events";
import {
  type AgentModelOption,
  type ConversationSubagent,
  clampConversationSubagents,
  isConversationSubagents,
} from "@openbot/contracts/ipc";
import { redactSecrets } from "@openbot/logging";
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
  readonly releasedThreads: string[] = [];
  running = false;
  started = false;
  startCount = 0;
  stopped = false;
  onTurnStart?: (client: FakeAgentClient, params: unknown) => void;
  stopEffect?: () => Effect.Effect<void>;

  constructor(provider: AgentProvider) {
    super();
    this.provider = provider;
  }

  start(): void {
    this.started = true;
    this.startCount += 1;
    this.running = true;
  }

  releaseThread(externalThreadId: string): Effect.Effect<void> {
    return Effect.sync(() => {
      this.releasedThreads.push(externalThreadId);
    });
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
  clientFactory: (
    provider: AgentProvider,
    confinement?: ProcessConfinement,
    accountId?: string,
    tools?: boolean,
  ) => FakeAgentClient,
  updates: ConversationSubagent[],
  redact = (text: string) => redactSecrets(text),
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
    createSubagentClient: (provider, accountId, tools, confinement) =>
      clientFactory(provider, confinement, accountId, tools),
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
    expect(client.releasedThreads).toEqual(["child-thread-1"]);
    expect(runner.warmCount()).toBe(1);
    expect(client.responses).toEqual([{ id: "approval-1", result: { decision: "decline" } }]);
    expect(client.errorResponses).toEqual([]);
    await Effect.runPromise(runner.dispose());
    expect(client.stopped).toBe(true);
    expect(runner.warmCount()).toBe(0);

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

  it("reuses warm clients for matching keys, isolates confinements and accounts, and evicts on disconnect or stopAgent", async () => {
    const updates: ConversationSubagent[] = [];
    const created: FakeAgentClient[] = [];
    const completeWithSteps = (stepCount: number) => (fake: FakeAgentClient) => {
      for (let i = 0; i < stepCount; i += 1) {
        fake.emitNotification({
          method: "item/started",
          params: { item: { id: `step-${i}`, type: "commandExecution", command: `check ${i}` } },
        });
      }
      fake.emitNotification({
        method: "item/completed",
        params: { item: { id: "msg-final", type: "agentMessage", text: "ok" } },
      });
      fake.emitNotification({
        method: "turn/completed",
        params: { turn: { status: "completed" } },
      });
    };

    const runner = makeRunner((provider) => {
      const client = new FakeAgentClient(provider);
      client.onTurnStart = completeWithSteps(10);
      created.push(client);
      return client;
    }, updates);

    await Effect.runPromise(
      runner.run(
        { agent: PARENT_AGENT, threadId: "t1", turnId: "turn-warm-1" },
        { provider: "codex", role: "research", task: "First check" },
      ),
    );
    const updatesAfterFirst = updates.length;
    expect(updatesAfterFirst).toBeLessThan(6);
    expect(updates.at(-1)?.steps.length).toBe(11);

    await Effect.runPromise(
      runner.run(
        { agent: PARENT_AGENT, threadId: "t1", turnId: "turn-warm-2" },
        { provider: "codex", role: "research", task: "Second check" },
      ),
    );
    expect(created.length).toBe(1);
    expect(created[0]?.startCount).toBe(1);
    expect(created[0]?.requests.filter((r) => r.method === "initialize").length).toBe(1);
    expect(created[0]?.requests.filter((r) => r.method === "config/read").length).toBe(1);
    expect(created[0]?.releasedThreads.length).toBe(2);

    const otherWorkspaceAgent: DelegatedSubagentParent = {
      ...PARENT_AGENT,
      id: "agent-other",
      workspacePath: "/tmp/openbot-other-workspace",
    };
    await Effect.runPromise(
      runner.run(
        { agent: PARENT_AGENT, threadId: "t1", turnId: "turn-ws-1" },
        { provider: "antigravity", role: "implementation", task: "Workspace 1 write" },
      ),
    );
    await Effect.runPromise(
      runner.run(
        { agent: otherWorkspaceAgent, threadId: "t2", turnId: "turn-ws-2" },
        { provider: "antigravity", role: "implementation", task: "Workspace 2 write" },
      ),
    );
    expect(created.length).toBe(3);
    expect(runner.warmCount()).toBe(3);

    runner.stopAgent(PARENT_AGENT.id);
    expect(created[0]?.stopped).toBe(true);
    expect(created[1]?.stopped).toBe(true);
    expect(created[2]?.stopped).toBe(false);
    expect(runner.warmCount()).toBe(1);

    created[2]?.emit("exit", new Error("gone"));
    expect(runner.warmCount()).toBe(0);

    await Effect.runPromise(runner.dispose());
    expect(runner.warmCount()).toBe(0);
  });

  it("isolates unconfined full-write clients from empty-root read-only clients and blocks stale-epoch pooling", async () => {
    const updates: ConversationSubagent[] = [];
    const created: FakeAgentClient[] = [];
    const fullParent: DelegatedSubagentParent = {
      ...PARENT_AGENT,
      access: "full",
      excludedFolders: [],
    };
    const runner = makeRunner((provider) => {
      const client = new FakeAgentClient(provider);
      client.onTurnStart = (fake) => {
        fake.emitNotification({
          method: "item/completed",
          params: { item: { id: "m1", type: "agentMessage", text: "done" } },
        });
        fake.emitNotification({
          method: "turn/completed",
          params: { turn: { status: "completed" } },
        });
      };
      created.push(client);
      return client;
    }, updates);

    await Effect.runPromise(
      runner.run(
        { agent: fullParent, threadId: "t-iso", turnId: "turn-full-write" },
        { provider: "antigravity", role: "implementation", task: "Full write run" },
      ),
    );
    await Effect.runPromise(
      runner.run(
        { agent: fullParent, threadId: "t-iso", turnId: "turn-readonly" },
        { provider: "antigravity", role: "research", task: "Read-only confined run" },
      ),
    );
    expect(created.length).toBe(2);
    expect(runner.warmCount()).toBe(2);

    const inFlightClient = new FakeAgentClient("codex");
    const runner2 = makeRunner(() => inFlightClient, updates);
    inFlightClient.onTurnStart = (fake) => {
      runner2.evictProvider("codex");
      fake.emitNotification({
        method: "item/completed",
        params: { item: { id: "m2", type: "agentMessage", text: "stale-epoch" } },
      });
      fake.emitNotification({
        method: "turn/completed",
        params: { turn: { status: "completed" } },
      });
    };
    await Effect.runPromise(
      runner2.run(
        { agent: fullParent, threadId: "t-epoch", turnId: "turn-epoch" },
        { provider: "codex", role: "research", task: "In-flight during eviction" },
      ),
    );
    expect(runner2.warmCount()).toBe(0);
    await Effect.runPromise(runner2.dispose());
    expect(inFlightClient.stopped).toBe(true);
    await Effect.runPromise(runner.dispose());
  });

  it("ignores stray notifications from prior threads on warm clients and awaits background eviction stops in dispose", async () => {
    const updates: ConversationSubagent[] = [];
    let threadSeq = 0;
    const stopGate = { resolve: () => {} };
    const client = new FakeAgentClient("codex");
    const origRequest = client.request.bind(client);
    client.request = <T>(method: string, params: unknown, decode: (value: unknown) => T): Effect.Effect<T> => {
      if (method === "thread/start") {
        threadSeq += 1;
        return Effect.sync(() => decode({ thread: { id: `child-thread-${threadSeq}` } }));
      }
      return origRequest(method, params, decode);
    };
    client.onTurnStart = (fake) => {
      if (threadSeq === 1) {
        fake.emitNotification({
          method: "item/completed",
          params: { threadId: "child-thread-1", item: { id: "m1", type: "agentMessage", text: "first" } },
        });
        fake.emitNotification({
          method: "turn/completed",
          params: { threadId: "child-thread-1", turn: { id: "child-turn-1", status: "completed" } },
        });
        return;
      }
      fake.emitNotification({
        method: "item/agentMessage/delta",
        params: { threadId: "child-thread-1", itemId: "stale", delta: "STALE_BLEED " },
      });
      fake.emitNotification({
        method: "turn/completed",
        params: { threadId: "child-thread-1", turn: { id: "child-turn-1", status: "failed" } },
      });
      fake.emitNotification({
        method: "item/completed",
        params: { threadId: "child-thread-2", item: { id: "m2", type: "agentMessage", text: "second" } },
      });
      fake.emitNotification({
        method: "turn/completed",
        params: { threadId: "child-thread-2", turn: { id: "child-turn-1", status: "completed" } },
      });
    };

    const runner = makeRunner(() => client, updates);
    const first = await Effect.runPromise(
      runner.run(
        { agent: PARENT_AGENT, threadId: "t1", turnId: "turn-bleed-1" },
        { provider: "codex", role: "research", task: "Run 1" },
      ),
    );
    expect(first.summary).toBe("first");

    const second = await Effect.runPromise(
      runner.run(
        { agent: PARENT_AGENT, threadId: "t1", turnId: "turn-bleed-2" },
        { provider: "codex", role: "research", task: "Run 2" },
      ),
    );
    expect(second.summary).toBe("second");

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
    runner.evictProvider("codex");
    expect(runner.warmCount()).toBe(0);

    let disposed = false;
    const disposePromise = Effect.runPromise(runner.dispose()).then(() => {
      disposed = true;
    });
    await Promise.resolve();
    await Promise.resolve();
    expect(disposed).toBe(false);
    stopGate.resolve();
    await disposePromise;
    expect(disposed).toBe(true);
    expect(client.stopped).toBe(true);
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
