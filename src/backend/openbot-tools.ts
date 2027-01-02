import { BUILT_IN_MCP_PLUGINS } from "@openbot/contracts/built-in-mcp-plugins";
import {
  CHAT_VISUAL_HTML_LIMIT,
  CHAT_VISUAL_MAX_HEIGHT,
  CHAT_VISUAL_MIN_HEIGHT,
  CHAT_VISUAL_TITLE_LIMIT,
} from "@openbot/contracts/chat-visual";
import {
  BUG_REPORT_AREAS,
  BUG_REPORT_FREQUENCIES,
  BUG_REPORT_REGRESSIONS,
  BUG_REPORT_SEVERITIES,
  FEATURE_REQUEST_TYPES,
  FEEDBACK_FINDERS,
  FEEDBACK_SURFACES,
} from "@openbot/contracts/feedback";
import {
  HEALTH_INTERVALS,
  HEALTH_LIMITS,
  HEALTH_TYPES,
  HEALTH_WORKOUT_ACTIVITIES,
  HEALTH_WRITABLE_TYPES,
} from "@openbot/contracts/health";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { API_KEY_NAME_PATTERN, CONNECTOR_IDS, VAULT_API_KEY_LIMIT, VAULT_NOTES_LIMIT } from "@openbot/contracts/ipc";
import { isUiBlockId, UI_ACTION_STYLES, UI_BLOCK_LIMITS } from "@openbot/contracts/ui-blocks";
import { z } from "zod";
import pluginCatalog from "../../resources/plugin-catalog/catalog.json";
import { advertisedJsonSchema } from "./agent/advertised-json-schema";
import { addAgentFoldersToolSchema } from "./agent/agent-folders-tool";
import { interruptAgentToolSchema } from "./agent/agent-interrupt-tool";
import { setBrowserProfileToolSchema } from "./agent/browser-profile-tool";
import {
  advertisedCreateChannelToolSchema,
  advertisedUpdateChannelToolSchema,
  createChannelToolSchema,
  listChannelsToolSchema,
  updateChannelToolSchema,
} from "./agent/channel-agent-tools";
import { USER_COMPUTER_ACTIONS, USER_COMPUTER_TOOL } from "./agent/client-computer-tools";
import { setCommitCoAuthorToolSchema } from "./agent/commit-co-author-tool";
import { CREDIT_MEDIA_TOOL_DEFINITIONS } from "./agent/credit-media-tools";
import { CRM_TOOL_DEFINITIONS } from "./agent/crm-tool";
import {
  CUSTOM_WIDGET_TOOL,
  CUSTOM_WIDGET_TOOL_DESCRIPTION,
  customWidgetToolSchema,
} from "./agent/custom-widget-tools";
import { DASHBOARD_PAGE_TOOL_DESCRIPTION, dashboardPageToolSchema } from "./agent/dashboard-page-tools";
import { advertisedDashboardToolSchema, dashboardToolSchema } from "./agent/dashboard-tools";
import { DATA_TOOL_DEFINITIONS } from "./agent/data-tools";
import {
  advertisedDelegateTaskToolSchema,
  DELEGATE_TASK_TOOL,
  delegateTaskToolSchema,
} from "./agent/delegate-task-tool";
import { deleteAgentToolSchema } from "./agent/delete-agent-tool";
import { readDocumentToolShape } from "./agent/document-reader";
import { EMAIL_TOOL_DEFINITIONS } from "./agent/email-tool";
import { PLAYTEST_GAME_TOOL } from "./agent/game-playtest";
import { HISTORY_TOOL_DEFINITIONS } from "./agent/history-tools";
import { readImageToolShape } from "./agent/image-reader";
import {
  libraryFolderArgument,
  listLibraryFoldersToolSchema,
  organizeLibraryToolSchema,
} from "./agent/library-folder-tools";
import { MCP_SERVER_TOOL_DEFINITIONS } from "./agent/mcp-tools";
import { MEMORY_RECALL_TOOL_DEFINITIONS } from "./agent/memory-tool-inputs";
import { PROACTIVITY_TOOL, PROACTIVITY_TOOL_DESCRIPTION, proactivityToolSchema } from "./agent/proactivity-tools";
import {
  advertisedCreateAgentToolSchema,
  advertisedListModelsToolSchema,
  advertisedUpdateAgentsToolSchema,
  advertisedUpdateProfileToolSchema,
  createAgentToolSchema,
  listModelsToolSchema,
  readAgentToolSchema,
  updateAgentsToolSchema,
  updateProfileToolSchema,
} from "./agent/profile-tools";
import { ROUTINE_NO_UPDATE_TOOL, ROUTINE_REPORT_FAILURE_TOOL } from "./agent/routine-quiet-runs";
import { COMPLETE_ROUTINE_TOOL } from "./agent/routine-tools";
import { captureScreenToolShape } from "./agent/screen-capture";
import {
  assignAgentSectionToolSchema,
  createSectionToolSchema,
  deleteSectionToolSchema,
  moveSectionToolSchema,
  renameSectionToolSchema,
} from "./agent/sidebar-tools";
import { LOCAL_SKILL_TOOL_DEFINITIONS } from "./agent/skill-tools";
import { startNewChatToolSchema } from "./agent/start-new-chat-tool";
import { PREVIOUS_GAME_FILE_TOOL } from "./agent/studio-history";
import { STUDIO_VISITOR_DATA_TOOL } from "./agent/studio-visitor-data";
import { ANSWER_TEAMMATE_QUESTION_TOOL, answerTeammateQuestionToolSchema } from "./agent/teammate-question-relay";
import { READ_USAGE_TOOL, readUsageToolSchema } from "./agent/usage-tool";
import { readVideoToolShape } from "./agent/video-reader";
import { CREATE_WEBHOOK_ROUTINE_TOOL, UPDATE_WEBHOOK_ROUTINE_TOOL } from "./agent/webhook-routine-tool";
import {
  ARCHIVE_THREADS_TOOL,
  archiveThreadsToolSchema,
  CLOSE_TASK_TOOL,
  closeTaskToolSchema,
  MESSAGE_TASK_TOOL,
  messageTaskToolSchema,
  START_TASK_TOOL,
  startTaskToolSchema,
} from "./agent-tasks/agent-tasks";
import {
  AWAIT_EVENT_TOOL,
  awaitEventToolSchema,
  CLOSE_WAIT_TOOL,
  closeWaitToolSchema,
  LIST_WAITS_TOOL,
  listWaitsToolSchema,
} from "./agent-waits/agent-waits";
import { channelHistoryScopeSchema } from "./channel-history-scope";
import { CHANNEL_TOOL_DEFINITIONS } from "./channel-tools";
import { MESSAGING_TOOL_DEFINITIONS } from "./messaging/messaging-tools";
import { ROUTINE_FLOW_TOOL_DEFINITIONS } from "./routine-flows/routine-flow-tools";
import {
  advertisedRoutineScheduleZodSchema,
  advertisedWebhookFiltersZodSchema,
  ROUTINE_INSTRUCTION_RULE,
  routineCheckScriptUpdateZodSchema,
  routineCheckScriptZodSchema,
  routineInstructionZodSchema,
  routineLimitPolicyZodSchema,
  routineMissedPolicyUpdateZodSchema,
  routineMissedPolicyZodSchema,
  routineRunPlaceZodSchema,
  routineScheduleZodSchema,
  webhookEventTypeZodSchema,
  webhookFiltersZodSchema,
} from "./routine-tool-schema";
import { WORKFLOW_ANSWER_TOOL_DEFINITION, WORKFLOW_TOOL_DEFINITIONS } from "./workflows/workflow-tools";

