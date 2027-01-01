import { readFileSync } from "node:fs";
import { mkdir, readFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { isMcpLinkTool, isMcpPeerHostId, type McpLinkTool } from "@openbot/contracts/openbot-mcp";
import { sourceText } from "@openbot/i18n/source";
import { redactText } from "@openbot/logging";
import { Effect } from "effect";
import { z } from "zod";
import { writeFileAtomically } from "../atomic-json-file";
import { mcpCall, mcpSync, toMcpOperationError } from "../mcp-effects";
import type { DynamicToolCallParams } from "../protocol";
import { isMcpTaskSender, readMcpTaskGrant, readMcpTaskGrantSync } from "./mcp-task-access";

const savedTools = z.object({
  peerHostId: z.string().refine(isMcpPeerHostId),
  tools: z.array(z.string().max(64)).max(64),
});
const APPS = "apps" satisfies McpLinkTool;
type OpenBotToolPermission = Exclude<McpLinkTool, typeof APPS>;
const savedLink = z.object({ hostId: z.string(), name: z.string().min(1).max(256) });

export type { OpenBotToolPermission };

export interface LinkedTaskAccess {
  server: string;
  tools: ReadonlySet<McpLinkTool>;
}

function linkToolsPath(root: string, senderId: string): string | null {
  const grantId = senderId.slice(senderId.indexOf(":") + 1);
  return isMcpTaskSender(senderId) && /^[a-f0-9]{64}$/.test(grantId)
    ? join(root, "link-tools", `${grantId}.json`)
    : null;
}

export class LinkedWriteRefused extends Error {}

const readSaved = Effect.fn("McpLinkTools.readSaved")(function* (root: string, senderId: string, peerHostId: string) {
  const path = linkToolsPath(root, senderId);
  if (!path) return [];
  return yield* mcpCall(() => readFile(path, "utf8")).pipe(
    Effect.flatMap((raw) => mcpSync(() => savedTools.parse(JSON.parse(raw)))),
    Effect.map((saved) => (saved.peerHostId === peerHostId ? saved.tools : [])),
    Effect.orElseSucceed((): string[] => []),
  );
});

export function readMcpLinkTools(root: string, senderId: string, peerHostId: string): Effect.Effect<McpLinkTool[]> {
  return readSaved(root, senderId, peerHostId).pipe(Effect.map((tools) => tools.filter(isMcpLinkTool)));
}

export const saveMcpLinkTool = Effect.fn("McpLinkTools.save")(function* (
  root: string,
  senderId: string,
  peerHostId: string,
  tool: McpLinkTool,
  on: boolean,
) {
  const path = linkToolsPath(root, senderId);
  if (!path) return;
  const others = (yield* readSaved(root, senderId, peerHostId)).filter((saved) => saved !== tool);
  yield* mcpCall(() => mkdir(join(root, "link-tools"), { recursive: true, mode: 0o700 }));
  yield* writeFileAtomically(path, JSON.stringify({ peerHostId, tools: on ? [...others, tool] : others })).pipe(
    toMcpOperationError,
  );
});

export function removeMcpLinkTools(root: string, senderId: string) {
  const path = linkToolsPath(root, senderId);
  return path ? mcpCall(() => rm(path, { force: true })) : Effect.void;
}

export const readLinkedTaskAccess = Effect.fn("McpLinkTools.readAccess")(function* (
  root: string,
  senderIds: readonly string[],
): Effect.fn.Return<LinkedTaskAccess | null> {
  const [senderId, other] = senderIds;
  if (senderId === undefined || other !== undefined) return null;
  const grant = yield* readMcpTaskGrant(root, senderId);
  const peerHostId = grant?.peerHostId;
  if (!grant?.allAgents || !peerHostId) return null;
  const tools = new Set(yield* readMcpLinkTools(root, senderId, peerHostId));
  const server = yield* mcpCall(() => readFile(join(root, "links", `${peerHostId}.json`), "utf8")).pipe(
    Effect.flatMap((raw) => mcpSync(() => savedLink.parse(JSON.parse(raw)).name)),
    Effect.orElseSucceed(() => peerHostId),
  );
  return { server: redactText(server).replace(/\s+/gu, " ").trim() || peerHostId, tools };
});

export function linkedAppsPermitted(root: string, senderIds: readonly string[]): boolean {
  const [senderId, other] = senderIds;
  if (senderId === undefined || other !== undefined) return false;
  const grant = readMcpTaskGrantSync(root, senderId);
  const path = linkToolsPath(root, senderId);
  if (!grant?.allAgents || !grant.peerHostId || !path) return false;
  try {
    const saved = savedTools.parse(JSON.parse(readFileSync(path, "utf8")));
    return saved.peerHostId === grant.peerHostId && saved.tools.includes(APPS);
  } catch {
    return false;
  }
}

export function linkedChannelOrigin(root: string, senderId: string): Effect.Effect<string> {
  return readLinkedTaskAccess(root, [senderId]).pipe(
    Effect.map((access) =>
      access
        ? sourceText("status.agent.linkedChannelResult", { server: access.server })
        : sourceText("status.agent.unlinkedChannelResult"),
    ),
  );
}

type ToolPlace = "thread" | "channel";

const TOOL_PERMISSIONS: ReadonlyMap<string, { permission: OpenBotToolPermission; places: readonly ToolPlace[] }> =
  new Map([
    ["list_channels", { permission: "channels", places: ["thread", "channel"] }],
    ["create_channel", { permission: "channelEdit", places: ["thread"] }],
    ["update_channel", { permission: "channelEdit", places: ["thread"] }],
    ["send_to_channel", { permission: "channelPost", places: ["thread"] }],
    ["channel_history", { permission: "channelPost", places: ["channel"] }],
    ["channel_assign", { permission: "channelPost", places: ["channel"] }],
    ["channel_transfer", { permission: "channelPost", places: ["channel"] }],
    ["channel_reply", { permission: "channelPost", places: ["channel"] }],
    ["channel_result", { permission: "channelPost", places: ["channel"] }],
    ["list_agents", { permission: "agents", places: ["thread", "channel"] }],
    ["send_message", { permission: "agents", places: ["thread"] }],
  ]);

const PERMISSION_OFF = {
  channels: (server) => sourceText("error.agent.linkedTaskChannelsOff", { server }),
  channelEdit: (server) => sourceText("error.agent.linkedTaskChannelEditOff", { server }),
  channelPost: (server) => sourceText("error.agent.linkedTaskChannelPostOff", { server }),
  agents: (server) => sourceText("error.agent.linkedTaskAgentsOff", { server }),
} satisfies Record<OpenBotToolPermission, (server: string) => string>;

function permitsOpenBotTools(access: LinkedTaskAccess | null): access is LinkedTaskAccess {
  return access !== null && [...access.tools].some((tool) => tool !== APPS);
}

function permittedToolNames({ tools }: LinkedTaskAccess, place: ToolPlace): string[] {
  return [...TOOL_PERMISSIONS].flatMap(([tool, { permission, places }]) =>
    places.includes(place) && tools.has(permission) ? [`openbot.${tool}`] : [],
  );
}

export function linkedChatToolRefusal(access: LinkedTaskAccess | null): string {
  return permitsOpenBotTools(access)
    ? sourceText("error.agent.linkedChatToolsOff", { server: access.server })
    : sourceText("error.agent.mcpChatToolsOff");
}

export function linkedChatNote(access: LinkedTaskAccess | null): string | null {
  return permitsOpenBotTools(access)
    ? `This message comes from the linked server ${JSON.stringify(access.server)}. Permissions for linked servers apply only to tasks, so OpenBot tools refuse for this message. Do not try them. When the message asks for work that needs them, do not do a part of it: say in your answer that the other server must start the work as a new task with start_task.`
    : null;
}

export function linkedWorkStartRefusal(
  access: LinkedTaskAccess | null,
  permission: "agents" | "channelPost",
): string | null {
  if (!access) return sourceText("error.agent.linkedWorkNotLinked");
  if (access.tools.has(permission)) return null;
  const { server } = access;
  return permission === "agents"
    ? sourceText("error.agent.linkedWorkAgentsOff", { server })
    : sourceText("error.agent.linkedWorkChannelPostOff", { server });
}

export function linkedTaskPermissionRefusal(
  access: LinkedTaskAccess | null,
  permission: OpenBotToolPermission,
): string | null {
  if (!access) return sourceText("error.agent.mcpTaskToolsOff");
  return access.tools.has(permission) ? null : PERMISSION_OFF[permission](access.server);
}

export function linkedTaskToolRefusal(
  access: LinkedTaskAccess | null,
  call: Pick<DynamicToolCallParams, "namespace" | "tool">,
  describedTools: readonly string[],
  place: ToolPlace,
): string | null {
  const known = call.namespace === "openbot" ? TOOL_PERMISSIONS.get(call.tool) : undefined;
  if (known?.places.includes(place)) return linkedTaskPermissionRefusal(access, known.permission);
  const permitted = access ? permittedToolNames(access, place) : [];
  if (!access || permitted.length === 0) return sourceText("error.agent.mcpTaskToolsOff");
  const describesPermitted =
    call.namespace === "openbot" &&
    call.tool === "tool_describe" &&
    describedTools.length > 0 &&
    describedTools.every((name) => permitted.includes(name));
  return describesPermitted
    ? null
    : sourceText("error.agent.linkedTaskToolNotPermitted", { server: access.server, tools: permitted.join(", ") });
}

export function linkedTaskNote(access: LinkedTaskAccess, place: ToolPlace, appsAtHome = false): string | null {
  const permitted = permittedToolNames(access, place);
  if (permitted.length === 0) return null;
  const inThread = place === "thread";
  const searchesApps = appsAtHome && access.tools.has(APPS);
  return [
    `This work comes from the linked server ${JSON.stringify(access.server)}. An administrator of this server permits only these OpenBot tools for it now: ${permitted.join(", ")}. ${access.tools.has(APPS) ? "Every other OpenBot tool refuses here. Do not try them. The tools of your apps are not OpenBot tools: use the ones that you have as usual." : "Every other OpenBot tool, your apps and Computer Use refuse here. Do not try them."}`,
    "When a tool is not in your tool list, run it with openbot.tool_call. openbot.tool_describe gives the schemas of these tools only.",
    ...(searchesApps
      ? [
          "openbot.tool_search finds only the tools of your apps here. openbot.tool_describe also gives their schemas. Run them with openbot.tool_call.",
        ]
      : []),
    ...(inThread && access.tools.has("agents")
      ? [
          "Send openbot.send_message to one agent at a time. New work always runs in its own thread of that agent, with the same limits, and the result starts a new turn here.",
        ]
      : []),
    ...(inThread && (access.tools.has("channelEdit") || access.tools.has("channelPost"))
      ? [
          `You can change and post only in channels that work from this linked server created.${access.tools.has("channels") ? " openbot.list_channels shows them with own true." : ""}`,
        ]
      : []),
  ].join("\n");
}
