import { AGENT_RUNTIME_SNAPSHOT_BYTES_LIMIT, type AgentSummary } from "@openbot/contracts/ipc";
import { appendCleanAgentMessageDelta, cleanAgentMessageText } from "@openbot/team-client/agent-message-text";
import { describe, expect, it, vi } from "vitest";
import { buildRuntimeSnapshot, type RuntimeSnapshotSources } from "./runtime-snapshot";

function summary(index: number): AgentSummary {
  return {
    id: `agent-${index}`,
    name: `Agent ${index}`,
    title: "",
    description: "",
    notifications: true,
    provider: "codex",
    model: "gpt-5",
    reasoningEffort: "medium",
    access: "workspace",
    computerUse: false,
    allowAutomation: true,
    allowNewChat: true,
    quickAcknowledgement: false,
    autoContinue: true,
    memory: true,
    ownBrowserSession: false,
    busyMessageMode: "queue",
    threadId: `thread-${index}`,
    avatarSeed: `seed-${index}`,
    avatarHue: 215,
    avatarUrl: null,
    preview: `Preview ${index}`,
    updatedAt: "2026-12-28T00:00:00.000Z",
    workspacePath: "/tmp/agent",
  };
}

function emptySources(agents: AgentSummary[], database: RuntimeSnapshotSources["database"]): RuntimeSnapshotSources {
  return {
    agents,
    conversation: { loadedSnapshot: () => undefined },
    database,
    mailbox: { listRuntimeWork: () => [] },
    turn: {
      failedTurns: () => new Map(),
      subagentTurns: () => [],
      backgroundWork: () => [],
    },
    attention: {
      runtimeAttention: () => ({
        pendingPrompts: [],
        pendingApprovals: [],
        pendingBrowserTakeovers: [],
        attentionComplete: true,
      }),
    },
    usageLimits: {
      limitedAgents: () => [],
      limitedModels: () => [],
      failedModels: () => [],
      agentFailedModels: () => [],
    },
    waitsForLimit: () => false,
    waitsForHeldBackup: () => false,
    agentsWithPoolRoom: [],
    workingAgentIds: new Set(),
    silentTurns: undefined,
  };
}

describe("buildRuntimeSnapshot", () => {
  it("batches persisted conversation runtime reads into one call", () => {
    const agents = [summary(1), summary(2), summary(3)];
    const readSingle = vi.fn(() => ({ activeTurnId: null, latestMessage: null }));
    const readBatch = vi.fn(() => {
      return new Map([
        [
          "thread-1",
          {
            activeTurnId: "turn-1",
            latestMessage: {
              id: "msg-1",
              author: "assistant" as const,
              text: "Hello from 1",
              createdAt: "2026-12-28T00:00:01.000Z",
              status: "completed" as const,
            },
          },
        ],
        ["thread-2", { activeTurnId: null, latestMessage: null }],
        ["thread-3", { activeTurnId: null, latestMessage: null }],
      ]);
    });

    const snapshot = buildRuntimeSnapshot(
      emptySources(agents, {
        readConversationRuntime: readSingle,
        readConversationRuntimes: readBatch,
      }),
    );

    expect(readBatch).toHaveBeenCalledTimes(1);
    expect(readSingle).not.toHaveBeenCalled();
    expect(snapshot.activeTurns).toEqual([{ agentId: "agent-1", threadId: "thread-1", turnId: "turn-1" }]);
    expect(snapshot.latestMessages).toEqual([
      { agentId: "agent-1", id: "msg-1", text: "Hello from 1", createdAt: "2026-12-28T00:00:01.000Z" },
    ]);
  });

  it("still trims oversized snapshots within AGENT_RUNTIME_SNAPSHOT_BYTES_LIMIT", () => {
    const agents = Array.from({ length: 400 }, (_, index) => ({
      ...summary(index),
      preview: "x".repeat(400),
      avatarUrl: `https://example.invalid/avatar-${index}.png`,
    }));
    const snapshot = buildRuntimeSnapshot(
      emptySources(agents, {
        readConversationRuntime: () => ({ activeTurnId: null, latestMessage: null }),
        readConversationRuntimes: (pairs) =>
          new Map(
            pairs.map((pair) => [
              pair.threadId,
              {
                activeTurnId: null,
                latestMessage: {
                  id: `msg-${pair.agentId}`,
                  author: "assistant" as const,
                  text: "y".repeat(400),
                  createdAt: "2026-12-28T00:00:01.000Z",
                  status: "completed" as const,
                },
              },
            ]),
          ),
      }),
    );
    const bytes = Buffer.byteLength(JSON.stringify({ type: "runtime-snapshot", snapshot }));
    expect(bytes).toBeLessThanOrEqual(AGENT_RUNTIME_SNAPSHOT_BYTES_LIMIT);
  });
});

describe("appendCleanAgentMessageDelta", () => {
  it("matches cleanAgentMessageText across plain text and split citation markers", () => {
    const chunks = [
      "Hello world! ",
      "Here is a normal paragraph without citations. ",
      "Now a split file citation :codex-file-ci",
      'tation{path="/tmp/demo.txt" label="Demo"} end. ',
      "And a memory note <oai-mem",
      "-citation><citation_entries>secret</citation_entries></oai-mem-citation> done. ",
      "And internal \u{e200}ci",
      "te\u{e202}ref\u{e201} tail.",
    ];
    let raw = "";
    let cleaned = "";
    let hasMarker = false;
    for (const chunk of chunks) {
      const next = appendCleanAgentMessageDelta(raw, cleaned, chunk, hasMarker);
      raw = next.raw;
      cleaned = next.cleaned;
      hasMarker = next.hasMarker;
      expect(cleaned).toBe(cleanAgentMessageText(raw));
    }
    expect(hasMarker).toBe(true);
    expect(cleaned).toContain("[Demo](</tmp/demo.txt>)");
    expect(cleaned).not.toContain("<oai-mem-citation>");
    expect(cleaned).not.toContain("\u{e200}");
  });
});
