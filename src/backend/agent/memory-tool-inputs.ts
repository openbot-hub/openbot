import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { z } from "zod";

const memoryId = z.string().min(1).max(INPUT_LIMITS.identifier);

const searchMemoriesInput = z.strictObject({
  query: z.string().trim().min(1).max(256),
  limit: z.number().int().min(1).max(10).optional(),
});

export const searchMemoriesArguments = searchMemoriesInput.extend({
  limit: z
    .number()
    .int()
    .optional()
    .transform((limit) => (limit === undefined ? undefined : Math.min(Math.max(limit, 1), 10))),
});

export const listMemoriesInput = z.strictObject({
  after: memoryId.nullable().optional(),
});

export const setMemoryInclusionInput = z.strictObject({
  changes: z
    .array(
      z.strictObject({
        memoryId,
        inclusion: z.enum(["essential", "searchable"]),
        expectedRevision: z.number().int().min(0),
      }),
    )
    .min(1)
    .max(25),
});

export const MEMORY_RECALL_TOOL_DEFINITIONS = [
  {
    name: "search_memories",
    description: "Search memories (plain words).",
    shape: searchMemoriesInput.shape,
  },
  {
    name: "list_memories",
    description: "List a page of saved memories (pass nextCursor as after).",
    shape: listMemoriesInput.shape,
  },
  {
    name: "set_memory_inclusion",
    description:
      "Stage essential vs searchable memory inclusion using revision from search_memories/list_memories (commits at turn end; never deletes).",
    shape: setMemoryInclusionInput.shape,
  },
];
