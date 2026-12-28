import { AGENT_PROVIDERS, AGENT_REASONING_EFFORTS, CONVERSATION_SUBAGENT_TITLE_LIMIT } from "@openbot/contracts/ipc";
import { z } from "zod";

export const DELEGATE_TASK_TOOL = "delegate_task";

export const DELEGATE_TASK_ROLES = ["implementation", "research", "review", "design", "test", "general"] as const;
export type DelegateTaskRole = (typeof DELEGATE_TASK_ROLES)[number];

export const delegateTaskToolSchema = z.strictObject({
  task: z
    .string()
    .trim()
    .min(1)
    .max(12_000)
    .describe("Self-contained subtask prompt. Worker has no parent chat history. Never include secrets."),
  title: z
    .string()
    .trim()
    .min(1)
    .max(CONVERSATION_SUBAGENT_TITLE_LIMIT)
    .optional()
    .describe(
      "Short task label shown in the subagent card. Omit provider/model names; OpenBot shows the provider icon.",
    ),
  role: z
    .enum(DELEGATE_TASK_ROLES)
    .optional()
    .describe("Subagent role. research and review run read-only without file edits."),
  provider: z
    .enum(AGENT_PROVIDERS)
    .optional()
    .describe("Target connected provider id from openbot.list_models. Omit to use your provider or infer from model."),
  model: z
    .string()
    .trim()
    .min(1)
    .max(160)
    .optional()
    .describe("Target model id from openbot.list_models. Omit to use the provider's default model."),
  reasoningEffort: z
    .enum(AGENT_REASONING_EFFORTS)
    .optional()
    .describe("Optional reasoning effort supported by the chosen model."),
  tools: z.boolean().optional().describe("Default true. Set false for fast pure reasoning without workspace tools."),
});

export type DelegateTaskInput = z.infer<typeof delegateTaskToolSchema>;
