import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import {
  type AgentSummary,
  type AgentTask,
  COMPUTER_USE_MCP_SERVER_ID,
  COMPUTER_USE_MCP_SERVER_NAME,
  type McpServerConfig,
  type QueueDelivery,
  type QueuedMessageReceipt,
} from "@openbot/contracts/ipc";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { z } from "zod";
import { isPeerMcpServer, type McpTaskGrant, mcpActions } from "../backend/agent/mcp-task-access";
import { userSendKey } from "../backend/agent-service";
import { sessionMcpServers } from "../backend/mcp-provider-shapes";
import { digest, McpAccess } from "./openbot-mcp-access";
import { type OpenBotMcpOptions, openBotMcpToolServer } from "./openbot-mcp-tools";

const toolResponseSchema = z.object({
  result: z.object({
    isError: z.boolean().optional(),
    structuredContent: z
      .object({
        state: z.string().optional(),
        answer: z.string().nullable().optional(),
        taskRef: z.string().optional(),
        receipt: z.string().optional(),
      })
      .optional(),
  }),
});

function mcpConfig(overrides: Partial<McpServerConfig> & Pick<McpServerConfig, "id" | "name">): McpServerConfig {
  return {
    transport: "http",
    enabled: true,
    command: "",
    args: [],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    url: "https://mcp.notion.com/mcp",
    headers: [],
    ...overrides,
  };
}

async function callMcpTool(server: ReturnType<typeof openBotMcpToolServer>, name: string, args: DynamicRecord) {
  const transport = new WebStandardStreamableHTTPServerTransport({ enableJsonResponse: true });
  await server.connect(transport);
  try {
    const request = new Request("http://openbot-test/mcp", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name, arguments: args } }),
    });
    const response = await transport.handleRequest(request);
    return toolResponseSchema.parse(JSON.parse(await response.text()));
  } finally {
    await server.close();
  }
}