interface OpenBotToolDefinition {
  name: string;
  description: string;
  shape: z.ZodRawShape;
  advertisedSchema?: z.ZodType;
}

const userComputerToolShape = {
  action: z.enum(USER_COMPUTER_ACTIONS),
  machine: z.string().optional(),
  command: z.string().optional(),
  cwd: z.string().optional(),
  timeoutMs: z.number().int().optional(),
  path: z.string().optional(),
  text: z.string().optional(),
  append: z.boolean().optional(),
  target: z.string().optional(),
  name: z.string().optional(),
  tool: z.string().optional(),
  arguments: z.unknown().optional(),
};

export const htmlRenderToolSchema = z.object({
  html: z.string().min(1).max(CHAT_VISUAL_HTML_LIMIT),
  title: z.string().trim().min(1).max(CHAT_VISUAL_TITLE_LIMIT),
  height: z.number().int().min(CHAT_VISUAL_MIN_HEIGHT).max(CHAT_VISUAL_MAX_HEIGHT).optional(),
});

const backdropBubbleColor = z.string().regex(/^#[0-9a-fA-F]{6}$/u, "Use a #rrggbb color.");

export const setBackdropToolSchema = z.object({
  html: z.string().min(1).max(CHAT_VISUAL_HTML_LIMIT),
  title: z.string().trim().min(1).max(CHAT_VISUAL_TITLE_LIMIT),
  bubbles: z
    .object({
      yours: backdropBubbleColor.optional(),
      agents: backdropBubbleColor.optional(),
    })
    .optional(),
});

const CHAT_VISUAL_PREVIEW_MIN_WIDTH = 240;
const CHAT_VISUAL_PREVIEW_MAX_WIDTH = 1_600;
export const CHAT_VISUAL_PREVIEW_DEFAULT_WIDTH = 728;

export const htmlPreviewToolSchema = z.object({
  html: z.string().min(1).max(CHAT_VISUAL_HTML_LIMIT),
  width: z.number().int().min(CHAT_VISUAL_PREVIEW_MIN_WIDTH).max(CHAT_VISUAL_PREVIEW_MAX_WIDTH).optional(),
  appearance: z.enum(["dark", "light"]).optional(),
});

const uiIdentifier = /^[A-Za-z0-9.:-][A-Za-z0-9_.:-]{0,63}$/;
const uiBlockIdSchema = z
  .string()
  .regex(uiIdentifier)
  .refine(isUiBlockId, "Use another id: botId, recipientBotId, recipientBotIds and senderBotId are reserved.");
function uiTextSchema(limit: number) {
  return z.string().nonempty().max(limit);
}

const uiLabelSchema = uiTextSchema(UI_BLOCK_LIMITS.label);
const actionStyle = z.enum(UI_ACTION_STYLES).optional();
const uiActionSchema = z.strictObject({
  id: uiBlockIdSchema,
  label: uiLabelSchema,
  style: actionStyle,
  confirm: z.boolean().optional(),
});
const uiChoices = z.array(uiLabelSchema).min(1).max(UI_BLOCK_LIMITS.selectOptions);

export const routineNoUpdateToolSchema = z.object({ forNextAgent: z.string().trim().nullish() });

export const routineReportFailureToolSchema = z.object({
  reason: z.string().trim().max(INPUT_LIMITS.routineFailureReason).nullish(),
  withdraw: z.boolean().nullish(),
});

export const ACKNOWLEDGE_REQUEST_ACTIONS = { start: "start", alternative: "alternative", cancel: "cancel" } as const;

export const acknowledgeRequestToolSchema = z.object({
  message: uiTextSchema(UI_BLOCK_LIMITS.title),
  steps: z
    .array(
      z.strictObject({
        label: uiLabelSchema,
        step: uiTextSchema(UI_BLOCK_LIMITS.text),
      }),
    )
    .min(1)
    .max(4),
  startLabel: uiLabelSchema,
  cancelLabel: uiLabelSchema,
  alternativeLabel: uiLabelSchema.optional(),
});

const confirmationLine = z.strictObject({
  label: uiLabelSchema,
  value: z.string().max(UI_BLOCK_LIMITS.text),
});
const confirmationMenu = z.strictObject({
  label: uiLabelSchema,
  select: uiBlockIdSchema,
  options: uiChoices,
});
const confirmationField = z.union([confirmationLine, confirmationMenu]);
const holdDuration = z.number().int().min(UI_BLOCK_LIMITS.holdMinMs).max(UI_BLOCK_LIMITS.holdMaxMs);
const confirmationSchema = z.strictObject({
  type: z.literal("confirm"),
  title: uiTextSchema(UI_BLOCK_LIMITS.title),
  danger: z.boolean().optional(),
  confirmHold: holdDuration.optional(),
  fields: z.array(confirmationField).max(UI_BLOCK_LIMITS.confirmFields).optional(),
  preview: uiTextSchema(UI_BLOCK_LIMITS.preview).optional(),
  actions: z.array(uiActionSchema).min(1).max(UI_BLOCK_LIMITS.actions),
});

export const askUiToolSchema = z.object({
  blockId: uiBlockIdSchema.optional(),
  block: confirmationSchema,
});

const advertisedAskUiToolSchema = z.object({
  blockId: z.string().optional().describe("ID: [A-Za-z0-9.:-][A-Za-z0-9_.:-]{0,63}, not reserved."),
  block: z.object({
    type: z.literal("confirm"),
    title: z.string(),
    danger: z.boolean().optional(),
    confirmHold: z
      .number()
      .int()
      .optional()
      .describe(`Hold ms (${UI_BLOCK_LIMITS.holdMinMs}-${UI_BLOCK_LIMITS.holdMaxMs}).`),
    fields: z
      .array(
        z.object({
          label: z.string(),
          value: z.string().optional(),
          select: z.string().optional().describe('Menu id (not "action").'),
          options: z.array(z.string()).optional(),
        }),
      )
      .optional()
      .describe("Static {label,value} or menu {label,select,options}."),
    preview: z.string().optional(),
    actions: z.array(
      z.object({
        id: z.string().describe("Unique id ([A-Za-z0-9.:-][A-Za-z0-9_.:-]{0,63}); edit_preview for editable draft."),
        label: z.string(),
        style: z.enum(UI_ACTION_STYLES).optional(),
        confirm: z.boolean().optional(),
      }),
    ),
  }),
});

const advertisedCaptureScreenSchema = z.object({
  target: z.enum(["screen", "window", "region"]),
  displayId: z.string().optional().describe("For screen (default: primary); from list_capture_sources."),
  windowId: z.string().optional().describe("For window; from list_capture_sources."),
  region: z
    .object({ x: z.number(), y: z.number(), width: z.number(), height: z.number() })
    .optional()
    .describe("For region: desktop points inside one display."),
});

const advertisedAppVisitorDataSchema = z.object({
  what: z.enum(["answers", "shared", "scores"]),
  form: z.string().optional(),
  limit: z.number().int().optional(),
  reset: z.boolean().optional().describe("Delete shared values or scores, only when asked."),
  key: z.string().optional().describe("With reset only: one value or leaderboard."),
});

const advertisedSetBrowserProfileSchema = z.object({
  agentIds: z.array(z.string()).describe("Ids from list_agents (include self to move)."),
  profile: z.enum(["shared", "own", "named"]),
  name: z.string().optional().describe("Only with named."),
});

const advertisedReadDocumentSchema = z.object({
  path: z.string(),
  firstPage: z.number().int().optional(),
  offset: z.number().int().optional(),
});

const advertisedAddAgentFoldersSchema = z.object({
  agentId: z.string().optional().describe("Omit for self."),
  folders: z.array(z.string()).describe("Absolute paths on the OpenBot host."),
});

const advertisedSendToChannelSchema = z.object({
  channelId: z.string(),
  text: z.string(),
  recipientAgentIds: z.array(z.string()).optional(),
  paths: z.array(z.string()).optional(),
  historyScope: z
    .object({
      after: z.string().optional().describe("ISO-8601 with offset."),
      before: z.string().optional().describe("ISO-8601 with offset."),
      taskIds: z.array(z.string()).optional(),
      excludeTaskIds: z.array(z.string()).optional(),
    })
    .optional(),
  note: z.boolean().optional(),
});

const advertisedAskUserSchema = z.object({
  questions: z.array(
    z.object({
      id: z.string().optional(),
      header: z.string().optional(),
      question: z.string(),
      detail: z.string().optional(),
      isSecret: z.boolean().optional(),
      options: z
        .array(
          z.object({
            label: z.string(),
            description: z.string().optional(),
          }),
        )
        .optional(),
      multiSelect: z.boolean().optional(),
    }),
  ),
});

const apiKeyNameSchema = z.string().regex(API_KEY_NAME_PATTERN).describe("Env var name.");

export const requestApiKeyToolSchema = z.strictObject({
  name: apiKeyNameSchema,
  title: uiTextSchema(UI_BLOCK_LIMITS.title),
  placeholder: uiLabelSchema.optional(),
  submit: uiLabelSchema.optional(),
  replace: z.boolean().optional(),
});

export const removeApiKeyToolSchema = z.strictObject({
  name: z.string().regex(API_KEY_NAME_PATTERN),
  confirm: z.string().optional(),
});

export const sendGmailDraftToolSchema = z.strictObject({
  draftId: z
    .string()
    .trim()
    .min(1)
    .max(512)
    .refine((value) => value !== "." && value !== ".." && !/\p{Cs}/u.test(value), "Invalid Gmail draft id."),
});

export const sendOutlookDraftToolSchema = z.strictObject({
  draftId: z
    .string()
    .trim()
    .min(1)
    .max(512)
    .refine((value) => value !== "." && value !== "..", "Invalid Outlook draft id."),
});

export const saveGmailAttachmentsToolSchema = z.strictObject({
  id: z.string().regex(/^[A-Za-z0-9_-]{1,128}$/u),
});

export const requestLocationToolSchema = z.strictObject({
  reason: uiTextSchema(UI_BLOCK_LIMITS.title),
});

const healthReasonSchema = uiTextSchema(UI_BLOCK_LIMITS.title);
const healthTimeSchema = z.iso.datetime({ offset: true });

export const readHealthToolSchema = z.strictObject({
  reason: healthReasonSchema,
  types: z.array(z.enum(HEALTH_TYPES)).min(1).max(HEALTH_TYPES.length),
  start: healthTimeSchema,
  end: healthTimeSchema.optional(),
  interval: z.enum(HEALTH_INTERVALS).optional(),
});

export const writeHealthToolSchema = z.strictObject({
  reason: healthReasonSchema,
  entries: z
    .array(
      z.strictObject({
        type: z.enum(HEALTH_WRITABLE_TYPES),
        value: z.number().optional(),
        start: healthTimeSchema.optional(),
        end: healthTimeSchema.optional(),
        activity: z.enum(HEALTH_WORKOUT_ACTIVITIES).optional(),
        energyKcal: z.number().optional(),
        distanceMeters: z.number().optional(),
      }),
    )
    .min(1)
    .max(HEALTH_LIMITS.writeEntries),
});

export const saveApiKeyToolSchema = z.strictObject({
  name: apiKeyNameSchema,
  key: z.string().trim().min(1).max(VAULT_API_KEY_LIMIT),
  notes: z.string().max(VAULT_NOTES_LIMIT).optional(),
});

export const webSearchToolSchema = z.strictObject({
  query: z.string().trim().min(1).max(1_000),
});

export const serverInstallCommandToolSchema = z.strictObject({
  name: z.string().trim().min(INPUT_LIMITS.serverNameMin).max(INPUT_LIMITS.serverName),
});

export const sendToChannelToolSchema = z.strictObject({
  channelId: z.string().min(1).max(INPUT_LIMITS.identifier),
  text: z.string().trim().min(1).max(INPUT_LIMITS.messageText),
  recipientAgentIds: z.array(z.string().min(1).max(INPUT_LIMITS.identifier)).max(INPUT_LIMITS.hostAgents).optional(),
  paths: z.array(z.string().min(1).max(INPUT_LIMITS.path)).max(INPUT_LIMITS.attachments).optional(),
  historyScope: channelHistoryScopeSchema.optional(),
  note: z.boolean().optional(),
});

export const MARKETPLACE_APP_IDS: readonly string[] = [
  ...pluginCatalog.plugins.map((plugin) => plugin.slug),
  ...BUILT_IN_MCP_PLUGINS.map((plugin) => plugin.slug),
  ...CONNECTOR_IDS,
];

export const OPENBOT_TOOL_DEFINITIONS: readonly OpenBotToolDefinition[] = [
  ...CHANNEL_TOOL_DEFINITIONS,
  ...MESSAGING_TOOL_DEFINITIONS,
  ...HISTORY_TOOL_DEFINITIONS,
  ...DATA_TOOL_DEFINITIONS,
  ...LOCAL_SKILL_TOOL_DEFINITIONS,
  ...ROUTINE_FLOW_TOOL_DEFINITIONS,
  ...WORKFLOW_TOOL_DEFINITIONS,
  WORKFLOW_ANSWER_TOOL_DEFINITION,
  ...CRM_TOOL_DEFINITIONS,
  ...EMAIL_TOOL_DEFINITIONS,
  ...CREDIT_MEDIA_TOOL_DEFINITIONS,
  ...MCP_SERVER_TOOL_DEFINITIONS,
  {
    name: "list_sites",
    description: "List static sites on this OpenBot server with limit and used slots.",
    shape: {},
  },
  {
    name: "publish_site",
    description: "Publish a new static site on explicit user request (source inside workspace or OpenBot Shared).",
    shape: {
      sourcePath: z.string().min(1).max(INPUT_LIMITS.path),
      title: z.string().min(1).max(120),
      description: z.string().min(1).max(500),
      spaFallback: z.boolean().optional(),
    },
  },
  {
    name: "replace_site",
    description: "Replace an owned static site on explicit request (keeps URL).",
    shape: {
      siteId: z.string().min(1).max(INPUT_LIMITS.identifier),
      sourcePath: z.string().min(1).max(INPUT_LIMITS.path),
      title: z.string().min(1).max(120),
      description: z.string().min(1).max(500),
      spaFallback: z.boolean().optional(),
    },
  },
  {
    name: "delete_site",
    description: "Delete an owned static site on explicit user request.",
    shape: { siteId: z.string().min(1).max(INPUT_LIMITS.identifier) },
  },
  {
    name: "attach_files_to_response",
    description: "Attach local files (optional Library folder).",
    shape: {
      paths: z.array(z.string().min(1).max(INPUT_LIMITS.path)).min(1).max(INPUT_LIMITS.attachments),
      folder: libraryFolderArgument.optional(),
    },
  },
  {
    name: "list_library_folders",
    description: "List Library folders/files (ids, paths) and workflow files.",
    shape: listLibraryFoldersToolSchema.shape,
  },
  {
    name: "organize_library",
    description:
      "Organize Library folders/files using ids/paths from list_library_folders (create, rename, move, delete, place).",
    shape: organizeLibraryToolSchema.shape,
  },
  {
    name: "dashboard",
    description:
      "Dashboard cards and filters: refresh commands, charts, metrics, buttons. Filters: read skill openbot-charts.",
    shape: dashboardToolSchema.shape,
    advertisedSchema: advertisedDashboardToolSchema,
  },
  {
    name: "dashboard_page",
    description: DASHBOARD_PAGE_TOOL_DESCRIPTION,
    shape: dashboardPageToolSchema.shape,
  },
  PLAYTEST_GAME_TOOL,
  PREVIOUS_GAME_FILE_TOOL,
  { ...STUDIO_VISITOR_DATA_TOOL, advertisedSchema: advertisedAppVisitorDataSchema },
  {
    name: "html_preview",
    description: "Preview HTML privately before html_render; inspect screenshot and console errors.",
    shape: htmlPreviewToolSchema.shape,
  },
  {
    name: "html_render",
    description: "Render self-contained HTML above reply (or inline via its link alone on a line).",
    shape: htmlRenderToolSchema.shape,
  },
  {
    name: "set_backdrop",
    description:
      "Set full-screen sandboxed HTML backdrop behind OpenBot window on request (no controls/text; honor prefers-reduced-motion).",
    shape: setBackdropToolSchema.shape,
  },
  {
    name: PROACTIVITY_TOOL,
    description: PROACTIVITY_TOOL_DESCRIPTION,
    shape: proactivityToolSchema.shape,
  },
  {
    name: CUSTOM_WIDGET_TOOL,
    description: CUSTOM_WIDGET_TOOL_DESCRIPTION,
    shape: customWidgetToolSchema.shape,
  },
  {
    name: "list_capture_sources",
    description: "List host displays and windows for capture_screen.",
    shape: {},
  },
  {
    name: "capture_screen",
    description: "Capture display, window, or region on this computer (user approves; list_capture_sources first).",
    shape: captureScreenToolShape,
    advertisedSchema: advertisedCaptureScreenSchema,
  },
  {
    name: USER_COMPUTER_TOOL,
    description: "Act on a person's shared computer (run, files, open URLs, screenshots, machines).",
    shape: userComputerToolShape,
  },
  {
    name: "web_search",
    description: "Search the web for current facts (answer + URLs). Use openbot_browser to open pages.",
    shape: webSearchToolSchema.shape,
  },
  {
    name: "create_server_install_command",
    description: "Generate one-time 15m root SSH command linking a Linux server/VPS. Never save or show it.",
    shape: serverInstallCommandToolSchema.shape,
  },
  {
    name: "read_video",
    description: "Read public video URL (YouTube, X, TikTok, Instagram, Facebook): metadata, transcript, frames.",
    shape: readVideoToolShape,
  },
  {
    name: "read_image",
    description: "Inspect a local PNG/JPEG image upright with dimensions.",
    shape: readImageToolShape,
  },
  {
    name: "read_document",
    description: "Read text from local PDF (<=30 pages/call, page numbers; no OCR).",
    shape: readDocumentToolShape,
    advertisedSchema: advertisedReadDocumentSchema,
  },
  {
    name: "list_sections",
    description: "List sidebar sections (folders) with ids and assigned agents/channels.",
    shape: {},
  },
  {
    name: "create_section",
    description: "Create a sidebar section (folder), optionally inside parentId.",
    shape: createSectionToolSchema.shape,
  },
  {
    name: "move_section",
    description: "Move a sidebar section into parentId (null = top level).",
    shape: moveSectionToolSchema.shape,
  },
  {
    name: "rename_section",
    description: "Rename a custom sidebar section.",
    shape: renameSectionToolSchema.shape,
  },
  {
    name: "delete_section",
    description: "Delete a custom sidebar section; members move up one level.",
    shape: deleteSectionToolSchema.shape,
  },
  {
    name: "assign_agent_section",
    description: "Assign an agent or channel (agentId) to a sidebar section (null ungroups).",
    shape: assignAgentSectionToolSchema.shape,
  },
  {
    name: "list_channels",
    description: "List open channels (id, name, lead, members, instructions preview).",
    shape: listChannelsToolSchema.shape,
  },
  {
    name: "send_to_channel",
    description: "Post full brief to a channel (optional paths, recipientAgentIds; note:true for FYI).",
    shape: sendToChannelToolSchema.shape,
    advertisedSchema: advertisedSendToChannelSchema,
  },
  {
    name: "create_channel",
    description: "Create a shared channel for member agents, with optional icon or image.",
    shape: createChannelToolSchema.shape,
    advertisedSchema: advertisedCreateChannelToolSchema,
  },
  {
    name: "update_channel",
    description: "Update or archive a channel from list_channels (pass changed fields only).",
    shape: updateChannelToolSchema.shape,
    advertisedSchema: advertisedUpdateChannelToolSchema,
  },
  {
    name: "list_agents",
    description: "List local agents (id, name, title, description, status, queues, waits). Read-only.",
    shape: {},
  },
  {
    name: "list_models",
    description:
      "List provider models (id, name, efforts, defaults) and accounts; to switch model/provider, call update_profile next. Read-only.",
    shape: listModelsToolSchema.shape,
    advertisedSchema: advertisedListModelsToolSchema,
  },
  {
    name: DELEGATE_TASK_TOOL,
    description:
      "Run subagent on any model from list_models (has connected apps, not OpenBot tools; self-contained task, no secrets).",
    shape: delegateTaskToolSchema.shape,
    advertisedSchema: advertisedDelegateTaskToolSchema,
  },
  {
    name: READ_USAGE_TOOL,
    description: "Read provider account quota remaining (percent and reset per window). Read-only.",
    shape: readUsageToolSchema.shape,
  },
  {
    name: "interrupt_agent",
    description: "Stop another agent's turn on your message/threads/queued requests.",
    shape: interruptAgentToolSchema.shape,
  },
  {
    name: ANSWER_TEAMMATE_QUESTION_TOOL,
    description: "Answer a teammate's relayed question using only user/request words (answers in order).",
    shape: answerTeammateQuestionToolSchema.shape,
  },
  {
    name: "read_agent",
    description:
      "Read agent config (profile, model, access, browser profile, skills, routines, MCP) or workspace path. Read-only.",
    shape: readAgentToolSchema.shape,
  },
  {
    name: "create_agent",
    description:
      "Create persistent local agent with profile and first task (inherits settings unless specified; list_models first).",
    shape: createAgentToolSchema.shape,
    advertisedSchema: advertisedCreateAgentToolSchema,
  },
  {
    name: "update_profile",
    description:
      "Update agent or own profile, avatar, provider/model/effort/account, backupModels, access, computerUse, notifications (list_models first).",
    shape: updateProfileToolSchema.shape,
    advertisedSchema: advertisedUpdateProfileToolSchema,
  },
  {
    name: "update_agents",
    description:
      "Batch-update provider/model/effort/backupModels/access/computerUse/notifications for multiple agents (list_models first).",
    shape: updateAgentsToolSchema.shape,
    advertisedSchema: advertisedUpdateAgentsToolSchema,
  },
  {
    name: "set_browser_profile",
    description: "Move local agents to a shared browser profile (owner approves; closes moved tabs).",
    shape: setBrowserProfileToolSchema.shape,
    advertisedSchema: advertisedSetBrowserProfileSchema,
  },
  {
    name: "add_agent_folders",
    description: "Grant an agent write access to extra host folders (owner approves).",
    shape: addAgentFoldersToolSchema.shape,
    advertisedSchema: advertisedAddAgentFoldersSchema,
  },
  {
    name: "set_commit_co_author",
    description: "Toggle OpenBot git commit co-author trailer for all agents (owner approves).",
    shape: setCommitCoAuthorToolSchema.shape,
  },
  {
    name: "delete_agent",
    description: "Delete other idle local agents with their chats/files/history (owner approves; irreversible).",
    shape: deleteAgentToolSchema.shape,
  },
  {
    name: "start_new_chat",
    description: "Reset chat context for self or agentId after turn ends (save memories/files first).",
    shape: startNewChatToolSchema.shape,
  },
  {
    name: "list_routines",
    description: "List scheduled and webhook routines for self or agentId.",
    shape: {
      agentId: z.string().min(1).max(INPUT_LIMITS.identifier).optional(),
      routineId: z.string().min(1).max(INPUT_LIMITS.identifier).optional(),
    },
  },
  {
    name: "create_routine",
    description:
      "Create active scheduled routine (daily, weekly, interval, custom, once) for self or agentId (>=3m; multi-step: edit_workflow).",
    shape: {
      agentId: z.string().min(1).max(INPUT_LIMITS.identifier).optional(),
      name: z.string().min(1).max(INPUT_LIMITS.routineName),
      instruction: routineInstructionZodSchema,
      schedule: routineScheduleZodSchema,
      active: z.boolean().optional(),
      timezone: z.string().min(1).max(128).describe("IANA timezone.").optional(),
      limitPolicy: routineLimitPolicyZodSchema.optional(),
      missedPolicy: routineMissedPolicyZodSchema.optional(),
      runIn: routineRunPlaceZodSchema.optional(),
      checkScript: routineCheckScriptZodSchema.optional(),
      endsAt: z.string().min(1).max(64).describe("ISO 8601 with offset (not once).").optional(),
    },
    advertisedSchema: z.object({
      agentId: z.string().optional(),
      name: z.string(),
      instruction: routineInstructionZodSchema,
      schedule: advertisedRoutineScheduleZodSchema,
      active: z.boolean().optional(),
      timezone: z.string().optional().describe("IANA."),
      limitPolicy: routineLimitPolicyZodSchema.optional(),
      missedPolicy: routineMissedPolicyZodSchema.optional(),
      runIn: routineRunPlaceZodSchema.optional(),
      checkScript: routineCheckScriptZodSchema.optional(),
      endsAt: z.string().optional().describe("ISO 8601+offset."),
    }),
  },
  {
    name: CREATE_WEBHOOK_ROUTINE_TOOL,
    description: "Create active signed-HTTP webhook routine (person turns only; returns URL and format).",
    shape: {
      agentId: z.string().min(1).max(INPUT_LIMITS.identifier).optional(),
      name: z.string().min(1).max(INPUT_LIMITS.routineName),
      instruction: z
        .string()
        .min(1)
        .max(INPUT_LIMITS.routineInstruction)
        .describe(`Untrusted body. ${ROUTINE_INSTRUCTION_RULE}`),
      eventType: webhookEventTypeZodSchema.optional(),
      filters: webhookFiltersZodSchema.optional(),
      active: z.boolean().optional(),
      limitPolicy: routineLimitPolicyZodSchema.optional(),
      runIn: routineRunPlaceZodSchema.optional(),
    },
    advertisedSchema: z.object({
      agentId: z.string().optional(),
      name: z.string(),
      instruction: z.string(),
      eventType: z.string().nullable().optional(),
      filters: advertisedWebhookFiltersZodSchema.optional(),
      active: z.boolean().optional(),
      limitPolicy: routineLimitPolicyZodSchema.optional(),
      runIn: routineRunPlaceZodSchema.optional(),
    }),
  },
  {
    name: UPDATE_WEBHOOK_ROUTINE_TOOL,
    description: "Update, pause, or resume webhook routine by routineId (person turns only; omitted fields stay).",
    shape: {
      agentId: z.string().min(1).max(INPUT_LIMITS.identifier).optional(),
      routineId: z.string().min(1).max(INPUT_LIMITS.identifier),
      name: z.string().min(1).max(INPUT_LIMITS.routineName).optional(),
      instruction: z.string().min(1).max(INPUT_LIMITS.routineInstruction).optional(),
      eventType: webhookEventTypeZodSchema.optional(),
      filters: webhookFiltersZodSchema.optional(),
      active: z.boolean().optional(),
      limitPolicy: routineLimitPolicyZodSchema.optional(),
      runIn: routineRunPlaceZodSchema.optional(),
    },
    advertisedSchema: z.object({
      agentId: z.string().optional(),
      routineId: z.string(),
      name: z.string().optional(),
      instruction: z.string().optional(),
      eventType: z.string().nullable().optional(),
      filters: advertisedWebhookFiltersZodSchema.optional(),
      active: z.boolean().optional(),
      limitPolicy: routineLimitPolicyZodSchema.optional(),
      runIn: routineRunPlaceZodSchema.optional(),
    }),
  },
  {
    name: "update_routine",
    description: "Update, pause, or resume scheduled routine (omitted fields stay; webhooks: update_webhook_routine).",
    shape: {
      agentId: z.string().min(1).max(INPUT_LIMITS.identifier).optional(),
      routineId: z.string().min(1).max(INPUT_LIMITS.identifier),
      name: z.string().min(1).max(INPUT_LIMITS.routineName).optional(),
      instruction: routineInstructionZodSchema.describe("New text").optional(),
      schedule: routineScheduleZodSchema.optional(),
      active: z.boolean().optional(),
      limitPolicy: routineLimitPolicyZodSchema.optional(),
      missedPolicy: routineMissedPolicyUpdateZodSchema.optional(),
      runIn: routineRunPlaceZodSchema.optional(),
      checkScript: routineCheckScriptUpdateZodSchema.optional(),
      endsAt: z.string().max(64).nullable().optional(),
    },
    advertisedSchema: z.object({
      agentId: z.string().optional(),
      routineId: z.string(),
      name: z.string().optional(),
      instruction: z.string().optional(),
      schedule: advertisedRoutineScheduleZodSchema.optional(),
      active: z.boolean().optional(),
      limitPolicy: routineLimitPolicyZodSchema.optional(),
      missedPolicy: routineMissedPolicyUpdateZodSchema.optional(),
      runIn: routineRunPlaceZodSchema.optional(),
      checkScript: z.string().nullable().optional().describe("scripts/ file; null removes."),
      endsAt: z.string().nullable().optional().describe("ISO 8601+offset; null removes."),
    }),
  },
  {
    name: "delete_routine",
    description: "Delete a routine for self or agentId.",
    shape: {
      agentId: z.string().min(1).max(INPUT_LIMITS.identifier).optional(),
      routineId: z.string().min(1).max(INPUT_LIMITS.identifier),
    },
  },
  {
    name: "test_routine",
    description: "Queue one manual test run of a routine for self or agentId.",
    shape: {
      agentId: z.string().min(1).max(INPUT_LIMITS.identifier).optional(),
      routineId: z.string().min(1).max(INPUT_LIMITS.identifier),
    },
  },
  {
    name: COMPLETE_ROUTINE_TOOL,
    description: "Permanently stop temporary routine (endsAt) when met early; answer in same turn.",
    shape: {
      routineId: z.string().min(1).max(INPUT_LIMITS.identifier),
    },
  },
  {
    name: ROUTINE_NO_UPDATE_TOOL,
    description: "Suppress reply if nothing to report (no text; test runs show).",
    shape: { forNextAgent: z.string().optional() },
  },
  {
    name: ROUTINE_REPORT_FAILURE_TOOL,
    description: "Mark routine run failed when a required service/file/server is unavailable.",
    shape: {
      reason: z.string().max(INPUT_LIMITS.routineFailureReason).optional(),
      withdraw: z.boolean().optional(),
    },
  },
  {
    name: AWAIT_EVENT_TOOL,
    description: "Open wait for external work >15m (woken by routine or script event with waitId).",
    shape: awaitEventToolSchema.shape,
  },
  {
    name: CLOSE_WAIT_TOOL,
    description: "Close an open wait when done or impossible.",
    shape: closeWaitToolSchema.shape,
  },
  {
    name: LIST_WAITS_TOOL,
    description: "List open waits for self or agentId. Read-only.",
    shape: listWaitsToolSchema.shape,
  },
  {
    name: START_TASK_TOOL,
    description: "Start standalone task thread (final reply reports here; can't see this chat).",
    shape: startTaskToolSchema.shape,
  },
  {
    name: MESSAGE_TASK_TOOL,
    description: "Message thread (expectsReply:false=FYI).",
    shape: messageTaskToolSchema.shape,
  },
  {
    name: CLOSE_TASK_TOOL,
    description: "Stop and archive your task. Others: archive_threads.",
    shape: closeTaskToolSchema.shape,
  },
  {
    name: ARCHIVE_THREADS_TOOL,
    description: "Archive finished threads by history_search taskIds on request (user approves).",
    shape: archiveThreadsToolSchema.shape,
  },
  ...MEMORY_RECALL_TOOL_DEFINITIONS,
  {
    name: "remember",
    description: "Save memory.",
    shape: {
      text: z.string().min(1).max(INPUT_LIMITS.agentMemoryText),
      memoryId: z.string().optional(),
      inclusion: z.enum(["essential", "searchable"]).optional(),
      site: z.string().max(2048).optional(),
    },
  },
  {
    name: "forget_memory",
    description: "Stage deletion of saved memory by memoryId (commits at turn end).",
    shape: { memoryId: z.string().min(1) },
  },
  {
    name: "ask_user",
    description: "Ask 1–3 questions.",
    shape: {
      questions: z
        .array(
          z.strictObject({
            id: z.string().max(INPUT_LIMITS.identifier).optional(),
            header: z.string().max(INPUT_LIMITS.promptHeader).optional(),
            question: z.string().min(1).max(INPUT_LIMITS.promptQuestion),
            detail: z.string().max(INPUT_LIMITS.promptQuestion).optional(),
            isSecret: z.boolean().optional(),
            options: z
              .array(
                z.looseObject({
                  label: z.string().min(1).max(INPUT_LIMITS.promptOptionLabel),
                  description: z.string().max(INPUT_LIMITS.promptOptionDescription).optional(),
                }),
              )
              .max(INPUT_LIMITS.promptOptions)
              .optional(),
            multiSelect: z.boolean().optional(),
          }),
        )
        .min(1)
        .max(3),
    },
    advertisedSchema: advertisedAskUserSchema,
  },
  {
    name: "acknowledge_request",
    description:
      "When plan card is enabled: show plan card for >1m work and wait (returns start, alternative, cancel, skipped, expired).",
    shape: acknowledgeRequestToolSchema.shape,
  },
  {
    name: "ask_ui",
    description:
      "Show confirm card with optional Markdown preview and 1-4 buttons and wait (id edit_preview for editable draft).",
    shape: askUiToolSchema.shape,
    advertisedSchema: advertisedAskUiToolSchema,
  },
  {
    name: "request_api_key",
    description: "Request an API key/token/password via secure form and wait (list_api_keys first; owner/admin only).",
    shape: requestApiKeyToolSchema.shape,
  },
  {
    name: "send_gmail_draft",
    description: "Send a Gmail draft from create_draft after owner/admin Send approval.",
    shape: sendGmailDraftToolSchema.shape,
  },
  {
    name: "send_outlook_draft",
    description: "Send an Outlook draft from create_draft after owner/admin Send approval.",
    shape: sendOutlookDraftToolSchema.shape,
  },
  {
    name: "save_gmail_attachments",
    description: "Save Gmail thread/message attachments to workspace (<=10 files, 50 MB).",
    shape: saveGmailAttachmentsToolSchema.shape,
  },
  {
    name: "request_location",
    description: "Request user's current location (returns shared, declined, or expired).",
    shape: requestLocationToolSchema.shape,
  },
  {
    name: "read_health",
    description:
      "Read iPhone Apple Health data (user approves; steps, distance, energy, heartRate, sleep, workouts, body, nutrition).",
    shape: readHealthToolSchema.shape,
  },
  {
    name: "write_health",
    description: "Log iPhone Apple Health entries on request (user approves; units match read_health).",
    shape: writeHealthToolSchema.shape,
  },
  {
    name: "list_api_keys",
    description: 'List usable API keys (name, path, source "vault"). Never returns values.',
    shape: {},
  },
  {
    name: "save_api_key",
    description: "Save pasted key/token/password to OpenBot Vault (person chat only; never repeat key).",
    shape: saveApiKeyToolSchema.shape,
  },
  {
    name: "remove_api_key",
    description: "Delete a saved API key on user request.",
    shape: removeApiKeyToolSchema.shape,
  },
  {
    name: "suggest_marketplace_app",
    description: "Show connect/fix card for an external service (unknown id lists apps).",
    shape: {
      app: z.string().min(1).max(63),
    },
  },
  {
    name: "show_setting",
    description: "Find OpenBot features, settings, or setup; call again with id for card (user only).",
    shape: {
      setting: z.string().min(1).max(200),
    },
  },
  {
    name: "send_feedback",
    description:
      "Preview an OpenBot bug/idea in English for public GitHub submission (user approves). For bugs you found, set found_by=agent and verification.",
    shape: {
      kind: z.enum(["bug", "idea"]),
      title: z.string().min(1).max(200),
      text: z.string().min(1).max(1000).describe("Expected vs actual + exact error, or idea."),
      details: z.string().min(1).max(1000).describe("Steps + last working version; idea: problem solved.").optional(),
      type: z.enum(FEATURE_REQUEST_TYPES).optional(),
      area: z.enum(BUG_REPORT_AREAS).optional(),
      severity: z.enum(BUG_REPORT_SEVERITIES).optional(),
      occurrences: z.number().int().positive().describe("Exact count; then omit frequency.").optional(),
      frequency: z.enum(BUG_REPORT_FREQUENCIES).describe("Only if explicit.").optional(),
      regression: z.enum(BUG_REPORT_REGRESSIONS).optional(),
      verification: z
        .enum(["observed", "reproduced", "at_risk", "external", "uncertain"])
        .describe("observed: direct mismatch; reproduced: after safe check; at_risk: crash or possible lost work.")
        .optional(),
      operation: z.string().max(80).describe("Exact failed OpenBot tool name.").optional(),
      found_by: z.enum(FEEDBACK_FINDERS).optional(),
      surface: z.enum(FEEDBACK_SURFACES).optional(),
      same_as: z.number().int().positive().optional(),
    },
  },
  {
    name: "withdraw_feedback",
    description: "Remove a user's sent GitHub feedback report on request (user approves).",
    shape: { issue: z.number().int().min(1) },
  },
  {
    name: "react_to_user_message",
    description: "React with one emoji.",
    shape: { emoji: z.string().min(1).max(64) },
  },
  {
    name: "pin_message",
    description: "Pin or unpin a finished message in chat header (cannot unpin user pins).",
    shape: {
      quote: z.string().min(1).max(500).describe("Exact substring; omit for current user message.").optional(),
      pinned: z.boolean().optional(),
    },
  },
  {
    name: "send_message",
    description: "Message OpenBot agents (optional file paths; pass replyToMessageId when replying).",
    shape: {
      recipientAgentIds: z.array(z.string()).min(1).max(32),
      text: z.string().min(1).max(100_000),
      paths: z.array(z.string()).max(10).optional(),
      replyToMessageId: z.string().nullable().optional(),
      newThreadTitle: z.string().optional(),
      expectsReply: z.boolean().optional(),
    },
  },
];

export const OPENBOT_DYNAMIC_TOOLS = {
  type: "namespace",
  name: "openbot",
  description:
    "Attach files to the current response, keep structured data in the shared SQLite database, and work with persistent OpenBot teammates.",
  tools: OPENBOT_TOOL_DEFINITIONS.map((definition) => ({
    type: "function" as const,
    name: definition.name,
    description: definition.description,
    inputSchema: advertisedJsonSchema(definition.advertisedSchema ?? z.object(definition.shape)),
  })),
} as const;
