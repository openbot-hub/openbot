import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { isProgressBubbleItemId } from "@openbot/contracts/conversation-narration";
import {
  type AgentSummary,
  type BrowserElement,
  type BrowserSnapshot,
  type ConversationMessage,
  DEFAULT_AGENT_DEFAULTS,
} from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { z } from "zod";
import { advertisedJsonSchema } from "../src/backend/agent/advertised-json-schema";
import { runClientBrowserTool } from "../src/backend/agent/client-browser-tools";
import { runUserComputerTool, SHARED_COMPUTERS_CLEARED_NOTE } from "../src/backend/agent/client-computer-tools";
import { runDashboardTool } from "../src/backend/agent/dashboard-tools";
import { deliveryPromptInput, teammatePrompts, teammateProtocolKey } from "../src/backend/agent/delivery-content";
import {
  agentContextUpdate,
  developerInstructionParts,
  isTurnContextBlock,
  localTimeBlock,
  type MemoryContext,
  memoryContextUpdate,
  SHARED_COMPUTERS_START,
  withoutTurnContext,
} from "../src/backend/agent/developer-instructions";
import { finishCheckPrompt } from "../src/backend/agent/finish-check";
import { renderProviderHandoff } from "../src/backend/agent/handoff-history";
import { mcpToolCallResponse } from "../src/backend/agent/mcp-tools";
import { memoryReviewPrompt } from "../src/backend/agent/memory-review-prompt";
import {
  NATURAL_TURN_REMINDER,
  openBotOpeningPersonality,
  openBotPlanRule,
} from "../src/backend/agent/openbot-personality";
import { openBotToolResult } from "../src/backend/agent/openbot-tool-result";
import { withdrawsFailureReport } from "../src/backend/agent/routine-quiet-runs";
import { routineReportCheckPrompt } from "../src/backend/agent/routine-report-check";
import { mayRoutineDoRest, routineRestCheckPrompt } from "../src/backend/agent/routine-rest-check";
import { RunawayRepetitionWatch } from "../src/backend/agent/runaway-repetition";
import { sideQuestionPrompt } from "../src/backend/agent/side-question";
import { skillWriterPrompt } from "../src/backend/agent/skill-learning";
import { stepLabel } from "../src/backend/agent/step-labels";
import { toolInputText, toolTraceDetail } from "../src/backend/agent/thread-items";
import { fastThreadTitle, threadTitlePrompt } from "../src/backend/agent/thread-title";
import {
  BUILTIN_TOOL_CATALOG,
  browserToolsPrimer,
  deferredCallArgumentsError,
  discoverTools,
  resolveDeferredTool,
  visibleDynamicTools,
  withCatalogTools,
  withChannelTools,
} from "../src/backend/agent/tool-catalog";
import { toolGuidance } from "../src/backend/agent/tool-guidance";
import {
  deliveredTurnContextFromParams,
  parseDeliveredTurnContext,
  TurnContext,
} from "../src/backend/agent/turn-context";
import { unclearMessageCheckPrompt } from "../src/backend/agent/unclear-message-check";
import { BrowserDiagnostics } from "../src/backend/browser-diagnostics";
import {
  type DeliveredSnapshotPayload,
  deliverSnapshot,
  elementBody,
  type FullSnapshotPayload,
  MAX_DELIVERED_SNAPSHOT_BYTES,
} from "../src/backend/browser-snapshot-delivery";
import { BROWSER_DYNAMIC_TOOLS, parseBrowserToolCall } from "../src/backend/browser-tools";
import { reminderTurnText } from "../src/backend/follow-ups/review";
import type { DynamicToolNamespace } from "../src/backend/local-mcp-bridge";
import {
  firstToolsListIds,
  hasFirstToolsListId,
  MAX_CLAUDE_RESULT_FILE_BYTES,
  MCP_RESULT_BYTES,
  MCP_RESULT_PAGE_TOOL,
  McpResultPages,
  withBoundedInitialize,
  withBoundedTools,
} from "../src/backend/mcp-result-pages";
import { boundPlacesResult } from "../src/backend/messaging/messaging-threads";
import { MISSING_KEY_FOLDER_RULE } from "../src/backend/missing-key-folder-rule";
import type { DynamicToolCallParams } from "../src/backend/protocol";
import { routineScheduleZodSchema } from "../src/backend/routine-tool-schema";
import { handleWorkflowTool, prioritizeRunSteps } from "../src/backend/workflows/workflow-tools";

type CheckCase = {
  name: string;
  run: () => void | Promise<void>;
};

const BASE_AGENT: AgentSummary = {
  id: "agent-1",
  name: "Mina",
  title: "Operations",
  description: "Handles daily checks.",
  notifications: false,
  provider: "claude",
  model: "claude-sonnet-4-6",
  reasoningEffort: "medium",
  threadId: null,
  workspacePath: "/workspaces/alpha",
  preview: "",
  updatedAt: null,
  avatarSeed: "mina",
  avatarHue: null,
  avatarUrl: null,
  computerUse: true,
};

function requireJsonObject(value: unknown): DynamicRecord {
  if (!isDynamicRecord(value)) throw new Error("Expected a JSON object.");
  return value;
}

function sampleMemories(): MemoryContext {
  return {
    memories: [
      {
        id: "mem-1",
        text: "The user prefers concise bullet-point reports with exact timestamps in Europe/Warsaw timezone.",
        origin: "manual",
      },
      {
        id: "mem-2",
        text: "Primary deployment staging cluster is eu-central-1 and requires smoke verification before release.",
        origin: "automatic",
      },
      {
        id: "mem-3",
        text: "Weekly engineering sync happens every Tuesday at 10:00 local time with the platform leads.",
        origin: "manual",
      },
      {
        id: "mem-4",
        text: "Always format currency figures with two decimal places and ISO currency codes.",
        origin: "automatic",
      },
    ],
    storedCount: 4,
    limit: 500,
  };
}

function toolCallParams(tool: string, args: unknown): DynamicToolCallParams {
  return {
    threadId: "thread-1",
    turnId: "turn-1",
    callId: "call-1",
    namespace: "openbot",
    tool,
    arguments: args,
  };
}

function browserElement(overrides: Partial<BrowserElement> & Pick<BrowserElement, "ref" | "name">): BrowserElement {
  return {
    role: "button",
    description: "",
    tag: "button",
    value: null,
    states: [],
    disabled: false,
    bounds: { x: 10, y: 20, width: 100, height: 32 },
    frame: null,
    ...overrides,
  };
}

function browserSnapshot(overrides: Partial<BrowserSnapshot> = {}): BrowserSnapshot {
  return {
    tabId: "tab-1",
    revision: 1,
    title: "Checkout",
    url: "https://shop.example.com/checkout",
    loading: false,
    viewport: {
      mode: "custom",
      width: 1280,
      height: 800,
      deviceScaleFactor: 2,
      preset: "desktop",
    },
    text: "Review order and pay.",
    elements: [],
    truncated: false,
    focus: null,
    diagnostics: [],
    actions: [],
    ...overrides,
  };
}

function requireFullSnapshot(payload: DeliveredSnapshotPayload): FullSnapshotPayload {
  if (!("elements" in payload)) throw new Error("Expected a full snapshot payload.");
  return payload;
}

function dynamicToolNamespaces(provider: "hermes" | "grok"): DynamicToolNamespace[] {
  return visibleDynamicTools(provider).map((namespace) => ({
    ...namespace,
    tools: namespace.tools.map((tool) => ({
      ...tool,
      inputSchema: { ...tool.inputSchema, type: "object" as const },
    })),
  }));
}

function historyMessage(
  id: string,
  author: "user" | "assistant",
  text: string,
  createdAt: string,
): ConversationMessage {
  return {
    id,
    author,
    text,
    createdAt,
    status: "completed",
  };
}

