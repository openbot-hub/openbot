import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import {
  type AgentSummary,
  isWorkflowBuilderAgentId,
  type McpServerConfig,
  type QueueDelivery,
} from "@openbot/contracts/ipc";
import { isMcpServerLinkUrl, MCP_GRANT_AGENT_LIMIT } from "@openbot/contracts/openbot-mcp";
import { Effect } from "effect";
import { z } from "zod";
import type { MailboxStore } from "../mailbox-store";
import { mcpCall, mcpSync } from "../mcp-effects";

const PREFIX = "mcp:";

export function mcpTaskSenderId(grantId: string): string {
  return `${PREFIX}${grantId}`;
}

export function isMcpTaskSender(id: string): boolean {
  return id.startsWith(PREFIX);
}

export function personWritesInMcpTask(
  mailbox: Pick<MailboxStore, "senderMember" | "taskIdForDelivery" | "mcpSendersOfTask">,
  delivery: QueueDelivery,
): boolean {
  if (delivery.sender.kind !== "user") return false;
  const senderId = mailbox.senderMember(delivery.messageId)?.id;
  if (senderId && isMcpTaskSender(senderId)) return false;
  const taskId = mailbox.taskIdForDelivery(delivery.id);
  return taskId !== null && mailbox.mcpSendersOfTask(taskId).length > 0;
}

const LINKED_TASK_PREFIX = "linked-task:";

export function linkedTaskRequesterId(senderId: string): string {
  return `${LINKED_TASK_PREFIX}${senderId.slice(PREFIX.length)}`;
}

export function isLinkedTaskRequester(id: string): boolean {
  return id.startsWith(LINKED_TASK_PREFIX);
}

export function linkedTaskSender(requesterId: string): string | null {
  return isLinkedTaskRequester(requesterId) ? mcpTaskSenderId(requesterId.slice(LINKED_TASK_PREFIX.length)) : null;
}

export const mcpActions = [
  "tasks",
  "control",
  "files",
  "apps",
  "publish",
  "delegate",
  "routines",
  "workflows",
  "chats",
  "memory",
  "channels",
  "agents",
  "library",
  "tables",
  "dashboard",
  "crm",
  "admin",
] as const;

export const grantSchema = z.strictObject({
  name: z.string().regex(/^[A-Za-z0-9-]{1,48}$/),
  agentIds: z.array(z.string().min(1).max(INPUT_LIMITS.identifier)).max(MCP_GRANT_AGENT_LIMIT),
  resourceIds: z.array(z.string().min(1).max(INPUT_LIMITS.identifier)).max(1000).default([]),
  actions: z
    .array(z.enum([...mcpActions, "review"]))
    .min(1)
    .default(["tasks", "control"]),
  maxConcurrent: z.int().positive().max(1000).optional(),
  budgetUsd: z.number().positive().optional(),
  remote: z.boolean().optional(),
  remoteOrigin: z.string().max(INPUT_LIMITS.mcpUrl).optional(),
  relay: z.literal(true).optional(),
  relayOwner: z
    .string()
    .regex(/^[a-f0-9]{32}$/)
    .optional(),
  expiresAt: z.iso.datetime().nullable(),
  oauth: z.literal(true).optional(),
  runsPerHour: z.int().min(1).max(1000).default(30),
  peerHostId: z
    .string()
    .regex(/^[A-Za-z0-9-]{1,64}$/)
    .optional(),
  allAgents: z.literal(true).optional(),
});

export type McpTaskGrant = z.output<typeof grantSchema>;

export function mcpGrantExpired(grant: McpTaskGrant): boolean {
  return grant.expiresAt !== null && Date.parse(grant.expiresAt) <= Date.now();
}

export function permitsMcpTasks(grant: McpTaskGrant, agent: AgentSummary): boolean {
  return (grant.allAgents === true || grant.agentIds.includes(agent.id)) && mcpEligible(agent);
}

export function mcpEligible(agent: AgentSummary): boolean {
  return !agent.hiddenAt && !isWorkflowBuilderAgentId(agent.id);
}

export function isPeerMcpServer(config: Pick<McpServerConfig, "name" | "url">): boolean {
  return config.name.startsWith("peer-") || isMcpServerLinkUrl(config.url);
}

function grantIdOf(senderId: string): string | null {
  const grantId = senderId.slice(PREFIX.length);
  return isMcpTaskSender(senderId) && /^[a-f0-9]{64}$/.test(grantId) ? grantId : null;
}

function usableGrant(raw: string): McpTaskGrant | null {
  const grant = grantSchema.parse(JSON.parse(raw));
  return grant.actions.includes("review") || mcpGrantExpired(grant) ? null : grant;
}

function tokenOpensGrant(token: string, grantId: string): boolean {
  return createHash("sha256").update(token.trim()).digest("hex") === grantId;
}

export function readMcpTaskGrant(root: string, senderId: string) {
  const grantId = grantIdOf(senderId);
  if (!grantId) return Effect.succeed(null);
  return mcpCall(() => readFile(join(root, "grants", `${grantId}.json`), "utf8")).pipe(
    Effect.flatMap((raw) => mcpSync(() => usableGrant(raw))),
    Effect.flatMap((grant) =>
      grant
        ? mcpCall(async () => {
            const token = await readFile(join(root, "clients", grant.name), "utf8");
            return tokenOpensGrant(token, grantId) ? grant : null;
          })
        : Effect.succeed(null),
    ),
    Effect.orElseSucceed(() => null),
  );
}

export function readMcpTaskGrantSync(root: string, senderId: string): McpTaskGrant | null {
  const grantId = grantIdOf(senderId);
  if (!grantId) return null;
  try {
    const grant = usableGrant(readFileSync(join(root, "grants", `${grantId}.json`), "utf8"));
    return grant && tokenOpensGrant(readFileSync(join(root, "clients", grant.name), "utf8"), grantId) ? grant : null;
  } catch {
    return null;
  }
}