describe("OpenBot MCP for Notion Custom Agents", () => {
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir) await rm(dir, { recursive: true, force: true });
    }
  });

  it("includes opt-in apps action and excludes Computer Use and peer links when apps are allowed", () => {
    expect(mcpActions).toContain("apps");
    const notion = mcpConfig({ id: "mcp-notion", name: "notion", url: "https://mcp.notion.com/mcp" });
    const computerUse = mcpConfig({
      id: COMPUTER_USE_MCP_SERVER_ID,
      name: COMPUTER_USE_MCP_SERVER_NAME,
      transport: "stdio",
      url: "",
    });
    const peerByName = mcpConfig({ id: "mcp-peer-1", name: "peer-abc", url: "https://other.example/mcp" });
    const peerByLink = mcpConfig({
      id: "mcp-peer-2",
      name: "Second server",
      url: "http://127.0.0.1:28418/link/host-2/mcp",
    });

    expect(isPeerMcpServer(notion)).toBe(false);
    expect(isPeerMcpServer(peerByName)).toBe(true);
    expect(isPeerMcpServer(peerByLink)).toBe(true);

    const all = [notion, computerUse, peerByName, peerByLink];
    expect(sessionMcpServers(() => all, { agentId: "agent-1", computerUse: false, withoutMcpServers: true })).toEqual(
      [],
    );
    expect(
      sessionMcpServers(() => all, {
        agentId: "agent-1",
        computerUse: false,
        withoutMcpServers: false,
        withoutPeerMcpServers: true,
      }).map((item) => item.id),
    ).toEqual(["mcp-notion"]);
  });

  it("supports single-turn waitSeconds on start_task and published ask_<agent> tools without breaking immediate mode", async () => {
    const root = await mkdtemp(join(tmpdir(), "openbot-mcp-notion-"));
    tempDirs.push(root);
    const listeners = new Set<() => void>();
    const deliveries = new Map<string, { delivery: QueueDelivery; taskId: string; senderId: string; key: string }>();
    const answers = new Map<string, string>();
    let seq = 0;

    const now = new Date().toISOString();
    const agent: AgentSummary = {
      id: "agent-1",
      name: "Notion Helper",
      title: "Helper",
      description: "Reads and updates Notion pages",
      notifications: false,
      provider: "codex",
      model: "gpt-5",
      reasoningEffort: "medium",
      access: "workspace",
      threadId: null,
      workspacePath: root,
      preview: "",
      updatedAt: now,
      avatarSeed: "seed",
      avatarHue: null,
      avatarUrl: null,
    };

    const dummyTask = (id: string, taskId: string): AgentTask => ({
      id: taskId,
      agentId: agent.id,
      threadId: `thread-${id}`,
      origin: "user",
      title: "Task",
      state: "running",
      outcome: null,
      hold: null,
      activeTurnId: null,
      progress: null,
      error: null,
      queuedMessages: [],
      createdAt: now,
      updatedAt: now,
      closedAt: null,
    });

    const dummyReceipt = (id: string): QueuedMessageReceipt => ({
      messageId: `msg-${id}`,
      deliveries: [],
    });

    const agentsMock: OpenBotMcpOptions["agents"] = {
      listAgents: () => [agent],
      listQueue: () => ({ agentId: agent.id, deliveries: [], held: false }),
      isDeletingAgent: () => false,
      startTask: (input, requester) =>
        Effect.sync(() => {
          seq += 1;
          const id = `del-${seq}`;
          const taskId = `task-${seq}`;
          const turnId = `turn-${seq}`;
          const delivery: QueueDelivery = {
            id,
            messageId: `msg-${seq}`,
            recipientAgentId: input.agentId,
            sender: { kind: "user" },
            text: input.text,
            attachments: [],
            replyToMessageId: null,
            status: "queued",
            position: 0,
            turnId: null,
            error: null,
            createdAt: now,
            expectsReply: true,
          };
          const sender = requester ?? { id: "unknown", name: "unknown" };
          const key = userSendKey(sender, input.agentId, input.clientMessageId ?? "");
          deliveries.set(id, { delivery, taskId, senderId: sender.id, key });
          setTimeout(() => {
            const entry = deliveries.get(id);
            if (!entry) return;
            entry.delivery = { ...entry.delivery, status: "completed", turnId };
            answers.set(turnId, `Done: ${input.text}`);
            for (const listener of listeners) listener();
          }, 30);
          return dummyTask(id, taskId);
        }),
      sendMessage: () => Effect.succeed(dummyReceipt("send")),
      providerUnavailable: () => null,
      failureReasons: () => [],
      stopTask: () => Effect.void,
      closeTask: () => Effect.succeed(dummyTask("close", "task-close")),
      reopenTask: () => undefined,
      taskWaitsForPerson: () => false,
      on: (_name, listener) => {
        listeners.add(listener);
      },
      off: (_name, listener) => {
        listeners.delete(listener);
      },
    };

    const mailboxMock: OpenBotMcpOptions["mailbox"] = {
      getDelivery: (id) => {
        const entry = deliveries.get(id);
        return entry ? { delivery: entry.delivery, managedAttachments: [] } : null;
      },
      deliveryForKey: (key) => {
        for (const entry of deliveries.values()) {
          if (entry.key === key) return { delivery: entry.delivery, managedAttachments: [] };
        }
        return null;
      },
      taskIdForDelivery: (id) => deliveries.get(id)?.taskId ?? null,
      senderMember: (messageId) => {
        for (const entry of deliveries.values()) {
          if (entry.delivery.messageId === messageId) return { id: entry.senderId, name: "MCP · notion" };
        }
        return undefined;
      },
      deliveriesForMember: () => [],
      prepareImportedAttachments: () => Effect.succeed([]),
      discardDraft: () => Effect.void,
      resolveAttachment: () => Effect.succeed(null),
    };

    const options: OpenBotMcpOptions = {
      agents: agentsMock,
      mailbox: mailboxMock,
      turnAnswer: (_agentId, turnId) => answers.get(turnId) ?? null,
    };

    const access = new McpAccess(root, options);
    const grant: McpTaskGrant = {
      name: "notion",
      agentIds: [agent.id],
      resourceIds: [],
      actions: ["tasks", "control", "apps", "publish"],
      expiresAt: null,
      runsPerHour: 30,
    };
    const senderId = `mcp:${"a".repeat(64)}`;
    const server = openBotMcpToolServer(access, grant, senderId, () => Effect.succeed(true));

    const immediate = await callMcpTool(server, "start_task", {
      agentId: agent.id,
      text: "Check page",
      requestId: "req-immediate",
    });
    expect(immediate.result.isError).not.toBe(true);
    expect(immediate.result.structuredContent?.state).toBe("queued");
    expect(immediate.result.structuredContent?.answer).toBeUndefined();

    const waited = await callMcpTool(server, "start_task", {
      agentId: agent.id,
      text: "Summarize spec",
      requestId: "req-waited",
      waitSeconds: 5,
    });
    expect(waited.result.isError).not.toBe(true);
    expect(waited.result.structuredContent?.state).toBe("completed");
    expect(waited.result.structuredContent?.answer).toBe("Done: Summarize spec");
    expect(waited.result.structuredContent?.taskRef).toBe(waited.result.structuredContent?.receipt);

    const askName = `ask_notion_helper_${digest(agent.id).slice(0, 10)}`;
    const asked = await callMcpTool(server, askName, {
      text: "Check tasks",
      requestId: "req-ask",
      waitSeconds: 5,
    });
    expect(asked.result.isError).not.toBe(true);
    expect(asked.result.structuredContent?.state).toBe("completed");
    expect(asked.result.structuredContent?.answer).toBe("Done: Check tasks");
  });
});