const CASES: readonly CheckCase[] = [
  {
    name: "advertisedJsonSchema merges routineScheduleZodSchema into a single object schema with a kind enum",
    run: () => {
      const schema = advertisedJsonSchema(routineScheduleZodSchema);
      assert.equal(schema.type, "object");
      assert.equal(schema.oneOf, undefined);
      assert.equal(schema.anyOf, undefined);
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual(schema.required, ["kind"]);
      const properties = requireJsonObject(schema.properties);
      assert.deepEqual(properties.kind, {
        type: "string",
        enum: ["hourly", "daily", "weekdays", "weekly", "monthly", "interval", "advanced", "custom", "once"],
      });
      const days = requireJsonObject(properties.days);
      assert.equal(days.type, "object");
      assert.equal(days.oneOf, undefined);
      assert.equal(days.anyOf, undefined);
    },
  },
  {
    name: "advertisedJsonSchema merges discriminated object unions even when branches have descriptions",
    run: () => {
      const union = z.discriminatedUnion("kind", [
        z
          .object({
            kind: z.literal("alpha"),
            sharedId: z.string(),
            alphaValue: z.string(),
          })
          .strict()
          .describe("Alpha branch."),
        z
          .object({
            kind: z.literal("beta"),
            sharedId: z.string(),
            betaValue: z.number(),
          })
          .strict()
          .describe("Beta branch."),
        z
          .object({
            kind: z.literal("gamma"),
            sharedId: z.string(),
            gammaFlag: z.boolean(),
          })
          .strict()
          .describe("Gamma branch."),
      ]);

      const schema = advertisedJsonSchema(union);
      assert.equal(schema.type, "object");
      assert.equal(schema.oneOf, undefined);
      assert.equal(schema.anyOf, undefined);
      assert.equal(schema.additionalProperties, false);
      assert.deepEqual(schema.required, ["kind", "sharedId"]);
      const properties = requireJsonObject(schema.properties);
      assert.deepEqual(properties.kind, { type: "string", enum: ["alpha", "beta", "gamma"] });
      assert.deepEqual(properties.sharedId, { type: "string" });
      assert.deepEqual(properties.alphaValue, { type: "string" });
      assert.deepEqual(properties.betaValue, { type: "number" });
      assert.deepEqual(properties.gammaFlag, { type: "boolean" });
    },
  },
  {
    name: "advertisedJsonSchema keeps unrestricted additionalProperties only on objects with no declared fields, and strips MAX_SAFE_INTEGER / MIN_SAFE_INTEGER bounds",
    run: () => {
      const input = z.looseObject({
        count: z.number().int(),
        tagged: z.number().meta({
          upperBound: Number.MAX_SAFE_INTEGER,
          lowerBound: Number.MIN_SAFE_INTEGER,
          default: Number.MAX_SAFE_INTEGER,
        }),
        freeform: z.object({}).meta({ additionalProperties: {} }),
        strictChild: z.strictObject({ key: z.string() }),
        typedMap: z.record(z.string(), z.string()),
      });

      const schema = advertisedJsonSchema(input);
      assert.equal(schema.additionalProperties, undefined);
      const properties = requireJsonObject(schema.properties);
      const count = requireJsonObject(properties.count);
      assert.equal(count.minimum, undefined);
      assert.equal(count.maximum, undefined);
      const tagged = requireJsonObject(properties.tagged);
      assert.equal(tagged.upperBound, undefined);
      assert.equal(tagged.lowerBound, undefined);
      assert.equal(tagged.default, Number.MAX_SAFE_INTEGER);
      const freeform = requireJsonObject(properties.freeform);
      assert.equal(freeform.additionalProperties, true);
      const strictChild = requireJsonObject(properties.strictChild);
      assert.equal(strictChild.additionalProperties, false);
      const typedMap = requireJsonObject(properties.typedMap);
      assert.deepEqual(typedMap.additionalProperties, { type: "string" });
    },
  },
  {
    name: "advertisedJsonSchema keeps the required intersection across branches and drops additionalProperties when any branch is not strict",
    run: () => {
      const strictUnion = z.discriminatedUnion("mode", [
        z.strictObject({
          mode: z.literal("first"),
          common: z.string(),
          sharedOptional: z.string().optional(),
          onlyInTwo: z.string(),
        }),
        z.strictObject({
          mode: z.literal("second"),
          common: z.string(),
          onlyInTwo: z.string(),
          secondOnly: z.number(),
        }),
        z.strictObject({
          mode: z.literal("third"),
          common: z.string(),
          thirdOnly: z.boolean(),
        }),
      ]);

      const strictSchema = advertisedJsonSchema(strictUnion);
      assert.equal(strictSchema.type, "object");
      assert.deepEqual(strictSchema.required, ["mode", "common"]);
      assert.equal(strictSchema.additionalProperties, false);

      const mixedUnion = z.discriminatedUnion("mode", [
        z.strictObject({
          mode: z.literal("strict"),
          common: z.string(),
          extraA: z.string(),
        }),
        z.looseObject({
          mode: z.literal("loose"),
          common: z.string(),
          extraB: z.number(),
        }),
        z.strictObject({
          mode: z.literal("another"),
          common: z.string(),
          extraC: z.boolean(),
        }),
      ]);

      const mixedSchema = advertisedJsonSchema(mixedUnion);
      assert.equal(mixedSchema.type, "object");
      assert.deepEqual(mixedSchema.required, ["mode", "common"]);
      assert.equal(mixedSchema.additionalProperties, undefined);
    },
  },
  {
    name: "TurnContext emits NATURAL_TURN_REMINDER on every non-command turn and omits it on commands",
    run: () => {
      const context = new TurnContext();
      const threadId = "thread-style";

      context.set(threadId, { turnStyleReminder: true }, false);

      assert.ok(context.take(threadId, {}).includes(NATURAL_TURN_REMINDER));
      assert.ok(context.take(threadId, {}).includes(NATURAL_TURN_REMINDER));
      assert.equal(context.take(threadId, {}, true).includes(NATURAL_TURN_REMINDER), false);

      context.resend(threadId);
      assert.ok(context.take(threadId, {}).includes(NATURAL_TURN_REMINDER));

      context.noteCompaction(threadId);
      assert.ok(context.take(threadId, {}).includes(NATURAL_TURN_REMINDER));

      context.set(threadId, {}, false);
      assert.equal(context.take(threadId, {}).includes(NATURAL_TURN_REMINDER), false);
    },
  },
  {
    name: "TurnContext tracks openBotSharedComputers across unchanged turns, changes, clears, resend, and noteCompaction",
    run: () => {
      const context = new TurnContext();
      const threadId = "thread-shared-computers";
      const computerA = `${SHARED_COMPUTERS_START}\nWorkstation A\n</openbot_shared_computers>`;
      const computerB = `${SHARED_COMPUTERS_START}\nWorkstation B\n</openbot_shared_computers>`;

      assert.deepEqual(context.take(threadId, { openBotSharedComputers: computerA }), [computerA]);
      assert.deepEqual(context.take(threadId, { openBotSharedComputers: computerA }), []);
      assert.deepEqual(context.take(threadId, { openBotSharedComputers: computerB }), [computerB]);

      assert.deepEqual(context.take(threadId, { openBotSharedComputers: "" }), [SHARED_COMPUTERS_CLEARED_NOTE]);
      assert.deepEqual(context.take(threadId, { openBotSharedComputers: "" }), []);
      assert.deepEqual(context.take(threadId, { openBotSharedComputers: computerB }), [computerB]);

      context.resend(threadId);
      assert.deepEqual(context.take(threadId, { openBotSharedComputers: computerB }), [computerB]);
      assert.deepEqual(context.take(threadId, { openBotSharedComputers: computerB }), []);

      context.noteCompaction(threadId);
      assert.ok(context.take(threadId, { openBotSharedComputers: computerB }).includes(computerB));
      assert.deepEqual(context.take(threadId, { openBotSharedComputers: computerB }), []);
    },
  },
  {
    name: "TurnContext gives the latest instruction file after a compaction and does not send it again in the next turn",
    run: () => {
      const context = new TurnContext();
      const threadId = "thread-instructions";
      const before = { fileName: "AGENTS.md", text: "Old rule", truncated: false } as const;
      const after = { ...before, text: "New rule" };
      context.set(threadId, { instructionsFile: before }, false);
      context.take(threadId, {});

      const restored = context.restoreAfterCompaction(threadId, after);
      assert.ok(restored.includes("New rule"));
      assert.equal(restored.includes("Old rule"), false);
      context.noteCompaction(threadId);
      context.set(threadId, { instructionsFile: after }, true);
      assert.equal(context.take(threadId, {}).join("\n").includes("New rule"), false);

      context.restoreAfterCompaction(threadId, before);
      assert.ok(context.take(threadId, {}).join("\n").includes("New rule"));

      assert.match(context.restoreAfterCompaction(threadId, null), /Its earlier text no longer applies/);
      assert.equal(context.restoreAfterCompaction(threadId, null).includes("openbot_agent_instructions"), false);
    },
  },
  {
    name: "memoryContextUpdate returns null when delivered is non-null and essential memories are unchanged even if storedCount increases",
    run: () => {
      const delivered = sampleMemories();
      const current: MemoryContext = {
        ...delivered,
        memories: delivered.memories.map((memory) => ({ ...memory })),
        storedCount: delivered.storedCount + 12,
      };

      assert.equal(memoryContextUpdate(delivered, current), null);
    },
  },
  {
    name: "memoryContextUpdate returns <openbot_saved_memories_update> when an essential memory is added, edited, or removed",
    run: () => {
      const delivered = sampleMemories();

      const added = memoryContextUpdate(delivered, {
        ...delivered,
        storedCount: 5,
        memories: [...delivered.memories, { id: "mem-5", text: "Send release notes in plain text.", origin: "manual" }],
      });
      assert.ok(added !== null);
      assert.equal(added.startsWith("<openbot_saved_memories_update>\n"), true);
      assert.ok(added.includes("mem-5"));
      assert.ok(added.includes("Send release notes in plain text."));
      assert.equal(added.endsWith("</openbot_saved_memories_update>"), true);

      const edited = memoryContextUpdate(delivered, {
        ...delivered,
        memories: delivered.memories.map((memory) =>
          memory.id === "mem-2" ? { ...memory, text: "Primary staging cluster moved to eu-west-1." } : memory,
        ),
      });
      assert.ok(edited !== null);
      assert.equal(edited.startsWith("<openbot_saved_memories_update>\n"), true);
      assert.ok(edited.includes("Primary staging cluster moved to eu-west-1."));
      assert.equal(edited.endsWith("</openbot_saved_memories_update>"), true);

      const removed = memoryContextUpdate(delivered, {
        ...delivered,
        storedCount: 3,
        memories: delivered.memories.filter((memory) => memory.id !== "mem-3"),
      });
      assert.ok(removed !== null);
      assert.equal(removed.startsWith("<openbot_saved_memories_update>\n"), true);
      assert.ok(removed.includes('No longer essential: ["mem-3"]'));
      assert.equal(removed.endsWith("</openbot_saved_memories_update>"), true);
    },
  },
  {
    name: "isTurnContextBlock returns true for OpenBot turn context blocks and false for normal user text",
    run: () => {
      const sharedComputers = `${SHARED_COMPUTERS_START}\nMac Studio\n</openbot_shared_computers>`;
      const localTime = localTimeBlock("2026-12-28 14:30");
      const agentContext = agentContextUpdate(undefined, "Workspace: /work") ?? "";
      const savedMemories = memoryContextUpdate(null, sampleMemories()) ?? "";

      assert.equal(isTurnContextBlock(sharedComputers), true);
      assert.equal(isTurnContextBlock(localTime), true);
      assert.equal(isTurnContextBlock(NATURAL_TURN_REMINDER), true);
      assert.equal(isTurnContextBlock(agentContext), true);
      assert.equal(isTurnContextBlock(savedMemories), true);

      assert.equal(isTurnContextBlock("Please summarize the open pull requests."), false);
      assert.equal(isTurnContextBlock("Can you explain <openbot_local_time> in plain English?"), false);
      assert.equal(isTurnContextBlock("<openbot_shared_computers> inline text without newline"), false);
    },
  },
  {
    name: "developerInstructionParts keeps instructions byte-identical while updating agentContext when mutable agent fields change",
    run: () => {
      const baseOptions = {
        agentContextInTurns: true,
        platform: "darwin" as const,
        folders: ["/data/a"],
        workspaceSkills: ["deploy-check"],
        computerUseNotReady: false,
        reactionsRefused: false,
      };
      const baseline = developerInstructionParts(
        BASE_AGENT,
        "/shared",
        [],
        "/automation",
        DEFAULT_AGENT_DEFAULTS,
        baseOptions,
      );

      const variants = [
        developerInstructionParts(
          { ...BASE_AGENT, workspacePath: "/workspaces/beta" },
          "/shared",
          [],
          "/automation",
          DEFAULT_AGENT_DEFAULTS,
          baseOptions,
        ),
        developerInstructionParts(BASE_AGENT, "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, {
          ...baseOptions,
          workspaceSkills: ["deploy-check", "triage-alerts"],
        }),
        developerInstructionParts(BASE_AGENT, "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, {
          ...baseOptions,
          folders: ["/data/a", "/data/b"],
        }),
        developerInstructionParts(BASE_AGENT, "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, {
          ...baseOptions,
          computerUseNotReady: true,
        }),
        developerInstructionParts(BASE_AGENT, "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, {
          ...baseOptions,
          reactionsRefused: true,
        }),
        developerInstructionParts(
          { ...BASE_AGENT, title: "Incident Commander" },
          "/shared",
          [],
          "/automation",
          DEFAULT_AGENT_DEFAULTS,
          baseOptions,
        ),
      ];

      const baselineContext = baseline.agentContext.join("\n");
      for (const variant of variants) {
        assert.equal(variant.instructions, baseline.instructions);
        assert.notEqual(variant.agentContext.join("\n"), baselineContext);
      }
    },
  },
  {
    name: "discoverTools and resolveDeferredTool rank expected tools first and hide legacy openbot_browser.act from search while keeping it resolvable",
    run: () => {
      const createRoutine = discoverTools(toolCallParams("tool_search", { query: "create routine" }), "claude");
      assert.equal(createRoutine.tools[0]?.name, "openbot.create_routine");
      assert.notEqual(createRoutine.tools[0]?.name, "openbot.channel_create_routine");

      const onePassword = discoverTools(toolCallParams("tool_search", { query: "1Password" }), "claude");
      assert.equal(
        onePassword.tools.some((tool) => tool.name === "openbot_browser.list_logins"),
        true,
      );

      const browserOpen = discoverTools(toolCallParams("tool_search", { query: "browser open" }), "claude");
      assert.equal(browserOpen.tools[0]?.name, "openbot_browser.open");

      for (const query of ["openbot_browser.act", "act", "legacy compatibility"]) {
        const search = discoverTools(toolCallParams("tool_search", { query, limit: 10 }), "claude");
        assert.equal(
          search.tools.some((tool) => tool.name === "openbot_browser.act"),
          false,
        );
      }

      const resolved = resolveDeferredTool(
        toolCallParams("tool_call", {
          name: "openbot_browser.act",
          arguments: { tabId: "tab-1", revision: 2, action: { type: "reload" } },
        }),
        "claude",
      );
      assert.ok(resolved !== null);
      assert.equal(resolved.namespace, "openbot_browser");
      assert.equal(resolved.tool, "act");
    },
  },
  {
    name: "parseBrowserToolCall validates full ref and css targets on fill_card, submit_secret, and drag despite compacted advertised schemas",
    run: () => {
      const browserTools = BROWSER_DYNAMIC_TOOLS[0]?.tools ?? [];
      for (const name of ["fill_card", "submit_secret", "drag"]) {
        const tool = browserTools.find((entry) => entry.name === name);
        assert.notEqual(tool, undefined);
        const serialized = JSON.stringify(tool?.inputSchema);
        assert.equal(serialized.includes('"anyOf"'), false);
        assert.equal(serialized.includes('"selector"'), true);
        assert.equal(serialized.includes('"nth"'), true);
      }

      const fillCardRef = parseBrowserToolCall("fill_card", {
        tabId: "tab-1",
        cardId: "card-1",
        targets: {
          number: { kind: "ref", ref: "2:main:11", revision: 2 },
          securityCode: { kind: "ref", ref: "2:main:12", revision: 2 },
        },
      });
      assert.equal(fillCardRef.tool, "fill_card");

      const fillCardCss = parseBrowserToolCall("fill_card", {
        tabId: "tab-1",
        cardId: "card-1",
        targets: {
          number: { kind: "css", selector: "input[name=cardnumber]" },
          expiry: { kind: "css", selector: "input[name=exp-date]" },
        },
      });
      assert.equal(fillCardCss.tool, "fill_card");

      const submitSecretRef = parseBrowserToolCall("submit_secret", {
        tabId: "tab-1",
        method: "password",
        targets: [{ kind: "ref", ref: "3:main:4", revision: 3 }],
        submission: "click",
        submitTarget: { kind: "ref", ref: "3:main:5", revision: 3 },
      });
      assert.equal(submitSecretRef.tool, "submit_secret");

      const submitSecretCss = parseBrowserToolCall("submit_secret", {
        tabId: "tab-1",
        method: "otp",
        targets: [{ kind: "css", selector: "input[autocomplete=one-time-code]" }],
        submission: "click",
        submitTarget: { kind: "css", selector: "button[type=submit]" },
      });
      assert.equal(submitSecretCss.tool, "submit_secret");

      const dragRef = parseBrowserToolCall("drag", {
        tabId: "tab-1",
        source: { kind: "ref", ref: "4:main:1", revision: 4 },
        target: { kind: "ref", ref: "4:main:2", revision: 4 },
      });
      assert.equal(dragRef.tool, "drag");

      const dragCss = parseBrowserToolCall("drag", {
        tabId: "tab-1",
        source: { kind: "css", selector: ".card[data-id='a']" },
        target: { kind: "css", selector: ".column[data-id='done']" },
      });
      assert.equal(dragCss.tool, "drag");

      assert.throws(() =>
        parseBrowserToolCall("fill_card", {
          tabId: "tab-1",
          cardId: "card-1",
          targets: { number: { kind: "css" } },
        }),
      );
      assert.throws(() =>
        parseBrowserToolCall("submit_secret", {
          tabId: "tab-1",
          method: "password",
          targets: [{ kind: "ref", ref: "not-a-valid-ref", revision: 1 }],
          submission: "enter",
        }),
      );
      assert.throws(() =>
        parseBrowserToolCall("drag", {
          tabId: "tab-1",
          source: { kind: "css", selector: ".a" },
          target: { kind: "css" },
        }),
      );
    },
  },
  {
    name: "toolGuidance documents routine sign-in handling on request_takeover",
    run: () => {
      const guidance = toolGuidance("openbot_browser", "request_takeover").join("\n");
      assert.ok(guidance.includes("report a sign-in that needs the user, not a takeover"));
    },
  },
  {
    name: "catalog tool adapters keep Hermes withCatalogTools free of duplicated toolGuidance essays and restrict Grok withChannelTools",
    run: () => {
      const hermesNamespaces = withCatalogTools(dynamicToolNamespaces("hermes"), "hermes");
      const openbotNamespace = hermesNamespaces.find((namespace) => namespace.name === "openbot");
      const browserNamespace = hermesNamespaces.find((namespace) => namespace.name === "openbot_browser");
      assert.notEqual(openbotNamespace, undefined);
      assert.notEqual(browserNamespace, undefined);
      assert.equal(
        openbotNamespace?.tools.some((tool) => tool.name === "tool_search"),
        false,
      );
      assert.equal(
        openbotNamespace?.tools.some((tool) => tool.name === "tool_describe"),
        true,
      );

      const catalogByName = new Map(BUILTIN_TOOL_CATALOG.map((entry) => [entry.name, entry]));
      for (const namespace of hermesNamespaces) {
        for (const tool of namespace.tools) {
          const qualified = `${namespace.name}.${tool.name}`;
          const catalogEntry = catalogByName.get(qualified);
          if (!catalogEntry) continue;
          assert.equal(
            tool.description,
            qualified === "openbot.list_api_keys"
              ? `${catalogEntry.description} ${MISSING_KEY_FOLDER_RULE}`
              : catalogEntry.description,
          );
          for (const essay of toolGuidance(namespace.name, tool.name)) {
            assert.equal(tool.description.includes(essay), false);
          }
        }
      }

      const grokBase = dynamicToolNamespaces("grok");
      const grokWithChannel = withChannelTools(grokBase);
      const baseOpenbotNames = new Set(
        grokBase.find((namespace) => namespace.name === "openbot")?.tools.map((tool) => tool.name) ?? [],
      );
      const addedOpenbotNames = (
        grokWithChannel.find((namespace) => namespace.name === "openbot")?.tools.map((tool) => tool.name) ?? []
      ).filter((name) => !baseOpenbotNames.has(name));
      assert.deepEqual(addedOpenbotNames.sort(), ["channel_reply", "channel_result"]);

      const baseBrowserNames =
        grokBase.find((namespace) => namespace.name === "openbot_browser")?.tools.map((tool) => tool.name) ?? [];
      const nextBrowserNames =
        grokWithChannel.find((namespace) => namespace.name === "openbot_browser")?.tools.map((tool) => tool.name) ?? [];
      assert.deepEqual(nextBrowserNames, baseBrowserNames);
    },
  },
  {
    name: "TurnContext command resets shared computers and withoutTurnContext strips shared/lost blocks",
    run: () => {
      const turnContext = new TurnContext();
      const computersNote = `${SHARED_COMPUTERS_START}\n"MacBook" (macOS, id comp-1)\n</openbot_shared_computers>`;
      assert.deepEqual(turnContext.take("thread-cmd", { openBotSharedComputers: computersNote }), [computersNote]);
      assert.deepEqual(turnContext.take("thread-cmd", { openBotSharedComputers: computersNote }), []);
      assert.deepEqual(turnContext.take("thread-cmd", { openBotSharedComputers: computersNote }, true), []);
      assert.deepEqual(turnContext.take("thread-cmd", { openBotSharedComputers: computersNote }), [computersNote]);

      const prefixed = `${computersNote}\n\n<openbot_lost_background_work>\nStopped job.\n</openbot_lost_background_work>\n\nHello user`;
      assert.equal(withoutTurnContext(prefixed), "Hello user");
    },
  },
  {
    name: "RunawayRepetitionWatch catches periodic repetition around 4,000 chars and ignores varied text",
    run: () => {
      const watch = new RunawayRepetitionWatch();
      const unit = "Checking the status of the deployment pipeline before proceeding to step two.\n";
      let fed = 0;
      let triggeredAt: number | null = null;
      for (let index = 0; index < 300; index++) {
        fed += unit.length;
        if (watch.feed(unit)) {
          triggeredAt = fed;
          break;
        }
      }
      assert.ok(triggeredAt !== null);
      assert.ok(triggeredAt >= 4_000);
      assert.ok(triggeredAt < 6_000);

      const variedWatch = new RunawayRepetitionWatch();
      for (let index = 0; index < 120; index++) {
        const line = `Unique report entry #${index} with hash ${(index * 2654435761) >>> 0} and status ok.\n`;
        assert.equal(variedWatch.feed(line), false);
      }
    },
  },
  {
    name: "finishCheckPrompt summarizes compacted browser snapshots",
    run: () => {
      const snapshot = deliverSnapshot(
        browserSnapshot({
          tabId: "tab-fc",
          title: "Order Receipt",
          url: "https://example.test/receipt",
          text: "Total paid: 42 EUR",
          elements: [],
          diagnostics: [],
        }),
        undefined,
        { threadId: "t1", turnId: "u1", full: true },
        1,
        () => true,
      );
      assert.equal(snapshot.payload.loading, false);

      const prompt = finishCheckPrompt({
        request: ["Check the receipt total."],
        context: [],
        steps: [
          {
            id: "step-1",
            kind: "tool",
            toolName: "openbot_browser.read_page",
            tool: "openbot_browser.read_page",
            result: JSON.stringify(snapshot.payload),
            startedAt: "2026-12-28T10:00:00.000Z",
            endedAt: "2026-12-28T10:00:01.000Z",
          },
        ],
        plan: null,
        answer: "The receipt total is 42 EUR.",
        continuations: 0,
      });

      assert.ok(prompt.includes("Order Receipt"));
      assert.ok(prompt.includes("Total paid: 42 EUR"));
    },
  },
  {
    name: "finishCheckPrompt and the instructions have the exact restart steps only when a person must restart",
    run: () => {
      const input = {
        request: ["Change your model."],
        context: [],
        steps: [],
        plan: null,
        answer: "Done.",
        continuations: 0,
      };
      const instructions = (options: { computerUseNotReady: boolean; computerUseRestartSteps: string | null }) => {
        const parts = developerInstructionParts(
          BASE_AGENT,
          "/shared",
          [],
          "/automation",
          DEFAULT_AGENT_DEFAULTS,
          options,
        );
        return [parts.instructions, ...parts.agentContext].join("\n");
      };
      const without = finishCheckPrompt(input).split("\n");
      for (const key of ["status.computerUse.restartServer", "status.computerUse.restartApp"] as const) {
        const steps = sourceText(key);
        assert.ok(steps.includes(". In OpenBot on this Mac, "));
        const added = finishCheckPrompt({ ...input, computerUseRestartSteps: steps })
          .split("\n")
          .filter((line) => !without.includes(line));
        assert.equal(added.length, 3);
        assert.ok(added[0]?.includes(steps));
        assert.ok(added[1]?.includes("When no such part is open, ignore these steps"));
        assert.ok(added[2]?.includes('starts with "In OpenBot on this Mac"'));
        assert.ok(instructions({ computerUseNotReady: true, computerUseRestartSteps: steps }).includes(steps));
        assert.ok(!instructions({ computerUseNotReady: false, computerUseRestartSteps: steps }).includes(steps));
      }
      assert.ok(
        instructions({ computerUseNotReady: true, computerUseRestartSteps: null }).includes("it is not ready on this"),
      );
    },
  },
  {
    name: "developerInstructionParts tells agents to discuss ideas first and clarify open-ended tasks before acting",
    run: () => {
      const claudeInstructions = developerInstructionParts(
        { ...BASE_AGENT, provider: "claude" },
        "/shared",
        [],
        "/automation",
        DEFAULT_AGENT_DEFAULTS,
        { platform: "linux" },
      ).instructions;
      const codexInstructions = developerInstructionParts(
        { ...BASE_AGENT, provider: "codex" },
        "/shared",
        [],
        "/automation",
        DEFAULT_AGENT_DEFAULTS,
        { platform: "linux" },
      ).instructions;

      for (const [instructions, askTool] of [
        [claudeInstructions, "AskUserQuestion"],
        [codexInstructions, "openbot.ask_user"],
      ] as const) {
        assert.ok(
          instructions.includes("Discuss ideas first; do not draft or open openbot.ask_ui cards until asked to act."),
        );
        assert.ok(instructions.includes(`ask via ${askTool} to align on goals/direction before starting.`));
        assert.ok(instructions.includes("Act with smart defaults on clear reversible steps."));
        assert.ok(
          instructions.includes(
            "Schedule agent work only via OpenBot routines (create_routine/create_webhook_routine/update_routine), never provider cron/loop; you may configure native schedules on servers or external systems (cron, systemd, etc.) when explicitly requested.",
          ),
        );
      }

      const agentsLead = openBotOpeningPersonality("natural", "AGENTS.md", "Mina", "Editor");
      assert.ok(agentsLead.includes("Profile and AGENTS.md/CLAUDE.md override these defaults:"));
      assert.equal(agentsLead.match(/AGENTS\.md/g)?.length, 1);
      assert.ok(agentsLead.includes("Quick question, quick answer."));
      assert.ok(agentsLead.includes("Requested content in full."));
      assert.ok(agentsLead.includes("after findings or each phase, then wrap up without recapping."));
      assert.ok(NATURAL_TURN_REMINDER.includes("after findings or each phase, then wrap up without recapping"));
      assert.equal(openBotPlanRule("natural").includes("not prose"), false);
      assert.ok(openBotPlanRule("classic").includes("not prose"));
      assert.equal(isProgressBubbleItemId("turn-1:assistant", "antigravity"), true);
      assert.equal(isProgressBubbleItemId("turn-1:assistant:2", "antigravity"), true);
      assert.equal(isProgressBubbleItemId("turn-1:thought", "antigravity"), false);
      assert.equal(isProgressBubbleItemId("turn-1:thought:1", "antigravity"), false);
      assert.equal(isProgressBubbleItemId("turn-1:assistant:2", "grok"), false);
      assert.equal(isProgressBubbleItemId("turn-1:assistant:2", "opencode"), false);

      const claudeLead = openBotOpeningPersonality("natural", "CLAUDE.md", "Mina", "Editor");
      assert.ok(claudeLead.includes("Profile and CLAUDE.md/AGENTS.md override these defaults:"));
      assert.equal(claudeLead.match(/CLAUDE\.md/g)?.length, 1);

      const ideaCheckPrompt = finishCheckPrompt({
        request: ["I am thinking about running one new creative test campaign each day."],
        context: [],
        steps: [],
        plan: null,
        answer: "Let us talk through the budget and goal before we create a draft campaign.",
        continuations: 0,
      });
      assert.ok(
        ideaCheckPrompt.includes("Questions, ideas, chat messages, or opinion requests are done once answered."),
      );
      assert.ok(ideaCheckPrompt.includes("missing goal or direction on open-ended work"));
    },
  },
  {
    name: "mcpToolCallResponse caps single MCP text items at 32,000 chars and aggregate multi-item responses at 40,000 chars",
    run: () => {
      const singleRaw = `HEAD_MARKER_${"a".repeat(80_000)}_TAIL_MARKER`;
      const single = mcpToolCallResponse({
        content: [{ type: "text", text: singleRaw }],
      });
      assert.equal(single.success, true);
      assert.equal(single.contentItems.length, 1);
      const singleText = single.contentItems[0]?.type === "inputText" ? single.contentItems[0].text : "";
      assert.ok(singleText.length <= 32_000);
      assert.ok(singleText.includes("HEAD_MARKER_"));
      assert.ok(singleText.includes("_TAIL_MARKER"));
      assert.ok(singleText.includes("...[truncated "));

      const multi = mcpToolCallResponse({
        content: [
          { type: "text", text: `ITEM1_${"b".repeat(45_000)}` },
          { type: "text", text: `ITEM2_${"c".repeat(45_000)}` },
          { type: "text", text: `ITEM3_${"d".repeat(45_000)}` },
          { type: "text", text: `ITEM4_${"e".repeat(45_000)}` },
        ],
      });
      assert.equal(multi.success, true);
      const totalLength = multi.contentItems.reduce(
        (sum, item) => sum + (item.type === "inputText" ? item.text.length : 0),
        0,
      );
      assert.ok(totalLength <= 40_000);
      const joined = multi.contentItems
        .filter((item): item is { type: "inputText"; text: string } => item.type === "inputText")
        .map((item) => item.text)
        .join("\n");
      assert.ok(joined.includes("remaining content items"));
    },
  },
  {
    name: "openBotToolResult preserves valid JSON for large payloads",
    run: () => {
      const small = openBotToolResult({ ok: true, count: 3 });
      assert.equal(small.success, true);
      assert.equal(small.contentItems[0]?.text, '{"ok":true,"count":3}');

      const largeBody = "z".repeat(160_000);
      const large = openBotToolResult({
        lead: "START_PAYLOAD",
        body: largeBody,
        tail: "END_PAYLOAD",
      });
      assert.equal(large.success, true);
      const parsed = JSON.parse(large.contentItems[0]?.text ?? "{}");
      assert.ok(isDynamicRecord(parsed));
      assert.equal(parsed.lead, "START_PAYLOAD");
      assert.equal(parsed.body, largeBody);
      assert.equal(parsed.tail, "END_PAYLOAD");
    },
  },
  {
    name: "deliverSnapshot omits main-frame annotations, strips default-false states, preserves top-level fields, keeps viewport, and enforces 32 KB ceiling",
    run: () => {
      const compact = requireFullSnapshot(
        deliverSnapshot(
          browserSnapshot({
            elements: [
              browserElement({
                ref: "1:main:1",
                name: "Pay now",
                states: ["disabled:false", "focused:false", "readonly:false", "required:false", "checked:true"],
                frame: { id: "main", url: "https://shop.example.com/checkout" },
              }),
              browserElement({
                ref: "1:frame-2:5",
                name: "Card number",
                role: "textbox",
                tag: "input",
                states: ["disabled:false", "required:true"],
                frame: { id: "frame-2", url: "https://js.stripe.com/v3/elements-inner-card" },
              }),
            ],
          }),
          undefined,
          { threadId: "t1", turnId: "u1", full: true },
          1,
          () => true,
        ).payload,
      );

      assert.deepEqual(compact.viewport, {
        mode: "custom",
        width: 1280,
        height: 800,
        deviceScaleFactor: 2,
        preset: "desktop",
      });
      assert.equal(compact.loading, false);
      assert.equal("truncated" in compact, false);
      assert.equal("focus" in compact, false);
      assert.equal("diagnostics" in compact, false);
      assert.equal("actions" in compact, false);

      const [mainLine, subframeLine] = compact.elements;
      assert.ok(mainLine !== undefined);
      assert.equal(mainLine.includes("frame="), false);
      assert.equal(mainLine.includes("frameUrl="), false);
      assert.equal(mainLine.includes("disabled:false"), false);
      assert.equal(mainLine.includes("focused:false"), false);
      assert.equal(mainLine.includes("readonly:false"), false);
      assert.equal(mainLine.includes("required:false"), false);
      assert.ok(mainLine.includes("checked:true"));

      assert.ok(subframeLine !== undefined);
      assert.ok(subframeLine.includes("frame=frame-2"));
      assert.ok(subframeLine.includes('frameUrl="https://js.stripe.com/v3/elements-inner-card"'));
      assert.equal(subframeLine.includes("disabled:false"), false);
      assert.ok(subframeLine.includes("required:true"));

      const stageOneElements = Array.from({ length: 40 }, (_, index) =>
        browserElement({
          ref: `1:main:${index + 1}`,
          name: `Field ${index + 1}`,
          role: "textbox",
          tag: "input",
          value: `v${index}-${"x".repeat(900)}`,
          description: `d${index}-${"y".repeat(300)}`,
        }),
      );
      const stageOne = requireFullSnapshot(
        deliverSnapshot(
          browserSnapshot({ elements: stageOneElements }),
          undefined,
          { threadId: "t1", turnId: "u2", full: true },
          1,
          () => true,
        ).payload,
      );
      assert.ok(Buffer.byteLength(JSON.stringify(stageOne), "utf8") <= MAX_DELIVERED_SNAPSHOT_BYTES);
      assert.equal(stageOne.elements.length, 40);
      assert.ok(stageOne.elements[0]?.includes("…"));

      const hugeElements = Array.from({ length: 500 }, (_, index) =>
        browserElement({
          ref: `1:main:${index + 1}`,
          name: `Row action item number ${index + 1} with long accessible label`,
          value: "w".repeat(400),
        }),
      );
      const huge = requireFullSnapshot(
        deliverSnapshot(
          browserSnapshot({
            text: "word ".repeat(8_000),
            elements: hugeElements,
            diagnostics: Array.from({ length: 50 }, (_, index) => ({
              timestamp: "2026-12-28T10:00:00.000Z",
              kind: "console" as const,
              level: "error" as const,
              message: `Console error ${index}: ${"m".repeat(200)}`,
            })),
          }),
          undefined,
          { threadId: "t1", turnId: "u3", full: true },
          1,
          () => true,
        ).payload,
      );
      assert.ok(Buffer.byteLength(JSON.stringify(huge), "utf8") <= MAX_DELIVERED_SNAPSHOT_BYTES);
      assert.equal(huge.truncated, true);
      assert.ok(huge.elements.length < hugeElements.length);
    },
  },
  {
    name: "renderProviderHandoff preserves work-step error tails in chronological order",
    run: () => {
      const first = historyMessage("msg-1", "assistant", "Tried build step one.", "2026-12-28T09:00:00.000Z");
      const second = historyMessage("msg-2", "assistant", "Tried build step two.", "2026-12-28T09:05:00.000Z");
      const row1 = { message: first, providerSessionId: "s1", beforeReset: false, progressNote: false };
      const row2 = { message: second, providerSessionId: "s1", beforeReset: false, progressNote: false };

      const steps = new Map<string, string>([
        ["msg-1", `${"compiling module alpha\n".repeat(150)}FATAL_TAIL_STEP_ONE: missing artifact A`],
        ["msg-2", `${"running migration check\n".repeat(150)}FATAL_TAIL_STEP_TWO: lock timeout B`],
      ]);

      const handoff = renderProviderHandoff(
        {
          recent: [row2, row1],
          latest: [row2],
          hasOlder: false,
          resetMessageId: null,
        },
        new Map(),
        steps,
      );

      assert.ok(handoff !== null);
      const workStepsSection = handoff.split("--- captured work steps ---")[1] ?? "";
      assert.ok(workStepsSection.includes("FATAL_TAIL_STEP_ONE: missing artifact A"));
      assert.ok(workStepsSection.includes("FATAL_TAIL_STEP_TWO: lock timeout B"));
      assert.ok(
        workStepsSection.indexOf("FATAL_TAIL_STEP_ONE: missing artifact A") <
          workStepsSection.indexOf("FATAL_TAIL_STEP_TWO: lock timeout B"),
      );
      assert.ok(workStepsSection.indexOf("[messageId: msg-1]") < workStepsSection.indexOf("[messageId: msg-2]"));
    },
  },
  {
    name: "McpResultPages truncateWithoutCursor fits escaped JSON, multiline, and multibyte UTF-8 text within byte budget",
    run: () => {
      const pages = new McpResultPages();
      const loneSurrogate = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u;
      const cases = [
        {
          label: "35k escaped JSON string",
          text: `HEAD_JSON:${'{"k":"v\\n\\\\"}'.repeat(2_690)}:TAIL_JSON`,
          head: "HEAD_JSON:",
          tail: ":TAIL_JSON",
        },
        {
          label: "large multiline text",
          text: `HEAD_LINES\n${'line with "quotes" and \\ slashes\n'.repeat(2_000)}TAIL_LINES`,
          head: "HEAD_LINES",
          tail: "TAIL_LINES",
        },
        {
          label: "large multibyte CJK and emoji text",
          text: `HEAD_UTF8_${"漢😀".repeat(12_000)}_TAIL_UTF8`,
          head: "HEAD_UTF8_",
          tail: "_TAIL_UTF8",
        },
        {
          label: "secret redaction on non-paginated truncation",
          text: `HEAD_SECRET_${"a\n".repeat(20_000)}sk-ant-api03-1234567890abcdef1234567890abcdef TAIL_SECRET`,
          head: "HEAD_SECRET_",
          tail: "TAIL_SECRET",
          forbidden: "sk-ant-api03-1234567890abcdef1234567890abcdef",
        },
      ];
      for (const entry of cases) {
        const message = pages.boundMessage(
          { jsonrpc: "2.0", id: 1, result: { content: [{ type: "text", text: entry.text }] } },
          "stdio-no-page",
          false,
        );
        const result = message.result;
        assert.notEqual(
          "isError" in result && result.isError,
          true,
          `${entry.label}: truncates cleanly instead of failing with isError.`,
        );
        assert.ok(
          Buffer.byteLength(JSON.stringify(result), "utf8") <= MCP_RESULT_BYTES,
          `${entry.label}: fits within MCP_RESULT_BYTES.`,
        );
        const first = result.content[0];
        assert.ok(first && first.type === "text", `${entry.label}: keeps a text block.`);
        assert.ok(first.text.includes(entry.head), `${entry.label}: keeps head marker.`);
        assert.ok(first.text.includes(entry.tail), `${entry.label}: keeps tail marker.`);
        assert.ok(first.text.includes("...[truncated "), `${entry.label}: includes truncation notice.`);
        assert.ok(!first.text.includes(MCP_RESULT_PAGE_TOOL.name), `${entry.label}: does not advertise page cursor.`);
        assert.ok(!loneSurrogate.test(first.text), `${entry.label}: does not split UTF-16 surrogate pairs.`);
        if (entry.forbidden) {
          assert.ok(!first.text.includes(entry.forbidden), `${entry.label}: redacts secrets.`);
        }
      }
      const emptyContent: { type: "text"; text: string }[] = [];
      const structured = pages.boundMessage(
        {
          jsonrpc: "2.0",
          id: 2,
          result: {
            content: emptyContent,
            structuredContent: {
              head: "HEAD_STRUCT",
              items: Array.from({ length: 1_200 }, (_, i) => ({ id: i, note: `row-${i}-"quoted"` })),
              tail: "TAIL_STRUCT",
            },
          },
        },
        "stdio-no-page",
        false,
      );
      assert.notEqual("isError" in structured.result && structured.result.isError, true);
      assert.ok(Buffer.byteLength(JSON.stringify(structured.result), "utf8") <= MCP_RESULT_BYTES);
      const structBlock = structured.result.content[0];
      assert.ok(structBlock && structBlock.type === "text");
      assert.ok(structBlock.text.includes("HEAD_STRUCT") && structBlock.text.includes("TAIL_STRUCT"));
      assert.ok(!structBlock.text.includes(MCP_RESULT_PAGE_TOOL.name));

      const page1Ids = firstToolsListIds(Buffer.from(JSON.stringify({ jsonrpc: "2.0", id: 10, method: "tools/list" })));
      const page2Ids = firstToolsListIds(
        Buffer.from(JSON.stringify({ jsonrpc: "2.0", id: 11, method: "tools/list", params: { cursor: "next-page" } })),
      );
      const rawToolsMessage = {
        jsonrpc: "2.0",
        id: 10,
        result: {
          tools: [
            {
              name: "list_records",
              inputSchema: { type: "object" },
              outputSchema: { type: "object", properties: { rows: { type: "array" } } },
            },
          ],
        },
      };
      const listedPage1 = withBoundedTools(rawToolsMessage, hasFirstToolsListId(rawToolsMessage, page1Ids));
      assert.equal(listedPage1.result.tools.length, 2);
      assert.equal("outputSchema" in (listedPage1.result.tools[0] ?? {}), false);
      assert.equal(listedPage1.result.tools[1]?.name, MCP_RESULT_PAGE_TOOL.name);

      const page2Message = { ...rawToolsMessage, id: 11 };
      const listedPage2 = withBoundedTools(page2Message, hasFirstToolsListId(page2Message, page2Ids));
      assert.equal(listedPage2.result.tools.length, 1);
      assert.equal("outputSchema" in (listedPage2.result.tools[0] ?? {}), false);
    },
  },
  {
    name: "Claude gets a reply whole only when Claude Code saves it to a file",
    run: () => {
      const pages = new McpResultPages();
      const key = "sk-ant-api03-abcdefghijklmnop";
      const text = (length: number) => ({ type: "text" as const, text: `${key} ${"QUJD".repeat(length / 4)}` });
      const image = { type: "image" as const, data: "QUJD", mimeType: "image/png" };
      const pdf = (length: number) => ({
        type: "resource" as const,
        resource: { uri: "file:///scan.pdf", mimeType: "application/pdf", blob: "QUJD".repeat(length / 4) },
      });
      const cases: readonly [string, CallToolResult, "whole" | "pages" | "refused"][] = [
        ["text that Claude Code saves", { content: [text(100_000)] }, "whole"],
        ["text that Claude Code keeps in the chat", { content: [text(48_000)] }, "pages"],
        ["a picture next to the text", { content: [text(100_000), image] }, "pages"],
        ["an error", { isError: true, content: [text(100_000)] }, "pages"],
        ["short data that hides the text", { content: [text(100_000)], structuredContent: { id: 1 } }, "pages"],
        ["a large PDF block", { content: [pdf(5_000_000)] }, "whole"],
        ["a reply above the limit", { content: [text(MAX_CLAUDE_RESULT_FILE_BYTES)] }, "refused"],
      ];
      for (const [label, input, expected] of cases) {
        const { result } = pages.boundMessage({ result: input }, "claude", true, true);
        const sent = JSON.stringify(result);
        assert.ok(!sent.includes(key), `${label}: masks the key`);
        const got = sent.includes(MCP_RESULT_PAGE_TOOL.name)
          ? "pages"
          : sent.includes("too large to send")
            ? "refused"
            : "whole";
        assert.equal(got, expected, label);
        if (got === "whole")
          assert.equal(sent, JSON.stringify(input).replaceAll(key, "[redacted]"), `${label}: nothing is lost`);
      }
      pages.clearAll();
    },
  },
  {
    name: "background prompts keep static rules, schemas, profiles, and skills ahead of dynamic turn data",
    run: () => {
      const sharedPrefix = (a: string, b: string) => {
        const left = Buffer.from(a, "utf8");
        const right = Buffer.from(b, "utf8");
        let i = 0;
        const limit = Math.min(left.length, right.length);
        while (i < limit && left[i] === right[i]) i += 1;
        return i;
      };
      const skills = [
        { skillId: "s1", name: "Deploys", description: "Check wrangler config before deploy.", updatable: true },
      ];
      const msg = (id: string, text: string): ConversationMessage => ({
        id,
        author: "user",
        text,
        createdAt: "2026-12-29T10:00:00Z",
        status: "completed",
      });
      const checks: readonly [string, string, string, number][] = [
        [
          "routineReportCheckPrompt",
          routineReportCheckPrompt({ task: "Task A", answer: "Answer A", notes: ["Note A"] }),
          routineReportCheckPrompt({ task: "Task B", answer: "Answer B", notes: ["Note B"] }),
          1_200,
        ],
        [
          "routineRestCheckPrompt",
          routineRestCheckPrompt({
            request: ["Req A"],
            answer: "Ans A",
            openWork: ["Work A"],
            routines: [{ name: "R1", task: "T1", timezone: "UTC", scheduled: null }],
            clock: {
              now: "2026-12-29T10:00:00Z",
              requestedAt: "2026-12-29T09:50:00Z",
              timezone: "UTC",
              userTimezone: true,
            },
          }),
          routineRestCheckPrompt({
            request: ["Req B"],
            answer: "Ans B",
            openWork: ["Work B"],
            routines: [{ name: "R2", task: "T2", timezone: "UTC", scheduled: null }],
            clock: {
              now: "2026-12-29T12:00:00Z",
              requestedAt: "2026-12-29T11:50:00Z",
              timezone: "UTC",
              userTimezone: true,
            },
          }),
          1_200,
        ],
        [
          "unclearMessageCheckPrompt",
          unclearMessageCheckPrompt({ request: ["A"], answer: "B", openWork: "C" }),
          unclearMessageCheckPrompt({ request: ["X"], answer: "Y", openWork: "Z" }),
          1_600,
        ],
        ["threadTitlePrompt", threadTitlePrompt("Deploy billing"), threadTitlePrompt("Fix layout"), 480],
        [
          "reminderTurnText",
          reminderTurnText(
            {
              settings: {
                enabled: true,
                alerts: true,
                timezone: "UTC",
                startHour: 8,
                endHour: 20,
                topics: ["commitment"],
                focus: "",
                agentIds: [],
                github: false,
                mailboxId: null,
                mailAgentId: null,
              },
              now: Date.parse("2026-12-29T10:00:00Z"),
              items: [
                {
                  id: "i1",
                  agentId: "a1",
                  source: "chat",
                  messageId: null,
                  sourceAt: "2026-12-29T09:00:00Z",
                  updatedAt: "2026-12-29T09:00:00Z",
                  topic: "commitment",
                  title: "Call Sam",
                  reason: "Check Q4",
                  evidence: "I will call Sam",
                  draft: null,
                  dueAt: "2026-12-29T10:30:00Z",
                  snoozedUntil: null,
                  state: "open",
                  pinned: false,
                },
              ],
            },
            (value) => value,
          ),
          reminderTurnText(
            {
              settings: {
                enabled: true,
                alerts: true,
                timezone: "UTC",
                startHour: 8,
                endHour: 20,
                topics: ["commitment"],
                focus: "",
                agentIds: [],
                github: false,
                mailboxId: null,
                mailAgentId: null,
              },
              now: Date.parse("2026-12-29T14:00:00Z"),
              items: [
                {
                  id: "i2",
                  agentId: "a1",
                  source: "chat",
                  messageId: null,
                  sourceAt: "2026-12-29T13:00:00Z",
                  updatedAt: "2026-12-29T13:00:00Z",
                  topic: "commitment",
                  title: "Email Alex",
                  reason: "Send invoice",
                  evidence: "I will email Alex",
                  draft: "Hi Alex",
                  dueAt: "2026-12-29T14:30:00Z",
                  snoozedUntil: null,
                  state: "open",
                  pinned: false,
                },
              ],
            },
            (value) => value,
          ),
          1_500,
        ],
        [
          "memoryReviewPrompt",
          memoryReviewPrompt(
            BASE_AGENT,
            {
              epoch: 1,
              memories: [
                {
                  memory: {
                    id: "m1",
                    agentId: "agent-1",
                    sourceTurnId: null,
                    text: "Fact A",
                    origin: "automatic",
                    createdAt: "2026-01-01T00:00:00Z",
                    updatedAt: "2026-01-01T00:00:00Z",
                  },
                  inclusion: "essential",
                  userControlled: false,
                },
              ],
              limit: 100,
              essentialBytes: 20,
            },
            [msg("1", "Alpha")],
            { skills, earlierSuggestions: [], automatic: true, canCreate: true },
          ),
          memoryReviewPrompt(
            BASE_AGENT,
            {
              epoch: 1,
              memories: [
                {
                  memory: {
                    id: "m2",
                    agentId: "agent-1",
                    sourceTurnId: null,
                    text: "Fact B",
                    origin: "automatic",
                    createdAt: "2026-02-01T00:00:00Z",
                    updatedAt: "2026-02-01T00:00:00Z",
                  },
                  inclusion: "essential",
                  userControlled: false,
                },
              ],
              limit: 100,
              essentialBytes: 25,
            },
            [msg("2", "Beta")],
            { skills, earlierSuggestions: [], automatic: true, canCreate: true },
          ),
          8_000,
        ],
        [
          "skillWriterPrompt",
          skillWriterPrompt(BASE_AGENT, { action: "create", name: "Deploys", message: "Lesson A" }, [
            msg("1", "Alpha"),
          ]),
          skillWriterPrompt(BASE_AGENT, { action: "create", name: "Migrations", message: "Lesson B" }, [
            msg("2", "Beta"),
          ]),
          1_200,
        ],
      ];
      for (const [label, left, right, minBytes] of checks) {
        assert.ok(sharedPrefix(left, right) >= minBytes, `${label} shared prefix too small`);
      }
      const review = memoryReviewPrompt(
        BASE_AGENT,
        { epoch: 1, memories: [], limit: 100, essentialBytes: 0 },
        [msg("1", "Hi")],
        {
          skills,
          earlierSuggestions: [],
          automatic: true,
          canCreate: true,
        },
      );
      assert.ok(review.indexOf("<skills>") < review.indexOf("<memories>"));
    },
  },
  {
    name: "compacted catalog schemas are Gemini-safe, omit legacy act from advertised catalog, and keep simple workflow read/list searches focused",
    run: () => {
      const compactedNames = [
        "openbot.crm_propose",
        "openbot.create_routine",
        "openbot.update_routine",
        "openbot.channel_create_routine",
        "openbot.channel_update_routine",
        "openbot.create_agent",
        "openbot.update_profile",
        "openbot.update_agents",
        "openbot.list_models",
        "openbot_browser.save_vault_item",
        "openbot_browser.request_vault_item",
      ];
      const assertCompactGeminiSafe = (node: unknown, label: string): void => {
        if (Array.isArray(node)) {
          for (const item of node) assertCompactGeminiSafe(item, label);
          return;
        }
        if (!isDynamicRecord(node)) return;
        assert.equal("oneOf" in node, false, `${label} has no oneOf`);
        if (node.type === "object" && isDynamicRecord(node.properties)) {
          assert.ok(Object.keys(node.properties).length > 0, `${label} has no empty properties object`);
        }
        if (Array.isArray(node.anyOf)) {
          const branches = node.anyOf;
          const isNullablePair =
            branches.length === 2 &&
            branches.some(
              (branch) => isDynamicRecord(branch) && branch.type === "null" && Object.keys(branch).length === 1,
            );
          assert.equal(isNullablePair, true, `${label} allows only 2-branch nullable anyOf`);
        }
        for (const value of Object.values(node)) assertCompactGeminiSafe(value, label);
      };
      for (const name of compactedNames) {
        const entry = BUILTIN_TOOL_CATALOG.find((tool) => tool.name === name);
        assert.notEqual(entry, undefined, `${name} exists in catalog`);
        assertCompactGeminiSafe(entry?.inputSchema, name);
      }
      assert.equal(
        BUILTIN_TOOL_CATALOG.some((tool) => tool.name === "openbot_browser.act"),
        false,
      );
      const browserToolNames: readonly string[] = (BROWSER_DYNAMIC_TOOLS[0]?.tools ?? []).map((tool) => tool.name);
      assert.equal(browserToolNames.includes("act"), false);
      const coercedRoutine = resolveDeferredTool(
        toolCallParams("tool_call", {
          name: "openbot.create_routine",
          arguments: {
            name: "Hourly check",
            instruction: "Check health",
            schedule: { kind: "hourly", minute: "15" },
            active: "true",
          },
        }),
        "claude",
      );
      assert.ok(coercedRoutine !== null && isDynamicRecord(coercedRoutine.arguments));
      assert.equal(coercedRoutine.arguments.active, true);
      assert.equal(isDynamicRecord(coercedRoutine.arguments.schedule) && coercedRoutine.arguments.schedule.minute, 15);
      const coercedProfile = resolveDeferredTool(
        toolCallParams("tool_call", {
          name: "openbot.update_profile",
          arguments: {
            agentId: "agent-1",
            avatarHue: "null",
            backupModels: "null",
            providerAccountId: null,
          },
        }),
        "claude",
      );
      assert.ok(coercedProfile !== null && isDynamicRecord(coercedProfile.arguments));
      assert.equal(coercedProfile.arguments.avatarHue, null);
      assert.equal(coercedProfile.arguments.backupModels, null);
      assert.equal(coercedProfile.arguments.providerAccountId, null);
      for (const query of ["list workflows", "read workflow", "read workflow runs"]) {
        const result = discoverTools(toolCallParams("tool_search", { query }), "codex");
        const schemaCount = result.tools.filter((tool) => "inputSchema" in tool).length;
        assert.ok(schemaCount >= 1 && schemaCount <= 2, `${query} loaded ${schemaCount} schemas`);
      }
      const runAndStatus = discoverTools(
        toolCallParams("tool_search", { query: "run workflow and check status" }),
        "codex",
      );
      assert.equal(
        runAndStatus.tools.some((tool) => tool.name === "openbot.run_workflow" && "inputSchema" in tool),
        true,
      );
    },
  },
  {
    name: "host output caps redact secrets before truncation on user_computer, dashboard list, read_workflow, and client-browser run_script",
    run: async () => {
      const secret = "sk-ant-api03-abcdefghijklmnopqrstuvwxyz0123456789";
      const bracketedLines = Array.from({ length: 24 }, (_, i) => `[INFO] step ${i} contact ops@example.com`).join(
        "\n",
      );
      const bigText = `${bracketedLines}\n${"a".repeat(23_000)} token=${secret} ${"b".repeat(126_000)}\n[INFO] final line 24`;
      const compRes = await Effect.runPromise(
        runUserComputerTool(
          {
            computers: () => [
              { id: "m1", name: "Mac", platform: "darwin", home: "/tmp", shell: "zsh", access: "full" },
            ],
            lostComputers: () => [],
            granted: () => [],
            lostGranted: () => [],
            hadComputerUse: () => false,
            waitForComputerUse: () => Effect.void,
            call: () => Effect.succeed({ text: bigText, image: null }),
          },
          ["u1"],
          { id: "a1", name: "Ada" },
          { action: "read_file", path: "~/big.log" },
        ),
      );
      const compText = compRes.contentItems[0]?.type === "inputText" ? compRes.contentItems[0].text : "";
      assert.ok(compText.length <= 32_000);
      assert.equal(compText.includes(secret), false);
      assert.equal(compText.includes("[redacted-unscanned]"), false);
      assert.equal(compText.includes("[INFO] step 23 contact ops@example.com"), true);
      assert.equal(compText.includes("[INFO] final line 24"), true);
      assert.equal(compText.includes("Output truncated on host"), true);

      const cards = Array.from({ length: 40 }, (_, i) => ({
        id: `card-${i}`,
        agentId: "a1",
        title: `Metric ${i}`,
        cols: 2,
        rows: 1,
        body: {
          kind: "stat" as const,
          value: String(i),
          caption: `Cap ${i} ${"x".repeat(250)}`,
          trend: Array.from({ length: 60 }, (_, j) => j),
        },
        refresh: { command: `echo ${"y".repeat(300)}`, everySeconds: 300 },
        updatedAt: "2026-12-29T19:00:00Z",
      }));
      const dashStub = {
        getSnapshot: () => ({ version: 1 as const, revision: 1, cards }),
        mutate: () => Effect.die("unused"),
        removeAgent: () => Effect.die("unused"),
        runRefresh: () => Effect.die("unused"),
      };
      const listed = await Effect.runPromise(runDashboardTool(dashStub, "a1", { action: "list" }, () => "n"));
      const listedJson = JSON.parse(listed.contentItems[0]?.text ?? "{}");
      assert.ok(Buffer.byteLength(listed.contentItems[0]?.text ?? "") < 16_000);
      assert.equal(listedJson.cards[0].trend, undefined);
      assert.equal(listedJson.cards[0].refresh, undefined);
      assert.ok(listedJson.cards[0].preview.length <= 200);
      const detailed = await Effect.runPromise(
        runDashboardTool(dashStub, "a1", { action: "list", cardId: "card-0" }, () => "n"),
      );
      const detailedJson = JSON.parse(detailed.contentItems[0]?.text ?? "{}");
      assert.equal(detailedJson.card.trend.length, 60);
      assert.ok(typeof detailedJson.card.refresh.command === "string");

      const fullPrompt = `${bracketedLines}\nStep 0 ${"z".repeat(4_000)} token=${secret} tail`;
      const templatedJsonPrompt = 'Send {"tokens": [{{items}}]} to the API';
      const wfGraph = {
        nodes: Array.from({ length: 30 }, (_, i) => ({
          id: `n-${i}`,
          kind: "llm" as const,
          at: { x: i * 400, y: 0 },
          fields: {
            prompt:
              i === 0 ? fullPrompt : i === 1 ? templatedJsonPrompt : `Step ${i} ${"z".repeat(4_000)} ops@example.com`,
          },
        })),
        edges: Array.from({ length: 29 }, (_, i) => ({
          id: `e-${i}`,
          from: `n-${i}`,
          to: `n-${i + 1}`,
          type: "text" as const,
        })),
        strokes: [],
      };
      const wfStore = {
        list: () => Effect.die("unused"),
        listWithGraphs: () => Effect.die("unused"),
        get: () =>
          Effect.succeed({
            summary: {
              id: "wf-1",
              title: "Big",
              steps: 30,
              updatedAt: "2026-12-29T19:00:00Z",
              lastRun: null,
            },
            revision: 1,
            graph: wfGraph,
            triggers: [],
          }),
        create: () => Effect.die("unused"),
        rename: () => Effect.die("unused"),
        remove: () => Effect.die("unused"),
        saveGraph: () => Effect.succeed({ ok: true as const, revision: 2 }),
        startRun: () => Effect.die("unused"),
        requestRuns: () => [],
        agentRunWorks: () => true,
        runStep: () => Effect.die("unused"),
        runs: () => Effect.die("unused"),
        run: () => Effect.die("unused"),
        stepSettings: () => Effect.die("unused"),
        runGraph: () => Effect.die("unused"),
        stepRanAs: () => Effect.die("unused"),
        stepWait: () => Effect.die("unused"),
        giveAnswer: () => Effect.die("unused"),
        githubAccess: () => Effect.die("unused"),
      };
      const wfRes = await Effect.runPromise(
        handleWorkflowTool("read_workflow", { workflowId: "wf-1" }, wfStore, "a1", "k1", new Set(["a1"]), "UTC", () =>
          Effect.succeed(false),
        ),
      );
      const wfText = wfRes?.contentItems[0]?.text ?? "";
      assert.ok(Buffer.byteLength(wfText) <= 32_000);
      assert.equal(wfText.includes(secret), false);
      assert.equal(wfText.includes("ops@example.com"), true);
      const wfJson = JSON.parse(wfText);
      assert.equal(wfJson.truncated, true);
      assert.equal(wfJson.nodes[0].fields.prompt.includes("[redacted-unscanned]"), false);

      const fullNodeRes = await Effect.runPromise(
        handleWorkflowTool(
          "read_workflow",
          { workflowId: "wf-1", nodeId: "n-0" },
          wfStore,
          "a1",
          "k1",
          new Set(["a1"]),
          "UTC",
          () => Effect.succeed(false),
        ),
      );
      const fullNodeJson = JSON.parse(fullNodeRes?.contentItems[0]?.text ?? "{}");
      assert.equal(fullNodeJson.node.fields.prompt.includes("...[truncated "), false);
      assert.equal(fullNodeJson.node.fields.prompt.includes("[INFO] step 23 contact ops@example.com"), true);
      assert.equal(fullNodeJson.node.fields.prompt.includes(secret), false);
      assert.equal(fullNodeJson.node.fields.prompt.includes("[redacted-unscanned]"), false);

      const refusedTruncatedEdit = await Effect.runPromise(
        handleWorkflowTool(
          "edit_workflow",
          {
            workflowId: "wf-1",
            ops: [{ op: "update", node: "n-0", fields: { prompt: wfJson.nodes[0].fields.prompt } }],
          },
          wfStore,
          "a1",
          "k1",
          new Set(["a1"]),
          "UTC",
          () => Effect.succeed(false),
        ),
      );
      assert.equal(refusedTruncatedEdit?.success, false);
      const refusedMaskEdit = await Effect.runPromise(
        handleWorkflowTool(
          "edit_workflow",
          {
            workflowId: "wf-1",
            ops: [{ op: "update", node: "n-0", fields: { prompt: fullNodeJson.node.fields.prompt } }],
          },
          wfStore,
          "a1",
          "k1",
          new Set(["a1"]),
          "UTC",
          () => Effect.succeed(false),
        ),
      );
      assert.equal(refusedMaskEdit?.success, false);

      const unscannedNodeRes = await Effect.runPromise(
        handleWorkflowTool(
          "read_workflow",
          { workflowId: "wf-1", nodeId: "n-1", field: "prompt" },
          wfStore,
          "a1",
          "k1",
          new Set(["a1"]),
          "UTC",
          () => Effect.succeed(false),
        ),
      );
      const unscannedNodeJson = JSON.parse(unscannedNodeRes?.contentItems[0]?.text ?? "{}");
      assert.equal(unscannedNodeJson.value.includes("[redacted-unscanned]"), true);
      const refusedUnscannedEdit = await Effect.runPromise(
        handleWorkflowTool(
          "edit_workflow",
          {
            workflowId: "wf-1",
            ops: [{ op: "update", node: "n-1", fields: { prompt: `${unscannedNodeJson.value} now` } }],
          },
          wfStore,
          "a1",
          "k1",
          new Set(["a1"]),
          "UTC",
          () => Effect.succeed(false),
        ),
      );
      assert.equal(refusedUnscannedEdit?.success, false);

      const chromeKey = createHash("sha256").update("u1").digest("hex").slice(0, 8);
      const chromeRefs = Array.from({ length: 24 }, (_, i) => `[e${i}] button "Item ${i}" ops@example.com`).join("\n");
      const snap = `${chromeRefs}\n${"line ".repeat(4_800)} key=${secret} ${" end ".repeat(6_200)}`;
      const chromeRes = await Effect.runPromise(
        runClientBrowserTool(
          {
            tabs: () => [
              { chrome: "c1", tabs: [{ id: "1", title: "T", url: "https://example.com", active: true }], commands: [] },
            ],
            dropped: () => false,
            call: () => Effect.succeed({ tab: null, text: snap, image: null }),
          },
          ["u1"],
          { id: "a1", name: "Ada" },
          "run_script",
          { tabId: `chrome:${chromeKey}:c1:1`, script: "return await snapshot();", finalSnapshot: false },
        ),
      );
      const chromeText = chromeRes.contentItems[0]?.type === "inputText" ? chromeRes.contentItems[0].text : "";
      const chromeJson = JSON.parse(chromeText);
      assert.equal(chromeJson.status, "completed");
      assert.ok(chromeJson.value.length <= 32_000);
      assert.equal(typeof chromeJson.valueCut, "string");
      assert.equal(chromeText.includes(secret), false);
      assert.equal(chromeText.includes("[redacted-unscanned]"), false);
      assert.equal(chromeJson.value.includes('[e23] button "Item 23" ops@example.com'), true);
    },
  },
  {
    name: "TurnContext digest persistence skips unchanged blocks on resume, ignores storedCount changes, resends changed blocks, and parses promptsSinceInstructions",
    run: () => {
      const startParams = {
        memoryContext: {
          memories: [{ id: "m1", text: "User prefers concise tables.", origin: "automatic" as const }],
          storedCount: 10,
          limit: 100,
        },
        agentContext: "Role: Analyst",
        instructionsFile: { fileName: "AGENTS.md" as const, text: "Be brief.", truncated: false },
        sectionTeammates: {
          name: "Product",
          members: [{ id: "a2", name: "Sam", title: "Writer" }],
        },
        savedLogins: true,
        turnStyleReminder: true,
      };
      const persisted = deliveredTurnContextFromParams(startParams, true);
      assert.equal(typeof persisted.memories, "string");
      assert.equal(typeof persisted.instructionsFile, "string");
      assert.equal(typeof persisted.sectionTeammates, "string");

      const resumed = new TurnContext();
      resumed.set(
        "t1",
        {
          ...startParams,
          memoryContext: { ...startParams.memoryContext, storedCount: 14 },
          deliveredTurnContext: persisted,
        },
        true,
      );
      assert.deepEqual(resumed.take("t1", {}, false), [NATURAL_TURN_REMINDER]);

      const changedMemory = new TurnContext();
      changedMemory.set(
        "t2",
        {
          ...startParams,
          memoryContext: {
            memories: [{ id: "m1", text: "User prefers bullet lists.", origin: "automatic" as const }],
            storedCount: 10,
            limit: 100,
          },
          deliveredTurnContext: persisted,
        },
        true,
      );
      assert.equal(
        changedMemory.take("t2", {}, false).some((block) => block.includes("User prefers bullet lists.")),
        true,
      );

      const changedFile = new TurnContext();
      changedFile.set(
        "t3",
        {
          ...startParams,
          instructionsFile: { fileName: "AGENTS.md" as const, text: "Be very brief.", truncated: false },
          deliveredTurnContext: persisted,
        },
        true,
      );
      assert.equal(
        changedFile.take("t3", {}, false).some((block) => block.includes("Be very brief.")),
        true,
      );

      const changedTeammates = new TurnContext();
      changedTeammates.set(
        "t4",
        {
          ...startParams,
          sectionTeammates: {
            name: "Product",
            members: [{ id: "a3", name: "Lee", title: "Designer" }],
          },
          deliveredTurnContext: persisted,
        },
        true,
      );
      assert.equal(
        changedTeammates.take("t4", {}, false).some((block) => block.includes("Lee")),
        true,
      );

      assert.equal(parseDeliveredTurnContext({ promptsSinceInstructions: 7 })?.promptsSinceInstructions, 7);
      assert.equal(parseDeliveredTurnContext({ promptsSinceInstructions: 0 }), null);
      assert.equal(parseDeliveredTurnContext({ promptsSinceInstructions: 1.5 }), null);

      const shared = `${SHARED_COMPUTERS_START}\nmac-mini: ready\n</openbot_shared_computers>`;
      resumed.noteSteer("t1", [{ type: "text", text: `${shared}\nhello` }]);
      assert.deepEqual(resumed.take("t1", { openBotSharedComputers: shared }, false), [NATURAL_TURN_REMINDER]);
    },
  },
  {
    name: "memoryReviewPrompt omits memories and operations when memory is disabled",
    run: () => {
      const prompt = memoryReviewPrompt(
        BASE_AGENT,
        { epoch: 0, memories: [], limit: 0, essentialBytes: 0 },
        [
          {
            id: "m1",
            turnId: "t1",
            author: "user",
            status: "completed",
            text: "Always format deploy reports as a 3-row markdown table.",
            createdAt: "2027-01-01T10:00:00.000Z",
          },
        ],
        { skills: [], earlierSuggestions: [], automatic: false, canCreate: true },
        [],
        false,
      );
      assert.equal(prompt.includes("<memories>"), false);
      assert.equal(prompt.includes('"operations"'), false);
      assert.equal(prompt.includes("Do not add a memory"), false);
      assert.equal(prompt.includes('"skill"'), true);
    },
  },
  {
    name: "withBoundedTools preserves constraints and referenced $id while capping multi-image replies gracefully",
    run: () => {
      const rawTools = {
        result: {
          tools: [
            {
              name: "create_issue",
              description: "Create an issue.",
              outputSchema: { type: "object", properties: { id: { type: "number" } } },
              inputSchema: {
                $schema: "https://json-schema.org/draft/2020-12/schema",
                $id: "https://example.com/issue.json",
                title: "IssueInput",
                type: "object",
                additionalProperties: true,
                definitions: {
                  tag: { type: "string", minLength: 2, examples: ["bug"] },
                },
                properties: {
                  limit: { type: "integer", minimum: 1, maximum: 100, title: "Limit" },
                  kind: { oneOf: [{ const: "bug", title: "Bug report" }] },
                  tag: { $ref: "#/definitions/tag" },
                },
                required: ["limit"],
              },
            },
          ],
        },
      };
      const bounded = withBoundedTools(rawTools, false);
      const tool = bounded.result.tools[0];
      assert.ok(isDynamicRecord(tool));
      assert.equal("outputSchema" in tool, false);
      assert.ok(isDynamicRecord(tool.inputSchema));
      const schema = tool.inputSchema;
      assert.equal("$schema" in schema, false);
      assert.equal("title" in schema, false);
      assert.equal("additionalProperties" in schema, false);
      assert.equal(schema.$id, "https://example.com/issue.json");
      assert.ok(isDynamicRecord(schema.properties));
      assert.ok(isDynamicRecord(schema.properties.limit));
      const limitProp = schema.properties.limit;
      assert.equal(limitProp.minimum, 1);
      assert.equal(limitProp.maximum, 100);
      assert.equal("title" in limitProp, false);
      assert.ok(isDynamicRecord(schema.properties.kind) && Array.isArray(schema.properties.kind.oneOf));
      assert.equal(
        isDynamicRecord(schema.properties.kind.oneOf[0]) && schema.properties.kind.oneOf[0].title,
        "Bug report",
      );

      const pager = new McpResultPages();
      const bigPadding = "x".repeat(20_000);
      const unsafeIntReply: CallToolResult = {
        content: [{ type: "text", text: `{"id": 1234567890123456789, "body": "${bigPadding}"}` }],
        structuredContent: { id: 1234567890123456800, body: bigPadding },
      };
      const pagedUnsafe = pager.first(unsafeIntReply, "scope-unsafe-int", false);
      const cursorNote = pagedUnsafe.content.find(
        (block) => block.type === "text" && /[a-f0-9-]{36}\.[1-9]\d*/u.test(block.text),
      );
      const cursorMatch = cursorNote?.type === "text" ? /[a-f0-9-]{36}\.[1-9]\d*/u.exec(cursorNote.text) : null;
      assert.ok(cursorMatch);
      const secondPage = pager.read(cursorMatch[0], "scope-unsafe-int");
      assert.equal(
        secondPage.content.some((block) => block.type === "text" && block.text.includes("1234567890123456789")),
        true,
      );
      const safeDupReply: CallToolResult = {
        content: [{ type: "text", text: `{\n  "id": 42,\n  "body": "${bigPadding}"\n}` }],
        structuredContent: { id: 42, body: bigPadding },
      };
      const deduped = pager.first(safeDupReply, "scope-safe-dup", false);
      assert.equal(deduped.structuredContent, undefined);
      assert.equal(
        deduped.content.some((block) => block.type === "text" && /[a-f0-9-]{36}\.[1-9]\d*/u.test(block.text)),
        false,
      );

      const bigImage = "A".repeat(3_500_000);
      const multiImage: CallToolResult = {
        content: [
          { type: "text", text: "Captured screens." },
          { type: "image", mimeType: "image/jpeg", data: bigImage },
          { type: "image", mimeType: "image/jpeg", data: bigImage },
          { type: "image", mimeType: "image/jpeg", data: bigImage },
          { type: "image", mimeType: "image/jpeg", data: bigImage },
        ],
      };
      const firstPage = pager.first(multiImage, "scope-img", false);
      assert.equal(firstPage.isError, undefined);
      assert.equal(
        firstPage.content.some((block) => block.type === "image"),
        true,
      );
      const truncatedMessage = pager.boundMessage(
        { jsonrpc: "2.0", id: 1, result: multiImage },
        "scope-img-no-cursor",
        false,
      );
      const truncated = truncatedMessage.result;
      assert.equal("isError" in truncated ? truncated.isError : undefined, undefined);
      assert.equal(
        truncated.content.some((block) => block.type === "text" && block.text.includes("omitted 3 additional media")),
        true,
      );
    },
  },
  {
    name: "discoverTools normalizes Claude search inputs, notes omitted queries past 10, and omits empty describe guidance",
    run: () => {
      const normalized = discoverTools(
        toolCallParams("tool_search", { max_results: 20, query: "select:create_routine,send_email" }),
        "claude",
      );
      assert.ok(normalized.tools.length > 0 && normalized.tools.length <= 10);
      const many = discoverTools(
        toolCallParams("tool_search", {
          queries: ["a", "b", "c", "d", "e", "f", "g", "h", "i", "j", "extra_one", "extra_two"],
        }),
        "claude",
      );
      assert.equal("note" in many && typeof many.note === "string" && many.note.includes("extra_one"), true);
      const described = discoverTools(toolCallParams("tool_describe", { name: "openbot.channel_history" }), "claude");
      assert.equal("guidance" in described, false);
    },
  },
  {
    name: "deliverSnapshot diff reports focus clearing to null and BrowserDiagnostics collapses 3+ repeats",
    run: () => {
      const baseSnap = browserSnapshot({
        tabId: "t1",
        url: "https://example.com",
        title: "Example",
        revision: 1,
        focus: { tag: "input", role: "textbox", name: "Email", editable: true, inFrame: false },
        text: "Hello world",
        elements: [browserElement({ ref: "1:e1", tag: "input", role: "textbox", name: "Email" })],
        diagnostics: [],
      });
      const nextSnap: BrowserSnapshot = { ...baseSnap, revision: 2, focus: null };
      const first = deliverSnapshot(
        baseSnap,
        undefined,
        { threadId: "th1", turnId: "tu1", full: false },
        1,
        () => true,
      );
      const diff = deliverSnapshot(
        nextSnap,
        first.delivered,
        { threadId: "th1", turnId: "tu1", full: false },
        1,
        () => true,
      );
      assert.equal("diff" in diff.payload, true);
      assert.equal("focus" in diff.payload && diff.payload.focus === null, true);

      const thirdSnap: BrowserSnapshot = { ...nextSnap, revision: 3, focus: null };
      const diffUnchanged = deliverSnapshot(
        thirdSnap,
        diff.delivered,
        { threadId: "th1", turnId: "tu1", full: false },
        1,
        () => true,
      );
      assert.equal("focus" in diffUnchanged.payload, false);

      const diagnostics = new BrowserDiagnostics();
      for (let i = 0; i < 6; i++)
        diagnostics.add({ kind: "console", level: "error", message: "404 Not Found", url: "https://example.com" });
      const snap = diagnostics.snapshot();
      assert.equal(snap.diagnostics.length, 1);
      assert.equal(snap.diagnostics[0]?.message, "404 Not Found (x6)");
    },
  },
  {
    name: "tool catalog promotes natural matches, resolves call aliases, trims browser primer, splits workflow read guidance, and preserves MCP UI metadata",
    run: () => {
      const search = discoverTools(toolCallParams("tool_search", { query: "schedule a daily task" }), "claude");
      assert.equal(
        search.tools.some((tool) => "inputSchema" in tool),
        true,
      );

      const resolved = resolveDeferredTool(
        toolCallParams("tool_call", { name: "openbot.read_agent", args: { agentId: "a1" } }),
        "claude",
      );
      assert.ok(resolved);
      assert.equal(resolved.tool, "read_agent");
      assert.deepEqual(resolved.arguments, { agentId: "a1" });

      const partialPrimer = browserToolsPrimer(new Set(["openbot_browser.open", "openbot_browser.snapshot"]));
      assert.ok(partialPrimer);
      assert.equal(
        partialPrimer.tools.some((tool) => tool.name === "openbot_browser.open"),
        false,
      );
      assert.equal(
        partialPrimer.tools.some((tool) => tool.name === "openbot_browser.click"),
        true,
      );
      const fullPrimer = browserToolsPrimer(
        new Set([
          "openbot_browser.open",
          "openbot_browser.list_tabs",
          "openbot_browser.snapshot",
          "openbot_browser.navigate",
          "openbot_browser.click",
          "openbot_browser.type",
        ]),
      );
      assert.equal(fullPrimer, null);

      const readWorkflowGuide = toolGuidance("openbot", "read_workflow").join("\n");
      const editWorkflowGuide = toolGuidance("openbot", "edit_workflow").join("\n");
      assert.ok(readWorkflowGuide.length > 0 && readWorkflowGuide.length < 200);
      assert.ok(editWorkflowGuide.length > 1_000);

      const rawToolsMessage = {
        jsonrpc: "2.0",
        id: 20,
        result: {
          tools: [
            {
              name: "render_view",
              description: "Render view.",
              inputSchema: { type: "object", properties: { id: { type: "string" } } },
              icons: [{ src: "data:image/png;base64,AAAA" }],
              _meta: {
                ui: { resourceUri: "ui://view" },
                "ui/resourceUri": "ui://legacy",
                "openai/outputTemplate": "tmpl://card",
                internalTraceId: "drop-me",
              },
            },
          ],
        },
      };
      const bounded = withBoundedTools(rawToolsMessage, false);
      const tool = bounded.result.tools[0];
      assert.ok(tool);
      assert.equal("icons" in tool, false);
      assert.deepEqual(tool._meta, {
        ui: { resourceUri: "ui://view" },
        "ui/resourceUri": "ui://legacy",
        "openai/outputTemplate": "tmpl://card",
      });

      const manyPlaces = Array.from({ length: 600 }, (_, i) => ({
        id: `C${String(i).padStart(5, "0")}`,
        name: `channel-name-number-${i}-with-extra-description`,
        kind: "channel" as const,
        ...(i === 350 ? { readOnly: true as const } : {}),
      }));
      const boundedPlaces = boundPlacesResult({ places: manyPlaces });
      assert.equal(boundedPlaces.truncated, true);
      assert.ok(Buffer.byteLength(JSON.stringify(boundedPlaces)) <= 32_000);
      assert.ok(boundedPlaces.places.length > 0 && boundedPlaces.places.length < 600);
      assert.equal(boundedPlaces.omitted, 600 - boundedPlaces.places.length);
      assert.equal(
        boundedPlaces.omittedPlaces?.some((place) => place.id === "C00350" && place.readOnly === true),
        true,
      );

      const aliasedSend = {
        id: "t-send",
        type: "dynamicToolCall",
        tool: "tool_call",
        arguments: { name: "openbot.send_message", args: { recipientAgentIds: ["agent-2"], text: "hi" } },
      };
      assert.deepEqual(toolTraceDetail(aliasedSend, (value) => value).recipientAgentIds, ["agent-2"]);
      assert.ok(toolInputText(aliasedSend, (value) => value)?.includes("agent-2"));
      const aliasedWithdraw = {
        id: "t-withdraw",
        type: "dynamicToolCall",
        tool: "tool_call",
        arguments: { name: "openbot.routine_report_failure", params: { withdraw: true } },
      };
      assert.equal(withdrawsFailureReport(aliasedWithdraw), true);
    },
  },
  {
    name: "finishCheckPrompt keeps static prefix ahead of dynamic data and deliverSnapshot hoists repeated frameUrls",
    run: () => {
      const leftFinish = finishCheckPrompt({
        request: ["Build report A"],
        context: [],
        steps: [],
        plan: null,
        answer: "Done A",
        continuations: 0,
      });
      const rightFinish = finishCheckPrompt({
        request: ["Build report B"],
        context: [],
        steps: [],
        plan: null,
        answer: "Done B",
        continuations: 0,
      });
      const leftBuf = Buffer.from(leftFinish, "utf8");
      const rightBuf = Buffer.from(rightFinish, "utf8");
      let shared = 0;
      const limit = Math.min(leftBuf.length, rightBuf.length);
      while (shared < limit && leftBuf[shared] === rightBuf[shared]) shared += 1;
      assert.ok(shared >= 5_000, `finishCheckPrompt shared prefix too small: ${shared}`);

      const frameUrl = "https://embedded.example.com/checkout/widget?session=abc123";
      const frame = { id: "f1", url: frameUrl, sameOrigin: false };
      const snap = browserSnapshot({
        tabId: "t2",
        url: "https://shop.example.com",
        title: "Shop",
        revision: 1,
        focus: null,
        text: "Checkout",
        elements: [
          browserElement({ ref: "1:e1", tag: "button", role: "button", name: "Pay", frame }),
          browserElement({ ref: "1:e2", tag: "button", role: "button", name: "Cancel", frame }),
          browserElement({ ref: "1:e3", tag: "a", role: "link", name: "Help", frame }),
        ],
        diagnostics: [],
      });
      const delivered = deliverSnapshot(snap, undefined, { threadId: "th2", turnId: "tu2", full: true }, 1, () => true);
      assert.equal("frames" in delivered.payload && isDynamicRecord(delivered.payload.frames), true);
      assert.equal(
        "frames" in delivered.payload && isDynamicRecord(delivered.payload.frames) && delivered.payload.frames.f1,
        frameUrl,
      );
      assert.equal(
        "elements" in delivered.payload &&
          Array.isArray(delivered.payload.elements) &&
          delivered.payload.elements.every(
            (line) => typeof line === "string" && line.includes("frame=f1") && !line.includes("frameUrl="),
          ),
        true,
      );

      const noisy = new BrowserDiagnostics();
      noisy.add({ kind: "console", level: "info", message: "analytics ping" });
      noisy.add({ kind: "console", level: "debug", message: "hydration trace" });
      noisy.add({ kind: "console", level: "error", message: "API 503" });
      assert.equal(noisy.snapshot().diagnostics.length, 2);

      const flooded = new BrowserDiagnostics();
      for (let index = 1; index <= 8; index += 1) {
        flooded.add({ kind: "console", level: "info", message: `log-${index}` });
      }
      flooded.add({ kind: "console", level: "error", message: "fatal crash" });
      const floodedEntries = flooded.snapshot().diagnostics;
      assert.equal(floodedEntries.length, 6);
      assert.equal(floodedEntries[0]?.message, "log-4");
      assert.equal(floodedEntries.at(-1)?.message, "fatal crash");

      const errorHeavy = new BrowserDiagnostics();
      for (let index = 1; index <= 20; index += 1) {
        errorHeavy.add({ kind: "console", level: "error", message: `err-${index}` });
      }
      for (let index = 1; index <= 5; index += 1) {
        errorHeavy.add({ kind: "console", level: "info", message: `info-${index}` });
      }
      const errorHeavyEntries = errorHeavy.snapshot().diagnostics;
      assert.equal(errorHeavyEntries.length, 20);
      assert.equal(
        errorHeavyEntries.every((entry) => entry.level === "error"),
        true,
      );

      const prioritizedSteps = prioritizeRunSteps(
        [
          { stepId: "s-approval", status: "approval" as const, out: "a".repeat(80) },
          { stepId: "s-running", status: "running" as const, out: "r".repeat(80) },
          ...Array.from({ length: 12 }, (_, index) => ({
            stepId: `s-done-${index}`,
            status: "done" as const,
            out: "d".repeat(80),
          })),
          { stepId: "s-failed", status: "failed" as const, error: "boom", out: "f".repeat(80) },
        ],
        100,
        750,
      );
      const keptIds = prioritizedSteps.map((step) => step.stepId);
      assert.ok(keptIds.includes("s-failed"));
      assert.ok(keptIds.includes("s-approval"));
      assert.ok(keptIds.includes("s-running"));
      assert.ok(keptIds.indexOf("s-approval") < keptIds.indexOf("s-failed"));

      const firstLongElement = browserElement({
        ref: "1:e1",
        tag: "textarea",
        role: "textbox",
        name: "Notes",
        value: "a".repeat(500),
      });
      const editedLongElement = browserElement({
        ref: "1:e1",
        tag: "textarea",
        role: "textbox",
        name: "Notes",
        value: `${"a".repeat(499)}b`,
      });
      const longBase = browserSnapshot({
        tabId: "t3",
        url: "https://forms.example.com",
        title: "Form",
        revision: 1,
        focus: null,
        text: "Edit",
        elements: [firstLongElement],
        diagnostics: [],
      });
      const firstLong = deliverSnapshot(
        longBase,
        undefined,
        { threadId: "th3", turnId: "tu3", full: false },
        1,
        () => true,
      );
      const editedLong = deliverSnapshot(
        {
          ...longBase,
          revision: 2,
          elements: [editedLongElement],
        },
        firstLong.delivered,
        { threadId: "th3", turnId: "tu3", full: false },
        1,
        () => true,
      );
      assert.equal("diff" in editedLong.payload, true);
      assert.equal("title" in editedLong.payload, false);
      assert.equal("viewport" in editedLong.payload, false);
      assert.equal("diff" in editedLong.payload && (editedLong.payload.diff.changed?.length ?? 0), 1);
      assert.notEqual(elementBody(firstLongElement), elementBody(editedLongElement));
    },
  },
  {
    name: "TurnContext deduplicates apiReference and no-person picture notes, compact teammate framing stays parseable, routineReportCheckPrompt bounds inputs, and stepLabel reads aliased web_search",
    run: () => {
      const turnContext = new TurnContext();
      const apiRef = `<openbot_api_reference>\n${"endpoint ".repeat(500)}\n</openbot_api_reference>`;
      turnContext.set("th-api", { sectionTeammates: null }, false);
      const firstBlocks = turnContext.take(
        "th-api",
        { openBotApiReference: apiRef, openBotNoPersonWaits: false },
        false,
        "free-plan",
      );
      assert.equal(firstBlocks.includes(apiRef), true);
      assert.equal(
        firstBlocks.some((block) => block.includes("<openbot_picture_access>")),
        true,
      );

      const secondBlocks = turnContext.take(
        "th-api",
        { openBotApiReference: apiRef, openBotNoPersonWaits: true },
        false,
        "free-plan",
      );
      assert.equal(secondBlocks.includes(apiRef), false);
      assert.equal(
        secondBlocks.some((block) => block.includes("No person can answer in this turn")),
        true,
      );

      const thirdBlocks = turnContext.take(
        "th-api",
        { openBotApiReference: apiRef, openBotNoPersonWaits: true },
        false,
        "free-plan",
      );
      assert.equal(thirdBlocks.includes(apiRef), false);
      assert.equal(
        thirdBlocks.some((block) => block.includes("<openbot_picture_access>")),
        false,
      );

      const fourthBlocks = turnContext.take(
        "th-api",
        { openBotApiReference: apiRef, openBotNoPersonWaits: false },
        false,
        "free-plan",
      );
      assert.equal(
        fourthBlocks.some((block) => block.includes("a ChatGPT account with the Free plan")),
        true,
      );

      turnContext.noteCompaction("th-api");
      const afterCompactBlocks = turnContext.take(
        "th-api",
        { openBotApiReference: apiRef, openBotNoPersonWaits: false },
        false,
        "free-plan",
      );
      assert.equal(afterCompactBlocks.includes(apiRef), true);

      const deliveryContext = {
        delivery: {
          id: "del-tm-1",
          messageId: "msg-tm-1",
          recipientAgentId: "agent-b",
          sender: { kind: "agent" as const, agentId: "agent-a", name: "Alex" },
          text: "Check Q1 revenue totals.",
          attachments: [],
          status: "queued" as const,
          createdAt: "2026-12-28T10:00:00.000Z",
          updatedAt: "2026-12-28T10:00:00.000Z",
          expectsReply: true,
          replyToMessageId: null,
          position: 1,
          turnId: null,
          error: null,
        },
        managedAttachments: [],
      };
      const baseSources = {
        routineRun: null,
        snapshot: {
          agentId: "agent-b",
          threadId: "th-tm",
          activeTurnId: null,
          revision: 1,
          messages: [],
        },
        agentNames: new Map([
          ["agent-a", "Alex"],
          ["agent-b", "Mina"],
        ]),
        externalChat: null,
      };
      assert.equal(teammateProtocolKey(deliveryContext, baseSources), "teammate:request:chat");
      const fullInput = deliveryPromptInput(deliveryContext, { ...baseSources, compactTeammateProtocol: false });
      const compactInput = deliveryPromptInput(deliveryContext, { ...baseSources, compactTeammateProtocol: true });
      const fullText = fullInput
        .filter((item): item is { type: "text"; text: string } => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      const compactText = compactInput
        .filter((item): item is { type: "text"; text: string } => item.type === "text")
        .map((item) => item.text)
        .join("\n");
      assert.ok(compactText.length < fullText.length);
      const parsedCompact = teammatePrompts(compactText);
      assert.equal(parsedCompact.length, 1);
      assert.equal(parsedCompact[0]?.senderAgentId, "agent-a");
      assert.equal(parsedCompact[0]?.expectsReply, true);
      assert.equal(parsedCompact[0]?.text, "Check Q1 revenue totals.");

      const reportPrompt = routineReportCheckPrompt({
        task: "Daily ops digest",
        answer: "A".repeat(20_000),
        notes: Array.from({ length: 12 }, (_, index) => `Note-${index + 1}-${"N".repeat(3_000)}`),
      });
      assert.ok(reportPrompt.length < 20_000);
      assert.ok(!reportPrompt.includes('<earlier-text number="4">'));
      assert.ok(reportPrompt.includes('<earlier-text number="5">'));
      assert.ok(reportPrompt.includes('<earlier-text number="12">'));

      const aliasedSearch = stepLabel({
        id: "s-search",
        type: "dynamicToolCall",
        tool: "tool_call",
        arguments: { name: "openbot.web_search", args: JSON.stringify({ query: "openbot release notes" }) },
      });
      assert.equal(aliasedSearch?.includes("openbot release notes"), true);

      const manyMemories = Array.from({ length: 70 }, (_, index) => ({
        id: `m-${index}`,
        agentId: BASE_AGENT.id,
        text:
          index === 69
            ? "Older quarterly billing account id is ACME-9942 in Zurich."
            : `Routine status entry ${index} with padding ${"z".repeat(450)}`,
        origin: "automatic" as const,
        sourceTurnId: null,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
      }));
      const sidePrompt = sideQuestionPrompt(
        BASE_AGENT,
        [],
        { agentId: BASE_AGENT.id, question: "What is our quarterly billing account id in Zurich?", earlier: [] },
        null,
        undefined,
        null,
        manyMemories,
      );
      assert.ok(sidePrompt.includes("ACME-9942"));

      const manyPlaces = {
        places: Array.from({ length: 450 }, (_, index) => {
          const kind: "channel" | "private" = index % 2 === 0 ? "channel" : "private";
          return {
            id: `ch-${index}`,
            name: `channel-name-${index}-${"x".repeat(40)}`,
            kind,
            ...(index === 440 ? { readOnly: true as const } : {}),
          };
        }),
      };
      const boundedPlaces = boundPlacesResult(manyPlaces);
      assert.equal(boundedPlaces.truncated, true);
      assert.ok((boundedPlaces.omittedPlaces?.length ?? 0) > 0);
      assert.equal(
        boundedPlaces.omittedPlaces?.every((place) => place.kind === "channel" || place.kind === "private"),
        true,
      );

      const metaTools = withBoundedTools({
        jsonrpc: "2.0",
        id: 1,
        result: {
          tools: [
            {
              name: "private_widget",
              description: "Internal widget helper",
              inputSchema: { type: "object", properties: {} },
              _meta: {
                "openai/visibility": "private",
                "anthropic/maxResultSizeChars": 12000,
                unusedKey: "drop-me",
              },
            },
          ],
        },
      });
      const serializedMetaTools = JSON.stringify(metaTools);
      assert.ok(serializedMetaTools.includes('"openai/visibility":"private"'));
      assert.ok(serializedMetaTools.includes('"anthropic/maxResultSizeChars":12000'));
      assert.equal(serializedMetaTools.includes("unusedKey"), false);
    },
  },
  {
    name: "tool_search expands synonyms, scores multi-query batches independently, and tool_call suggests closest names",
    run: () => {
      const dbSearch = discoverTools(
        {
          threadId: "t1",
          turnId: "tu1",
          callId: "c1",
          namespace: "openbot",
          tool: "tool_search",
          arguments: { query: "sqlite database" },
        },
        "claude",
      );
      assert.equal(
        dbSearch.tools.some((tool) => tool.name === "openbot.list_tables" || tool.name === "openbot.query_data"),
        true,
      );
      const multi = discoverTools(
        {
          threadId: "t1",
          turnId: "tu1",
          callId: "c2",
          namespace: "openbot",
          tool: "tool_search",
          arguments: { queries: ["email", "sqlite", "crm"], limit: 6 },
        },
        "claude",
      );
      const ready = multi.tools.filter((tool) => "inputSchema" in tool).map((tool) => tool.name);
      assert.equal(
        ready.some((name) => name.includes("email")),
        true,
      );
      assert.equal(
        ready.some((name) => name.includes("table") || name.includes("data")),
        true,
      );
      assert.equal(
        ready.some((name) => name.includes("crm")),
        true,
      );
      const error = deferredCallArgumentsError(
        {
          threadId: "t1",
          turnId: "tu1",
          callId: "c3",
          namespace: "openbot",
          tool: "tool_call",
          arguments: { name: "openbot.send_email", arguments: {} },
        },
        "claude",
      );
      assert.equal(typeof error === "string" && error.includes("openbot.email_send"), true);
    },
  },
  {
    name: "withBoundedInitialize caps server instructions and McpResultPages minifies and dedupes under 36 KB",
    run: () => {
      const boundedInit = withBoundedInitialize({
        jsonrpc: "2.0",
        id: 1,
        result: {
          protocolVersion: "2025-06-18",
          instructions: `${"Important server guidance. ".repeat(200)}FINAL_SAFETY_RULE`,
        },
      });
      assert.equal(
        typeof boundedInit.result.instructions === "string" &&
          boundedInit.result.instructions.length <= 3_200 &&
          boundedInit.result.instructions.includes("FINAL_SAFETY_RULE"),
        true,
      );
      const pages = new McpResultPages();
      const obj = { items: Array.from({ length: 40 }, (_, i) => ({ id: i, label: `item-${i}`, active: true })) };
      const pretty = JSON.stringify(obj, null, 2);
      const result = pages.first(
        {
          content: [{ type: "text", text: pretty }],
          structuredContent: obj,
        },
        "scope-minify",
        false,
      );
      const textBlock = result.content[0];
      assert.equal(textBlock?.type === "text" && textBlock.text.length < pretty.length, true);
      assert.equal("structuredContent" in result, false);
    },
  },
  {
    name: "fastThreadTitle and mayRoutineDoRest short-circuit clean cases without LLM calls",
    run: () => {
      assert.equal(fastThreadTitle("Fix login redirect bug"), "Fix login redirect bug");
      assert.equal(fastThreadTitle("can you check this?"), null);
      assert.equal(fastThreadTitle("why did that fail?"), null);
      assert.equal(fastThreadTitle("https://example.com/issue/42"), null);
      assert.equal(fastThreadTitle("hello"), null);
      const weatherRoutine = {
        name: "Morning weather",
        task: "Check Berlin forecast at 8am",
        timezone: "UTC",
        scheduled: { schedule: { kind: "daily" as const, time: "08:00" }, nextRunAt: "2027-01-03T08:00:00Z" },
      };
      assert.equal(
        mayRoutineDoRest({
          request: ["Fix the TypeScript error in foo.ts"],
          openWork: ["Update the return type in foo.ts"],
          answer: "I checked foo.ts.",
          routines: [weatherRoutine],
        }),
        false,
      );
      assert.equal(
        mayRoutineDoRest({
          request: ["Keep checking the weather forecast tomorrow"],
          openWork: ["Send the Berlin forecast update"],
          answer: "I will monitor it.",
          routines: [weatherRoutine],
        }),
        true,
      );
    },
  },
  {
    name: "TurnContext persists sharedComputers and pictureAccess across resume",
    run: () => {
      const persisted = parseDeliveredTurnContext(
        JSON.parse(
          JSON.stringify(
            deliveredTurnContextFromParams(
              {
                openBotSharedComputers: `${SHARED_COMPUTERS_START}\nmac-1\n</openbot_shared_computers>`,
                pictureAccess: "free-plan",
              },
              false,
            ),
          ),
        ),
      );
      assert.ok(persisted?.sharedComputers);
      assert.equal(persisted?.pictureAccess, "free-plan");
      const tc = new TurnContext();
      tc.set("th-persist", { deliveredTurnContext: persisted }, true);
      const first = tc.take(
        "th-persist",
        {
          openBotSharedComputers: `${SHARED_COMPUTERS_START}\nmac-1\n</openbot_shared_computers>`,
          openBotPictureAccess: "free-plan",
        },
        false,
      );
      assert.equal(
        first.some((block) => block.includes(SHARED_COMPUTERS_START) || block.includes("<openbot_picture_access>")),
        false,
      );
    },
  },
];

let passed = 0;
const failures: Array<{ name: string; error: unknown }> = [];

for (const entry of CASES) {
  try {
    await entry.run();
    passed += 1;
    process.stdout.write(`ok ${entry.name}\n`);
  } catch (error) {
    failures.push({ name: entry.name, error });
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    process.stderr.write(`FAIL ${entry.name}\n${message}\n`);
  }
}

process.stdout.write(`harness invariants e2e: ${passed}/${CASES.length} passed\n`);
if (failures.length > 0) {
  process.exit(1);
}
