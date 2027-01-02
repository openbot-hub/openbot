import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import {
  type SidebarLayoutAction,
  type SidebarLayoutSnapshot,
  type SidebarPin,
  sidebarFolderAncestors,
  sidebarFolderParents,
} from "@openbot/contracts/ipc";
import { redactSecretsKeepingUnscanned } from "@openbot/logging";
import { Effect } from "effect";
import { z } from "zod";
import type { SidebarLayoutStore } from "../sidebar-layout-store";
import { openBotToolFailure, openBotToolResult } from "./openbot-tool-result";
import { ToolOperationFailed, toolStep, toToolOperationFailed } from "./tool-operation";

const sectionId = z.string().min(1).max(INPUT_LIMITS.identifier);
const name = z.string().trim().min(1).max(INPUT_LIMITS.sidebarSectionName);
export const createSectionToolSchema = z.object({ name, parentId: sectionId.nullish() }).strict();
export const moveSectionToolSchema = z.object({ sectionId, parentId: sectionId.nullable() }).strict();
export const renameSectionToolSchema = z.object({ sectionId, name }).strict();
export const deleteSectionToolSchema = z.object({ sectionId }).strict();
export const assignAgentSectionToolSchema = z
  .object({
    agentId: z.string().min(1).max(INPUT_LIMITS.identifier),
    sectionId: z
      .string()
      .nullable()
      .refine((id) => id === null || sectionId.safeParse(id).success, "sectionId needs a section id, or null."),
  })
  .strict();

export const SIDEBAR_TOOL_NAMES: ReadonlySet<string> = new Set([
  "list_sections",
  "create_section",
  "move_section",
  "rename_section",
  "delete_section",
  "assign_agent_section",
]);

export type AgentSidebar = Pick<SidebarLayoutStore, "getSnapshot" | "mutate" | "withProfileAssignment" | "removeAgent">;

export type AgentSidebarUnpin = (personId: string, chat: SidebarPin) => Effect.Effect<void, unknown>;
export type SidebarChatUnpin = (chat: SidebarPin) => Effect.Effect<void, unknown>;

const LIST_SECTIONS_MAX_BYTES = 32_000;

function boundedSidebarSnapshot(layout: SidebarLayoutSnapshot) {
  const sections = layout.sections.map((section) => ({
    ...section,
    name: redactSecretsKeepingUnscanned(section.name),
  }));
  const full = { ...layout, sections };
  if (Buffer.byteLength(JSON.stringify(full)) <= LIST_SECTIONS_MAX_BYTES) return full;
  const keptSections: typeof sections = [];
  const keptAssignments: Record<string, string> = {};
  const entries = Object.entries(layout.agentAssignments);
  const build = (
    currentSections: typeof sections,
    currentAssignments: Record<string, string>,
    omittedSections: number,
    omittedAssignments: number,
  ) => ({
    revision: layout.revision,
    sections: currentSections,
    agentAssignments: currentAssignments,
    truncated: true as const,
    ...(omittedSections > 0 ? { omittedSections } : {}),
    ...(omittedAssignments > 0 ? { omittedAssignments } : {}),
  });
  for (const section of sections) {
    keptSections.push(section);
    if (
      Buffer.byteLength(
        JSON.stringify(build(keptSections, keptAssignments, sections.length - keptSections.length, entries.length)),
      ) > LIST_SECTIONS_MAX_BYTES
    ) {
      keptSections.pop();
      break;
    }
  }
  const keptIds = new Set(keptSections.map((section) => section.id));
  let keptCount = 0;
  for (const [agentId, assignedSectionId] of entries) {
    if (!keptIds.has(assignedSectionId)) continue;
    keptAssignments[agentId] = assignedSectionId;
    keptCount += 1;
    if (
      Buffer.byteLength(
        JSON.stringify(
          build(keptSections, keptAssignments, sections.length - keptSections.length, entries.length - keptCount),
        ),
      ) > LIST_SECTIONS_MAX_BYTES
    ) {
      delete keptAssignments[agentId];
      keptCount -= 1;
      break;
    }
  }
  return build(keptSections, keptAssignments, sections.length - keptSections.length, entries.length - keptCount);
}

