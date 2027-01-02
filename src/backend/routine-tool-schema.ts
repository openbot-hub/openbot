import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import {
  ROUTINE_CHECK_SCRIPT_NAME_LIMIT,
  ROUTINE_LIMIT_POLICIES,
  ROUTINE_MISSED_POLICIES,
  ROUTINE_RUN_PLACES,
} from "@openbot/contracts/ipc";
import { z } from "zod";
import { WEBHOOK_EVENT_TYPE_MAX_LENGTH, WEBHOOK_FILTERS_LIMIT } from "./webhook-trigger";

const ROUTINE_TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d$/;

const routineTimeSchema = z.string().regex(ROUTINE_TIME_PATTERN);
const routineDaySelectionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("every-day") }).strict(),
  z.object({ kind: z.literal("days-of-week"), days: z.array(z.number().int().min(0).max(6)).min(1) }).strict(),
  z.object({ kind: z.literal("days-of-month"), days: z.array(z.number().int().min(1).max(31)).min(1) }).strict(),
]);
const routineTimeSelectionSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("at-time"), time: routineTimeSchema }).strict(),
  z
    .object({
      kind: z.literal("every"),
      amount: z.number().int().min(1).max(100_000),
      unit: z.enum(["minutes", "hours"]),
    })
    .strict(),
]);

export const routineScheduleZodSchema = z
  .discriminatedUnion("kind", [
    z.object({ kind: z.literal("hourly"), minute: z.number().int().min(0).max(59) }).strict(),
    z.object({ kind: z.literal("daily"), time: routineTimeSchema }).strict(),
    z.object({ kind: z.literal("weekdays"), time: routineTimeSchema }).strict(),
    z.object({ kind: z.literal("weekly"), weekday: z.number().int().min(0).max(6), time: routineTimeSchema }).strict(),
    z.object({ kind: z.literal("monthly"), day: z.number().int().min(1).max(31), time: routineTimeSchema }).strict(),
    z
      .object({
        kind: z.literal("interval"),
        amount: z.number().int().min(1).max(100_000),
        unit: z.enum(["minutes", "hours", "days"]),
        anchorAt: z.string().describe("ISO 8601 anchor."),
      })
      .strict(),
    z
      .object({
        kind: z.literal("advanced"),
        months: z.array(z.number().int().min(1).max(12)).min(1),
        days: routineDaySelectionSchema,
        time: routineTimeSelectionSchema,
      })
      .strict(),
    z.object({ kind: z.literal("custom"), expression: z.string().min(1).max(INPUT_LIMITS.routineCron) }).strict(),
    z
      .object({
        kind: z.literal("once"),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .describe("YYYY-MM-DD"),
        time: routineTimeSchema,
      })
      .strict(),
  ])
  .describe("HH:mm local; weekday 0=Sun..6=Sat; >=3 min.");

export const advertisedRoutineScheduleZodSchema = z
  .strictObject({
    kind: z.enum(["hourly", "daily", "weekdays", "weekly", "monthly", "interval", "advanced", "custom", "once"]),
    minute: z.number().int().optional(),
    time: z
      .unknown()
      .optional()
      .describe(
        "HH:mm local, or for advanced: {kind:'at-time',time:'HH:mm'}|{kind:'every',amount,unit:'minutes'|'hours'}.",
      ),
    weekday: z.number().int().optional(),
    day: z.number().int().optional(),
    amount: z.number().int().optional(),
    unit: z.enum(["minutes", "hours", "days"]).optional().describe("For interval."),
    anchorAt: z.string().optional().describe("ISO 8601 anchor (for interval)."),
    months: z.array(z.number().int()).optional(),
    days: z
      .strictObject({
        kind: z.enum(["every-day", "days-of-week", "days-of-month"]),
        days: z.array(z.number().int()).optional(),
      })
      .optional()
      .describe("For advanced."),
    expression: z.string().optional().describe("Cron expression (for custom)."),
    date: z.string().optional().describe("YYYY-MM-DD (for once)."),
  })
  .describe(
    "HH:mm,>=3m,0=Sun: hourly(minute),daily/weekdays(time),weekly(weekday,time),monthly(day,time),interval(amount,unit,anchorAt),advanced(months,days,time),custom(expression),once(date,time).",
  );

export const ROUTINE_INSTRUCTION_RULE = "Self-contained: tools, tabs, steps, report target, quiet rule.";

export const routineInstructionZodSchema = z
  .string()
  .min(1)
  .max(INPUT_LIMITS.routineInstruction)
  .describe(ROUTINE_INSTRUCTION_RULE);

export const routineLimitPolicyZodSchema = z.enum(ROUTINE_LIMIT_POLICIES);

export const routineMissedPolicyZodSchema = z.enum(ROUTINE_MISSED_POLICIES);

export const routineMissedPolicyUpdateZodSchema = z.enum(ROUTINE_MISSED_POLICIES);

export const routineRunPlaceZodSchema = z.enum(ROUTINE_RUN_PLACES);

const ROUTINE_CHECK_SCRIPT_RULE = "scripts/ executable.";

const routineCheckScriptNameZodSchema = z
  .string()
  .min(1)
  .max(ROUTINE_CHECK_SCRIPT_NAME_LIMIT)
  .regex(/^[A-Za-z0-9_][A-Za-z0-9._-]*$/u);

export const routineCheckScriptZodSchema = routineCheckScriptNameZodSchema.describe(ROUTINE_CHECK_SCRIPT_RULE);

export const routineCheckScriptUpdateZodSchema = routineCheckScriptNameZodSchema
  .or(z.literal(""))
  .nullable()
  .describe("scripts/ file; null removes.");

export const webhookEventTypeZodSchema = z.string().min(1).max(WEBHOOK_EVENT_TYPE_MAX_LENGTH).nullable();

export const webhookFiltersZodSchema = z
  .array(
    z
      .object({
        pointer: z.string().max(2048),
        value: z.union([z.string(), z.number(), z.boolean(), z.null()]),
      })
      .strict(),
  )
  .max(WEBHOOK_FILTERS_LIMIT);

export const advertisedWebhookFiltersZodSchema = z
  .array(
    z.strictObject({
      pointer: z.string().describe('JSON Pointer into "data", e.g. /foo/bar ("" for all).'),
      value: z.unknown().describe("Scalar value (string, number, boolean, or null)."),
    }),
  )
  .describe("All filters must match.");