function mutationReceipt(action: SidebarLayoutAction, before: SidebarLayoutSnapshot, after: SidebarLayoutSnapshot) {
  switch (action.type) {
    case "create": {
      const priorIds = new Set(before.sections.map((section) => section.id));
      const added = after.sections.filter((section) => !priorIds.has(section.id));
      const created = [...added].reverse().find((section) => section.name === action.name) ?? added.at(-1);
      return {
        ok: true as const,
        ...(created ? { section: { ...created, name: redactSecretsKeepingUnscanned(created.name) } } : {}),
        revision: after.revision,
      };
    }
    case "rename":
      return {
        ok: true as const,
        sectionId: action.sectionId,
        name: redactSecretsKeepingUnscanned(action.name),
        revision: after.revision,
      };
    case "nest":
      return { ok: true as const, sectionId: action.sectionId, parentId: action.parentId, revision: after.revision };
    case "delete":
      return { ok: true as const, sectionId: action.sectionId, revision: after.revision };
    case "assign":
      return { ok: true as const, agentId: action.agentId, sectionId: action.sectionId, revision: after.revision };
    default:
      return { ok: true as const, revision: after.revision };
  }
}

function targetSectionIds(action: SidebarLayoutAction | null): string[] {
  if (!action) return [];
  const sectionId = "sectionId" in action ? action.sectionId : null;
  const parentId = "parentId" in action ? action.parentId : null;
  return [sectionId, parentId].filter((id) => id !== null && id !== undefined);
}

export const handleSidebarTool = Effect.fn("SidebarTools.handle")(function* (
  tool: string,
  args: unknown,
  sidebar: AgentSidebar | null,
  agentIds: () => ReadonlySet<string>,
  channelIds: () => ReadonlySet<string>,
  unpin: SidebarChatUnpin | null,
) {
  let action: SidebarLayoutAction | null;
  let movedChat: SidebarPin | null = null;
  switch (tool) {
    case "list_sections":
      action = null;
      break;
    case "create_section": {
      const { name, parentId } = yield* toolStep(() => createSectionToolSchema.parse(args));
      action = { type: "create", name, ...(parentId ? { parentId } : {}) };
      break;
    }
    case "move_section":
      action = {
        type: "nest",
        ...(yield* toolStep(() => moveSectionToolSchema.parse(args))),
        beforeSectionId: null,
      };
      break;
    case "rename_section":
      action = { type: "rename", ...(yield* toolStep(() => renameSectionToolSchema.parse(args))) };
      break;
    case "delete_section":
      action = { type: "delete", ...(yield* toolStep(() => deleteSectionToolSchema.parse(args))) };
      break;
    case "assign_agent_section": {
      const assignment = yield* toolStep(() => assignAgentSectionToolSchema.parse(args));
      if (!agentIds().has(assignment.agentId) && !channelIds().has(assignment.agentId))
        return openBotToolFailure(
          "Unknown agent or channel. Use an id from openbot.list_agents or openbot.list_channels.",
        );
      action = { type: "assign", ...assignment };
      if (assignment.sectionId !== null)
        movedChat = { kind: channelIds().has(assignment.agentId) ? "channel" : "agent", id: assignment.agentId };
      break;
    }
    default:
      return null;
  }
  if (!sidebar) return yield* new ToolOperationFailed({ cause: new Error("Sidebar sections are unavailable.") });
  const current = sidebar.getSnapshot();
  const unknownSectionId = targetSectionIds(action).find(
    (targetId) => !current.sections.some((section) => section.id === targetId),
  );
  if (unknownSectionId !== undefined)
    return openBotToolFailure(
      `Unknown sidebar section "${unknownSectionId}". Use a sectionId from openbot.list_sections, not a section name.`,
    );
  if (action?.type === "nest") {
    const parents = sidebarFolderParents(current);
    if ((parents.get(action.sectionId) ?? null) === action.parentId)
      return openBotToolResult(mutationReceipt(action, current, current));
    if (
      action.parentId !== null &&
      [action.parentId, ...sidebarFolderAncestors(parents, action.parentId)].includes(action.sectionId)
    )
      return openBotToolFailure("A section cannot move into itself or into a section that it holds.");
  }
  const layout = action
    ? yield* sidebar.mutate(action, new Set([...agentIds(), ...channelIds()])).pipe(toToolOperationFailed)
    : current;
  if (unpin && movedChat) yield* unpin(movedChat).pipe(Effect.ignore({ log: "Warn" }));
  return openBotToolResult(action ? mutationReceipt(action, current, layout) : boundedSidebarSnapshot(layout));
});
