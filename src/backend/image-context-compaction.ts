import type { ContentBlock } from "@modelcontextprotocol/sdk/types.js";
import { type DynamicRecord, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import type { DynamicToolResult } from "./protocol";

export const IMAGE_COMPACTION_HIGH_WATER = 12;
export const IMAGE_COMPACTION_LOW_WATER = 6;
export const MAX_IMAGES_PER_TOOL_RESULT = 12;
export const IMAGE_OMITTED_PLACEHOLDER = "[earlier image omitted]";

export interface ImageCompactionOptions {
  readonly highWater?: number | undefined;
  readonly lowWater?: number | undefined;
  readonly placeholder?: string | undefined;
}

export interface ImageCountRetryLimit {
  readonly limit: number | null;
  readonly deliveryIds?: readonly string[] | undefined;
}

const UNTOUCHED_ROLES: ReadonlySet<string> = new Set(["assistant", "model", "system", "developer"]);
const NESTED_TOOL_RESULT_TYPES: ReadonlySet<string> = new Set(["tool_result", "tool-result"]);

function isImageMime(value: unknown): boolean {
  return isString(value) && value.toLowerCase().startsWith("image/");
}

function isImagePart(part: unknown): part is DynamicRecord {
  if (!isDynamicRecord(part)) return false;
  const { type } = part;
  if (type === "image" || type === "image_url" || type === "input_image" || type === "inputImage") return true;
  if (type === "file") return isImageMime(part.mime) || isImageMime(part.mediaType) || isImageMime(part.mimeType);
  if (isDynamicRecord(part.inlineData) && isImageMime(part.inlineData.mimeType)) return true;
  if (isDynamicRecord(part.inline_data) && isImageMime(part.inline_data.mime_type)) return true;
  return false;
}

function isToolResultBlock(part: unknown): boolean {
  if (!isDynamicRecord(part)) return false;
  if (isString(part.type) && NESTED_TOOL_RESULT_TYPES.has(part.type)) return true;
  return isDynamicRecord(part.functionResponse) || isDynamicRecord(part.function_response);
}

function placeholderForPart(part: DynamicRecord, placeholder: string): DynamicRecord {
  if (part.type === "input_image") return { type: "input_text", text: placeholder };
  if (part.type === "inputImage") return { type: "inputText", text: placeholder };
  if (part.type === undefined && (isDynamicRecord(part.inlineData) || isDynamicRecord(part.inline_data)))
    return { text: placeholder };
  return { type: "text", text: placeholder };
}

function cloneWithPatch<T>(value: T, patch: DynamicRecord): T {
  const prototype: DynamicRecord | null = Object.getPrototypeOf(value);
  return Object.assign(Object.create(prototype), value, patch);
}

function latestUserPromptIndex(messages: readonly unknown[]): number {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!isDynamicRecord(message) || message.role !== "user") continue;
    const list = Array.isArray(message.content) ? message.content : Array.isArray(message.parts) ? message.parts : null;
    if (list !== null && list.length > 0 && list.every(isToolResultBlock)) continue;
    return index;
  }
  return -1;
}

export function evictionCountForEpoch(evictableCount: number, highWater: number, lowWater: number): number {
  if (evictableCount <= 0) return 0;
  const high = Math.max(0, Math.floor(highWater));
  if (evictableCount <= high) return 0;
  if (high === 0) return evictableCount;
  const clampedLow = Math.max(0, Math.floor(lowWater));
  const effLow = clampedLow < high ? clampedLow : Math.floor(high / 2);
  const step = high - effLow;
  return Math.floor((evictableCount - 1 - effLow) / step) * step;
}

interface SlotCounter {
  nextId: number;
  protectedIds: number[];
  evictableIds: number[];
  hasCurrentTurnToolImage: boolean;
}

function countSlotsInParts(
  parts: readonly unknown[],
  isProtectedScope: boolean,
  isCurrentTurnTool: boolean,
  state: SlotCounter,
): void {
  for (const part of parts) {
    if (isImagePart(part)) {
      const id = state.nextId++;
      if (isProtectedScope) state.protectedIds.push(id);
      else {
        state.evictableIds.push(id);
        if (isCurrentTurnTool) state.hasCurrentTurnToolImage = true;
      }
      continue;
    }
    if (!isDynamicRecord(part)) continue;
    if (isString(part.type) && NESTED_TOOL_RESULT_TYPES.has(part.type)) {
      if (Array.isArray(part.content)) countSlotsInParts(part.content, false, isCurrentTurnTool, state);
      if (Array.isArray(part.output)) countSlotsInParts(part.output, false, isCurrentTurnTool, state);
    }
    if (isDynamicRecord(part.functionResponse) && Array.isArray(part.functionResponse.parts))
      countSlotsInParts(part.functionResponse.parts, false, isCurrentTurnTool, state);
    if (isDynamicRecord(part.function_response) && Array.isArray(part.function_response.parts))
      countSlotsInParts(part.function_response.parts, false, isCurrentTurnTool, state);
  }
}

function rewriteFunctionResponse(
  fnResponse: DynamicRecord,
  evicted: ReadonlySet<number>,
  placeholder: string,
  cursor: { id: number },
): DynamicRecord {
  if (!Array.isArray(fnResponse.parts)) return fnResponse;
  let removed = 0;
  const kept: unknown[] = [];
  for (const part of fnResponse.parts) {
    if (isImagePart(part)) {
      const id = cursor.id++;
      if (evicted.has(id)) {
        removed += 1;
        continue;
      }
    }
    kept.push(part);
  }
  if (removed === 0) return fnResponse;
  const baseResponse = isDynamicRecord(fnResponse.response) ? fnResponse.response : {};
  const nextResponse: DynamicRecord = { ...baseResponse, imageCompactionNote: placeholder };
  const { parts: _omitted, ...withoutParts } = fnResponse;
  const prototype: DynamicRecord | null = Object.getPrototypeOf(fnResponse);
  return Object.assign(
    Object.create(prototype),
    withoutParts,
    kept.length > 0 ? { response: nextResponse, parts: kept } : { response: nextResponse },
  );
}

function rewriteParts(
  parts: readonly unknown[],
  evicted: ReadonlySet<number>,
  placeholder: string,
  cursor: { id: number },
): readonly unknown[] {
  let changed = false;
  const next = parts.map((part) => {
    if (isImagePart(part)) {
      const id = cursor.id++;
      if (!evicted.has(id)) return part;
      changed = true;
      return placeholderForPart(part, placeholder);
    }
    if (!isDynamicRecord(part)) return part;
    let updated: DynamicRecord = part;
    if (isString(part.type) && NESTED_TOOL_RESULT_TYPES.has(part.type)) {
      if (Array.isArray(part.content)) {
        const content = rewriteParts(part.content, evicted, placeholder, cursor);
        if (content !== part.content) updated = cloneWithPatch(updated, { content });
      }
      if (Array.isArray(part.output)) {
        const output = rewriteParts(part.output, evicted, placeholder, cursor);
        if (output !== part.output) updated = cloneWithPatch(updated, { output });
      }
    }
    if (isDynamicRecord(part.functionResponse) && Array.isArray(part.functionResponse.parts)) {
      const nextResponse = rewriteFunctionResponse(part.functionResponse, evicted, placeholder, cursor);
      if (nextResponse !== part.functionResponse) updated = cloneWithPatch(updated, { functionResponse: nextResponse });
    }
    if (isDynamicRecord(part.function_response) && Array.isArray(part.function_response.parts)) {
      const nextResponse = rewriteFunctionResponse(part.function_response, evicted, placeholder, cursor);
      if (nextResponse !== part.function_response)
        updated = cloneWithPatch(updated, { function_response: nextResponse });
    }
    if (updated !== part) changed = true;
    return updated;
  });
  return changed ? next : parts;
}

function messageArrayKeys(message: DynamicRecord): readonly ("content" | "parts" | "output")[] {
  const keys: ("content" | "parts" | "output")[] = [];
  if (Array.isArray(message.content)) keys.push("content");
  if (Array.isArray(message.parts)) keys.push("parts");
  if (message.type === "function_call_output" && Array.isArray(message.output)) keys.push("output");
  return keys;
}

export function compactMessageImages<T>(messages: readonly T[], options: ImageCompactionOptions = {}): readonly T[] {
  if (!Array.isArray(messages) || messages.length === 0) return messages;
  const highWater = Math.max(0, Math.floor(options.highWater ?? IMAGE_COMPACTION_HIGH_WATER));
  const lowWater = Math.max(0, Math.floor(options.lowWater ?? IMAGE_COMPACTION_LOW_WATER));
  const placeholder = options.placeholder ?? IMAGE_OMITTED_PLACEHOLDER;
  const latestUser = latestUserPromptIndex(messages);
  const counter: SlotCounter = { nextId: 0, protectedIds: [], evictableIds: [], hasCurrentTurnToolImage: false };
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    if (!isDynamicRecord(message)) continue;
    if (isString(message.role) && UNTOUCHED_ROLES.has(message.role)) continue;
    const isProtected = index === latestUser;
    const isCurrentTurnTool = latestUser >= 0 && index >= latestUser;
    for (const key of messageArrayKeys(message)) {
      const list = message[key];
      if (Array.isArray(list)) countSlotsInParts(list, isProtected && key !== "output", isCurrentTurnTool, counter);
    }
  }
  const total = counter.protectedIds.length + counter.evictableIds.length;
  if (total <= highWater) return messages;
  const maxProtected = counter.hasCurrentTurnToolImage ? Math.max(0, highWater - 1) : highWater;
  const protectedEvict = Math.max(0, counter.protectedIds.length - maxProtected);
  const keptProtected = counter.protectedIds.length - protectedEvict;
  const evictableHigh = Math.max(0, highWater - keptProtected);
  const evictableEvict = evictionCountForEpoch(counter.evictableIds.length, evictableHigh, lowWater);
  const evicted = new Set<number>([
    ...counter.evictableIds.slice(0, evictableEvict),
    ...counter.protectedIds.slice(0, protectedEvict),
  ]);
  if (evicted.size === 0) return messages;
  const cursor = { id: 0 };
  let changed = false;
  const next: T[] = messages.map((message) => {
    const record = isDynamicRecord(message) ? message : null;
    if (record === null) return message;
    if (isString(record.role) && UNTOUCHED_ROLES.has(record.role)) return message;
    const keys = messageArrayKeys(record);
    if (keys.length === 0) return message;
    let updated: T = message;
    for (const key of keys) {
      const list = record[key];
      if (!Array.isArray(list)) continue;
      const rewritten = rewriteParts(list, evicted, placeholder, cursor);
      if (rewritten !== list) updated = cloneWithPatch(updated, { [key]: rewritten });
    }
    if (updated !== message) changed = true;
    return updated;
  });
  return changed ? next : messages;
}

export function compactPayloadImages<T extends DynamicRecord>(payload: T, options: ImageCompactionOptions = {}): T {
  let updated: T = payload;
  for (const field of ["messages", "input", "contents"] as const) {
    const list = payload[field];
    if (!Array.isArray(list)) continue;
    const compacted = compactMessageImages(list, options);
    if (compacted !== list) updated = cloneWithPatch(updated, { [field]: compacted });
  }
  return updated;
}

export function capDynamicToolResultImages(
  items: DynamicToolResult["contentItems"],
  maxImages = MAX_IMAGES_PER_TOOL_RESULT,
  placeholder = IMAGE_OMITTED_PLACEHOLDER,
): DynamicToolResult["contentItems"] {
  const limit = Math.max(0, Math.floor(maxImages));
  let imageCount = 0;
  for (const item of items) if (item.type === "inputImage") imageCount += 1;
  if (imageCount <= limit) return items;
  let toEvict = imageCount - limit;
  return items.map((item) => {
    if (toEvict > 0 && item.type === "inputImage") {
      toEvict -= 1;
      return { type: "inputText", text: placeholder };
    }
    return item;
  });
}

export function capMcpContentImages(
  items: readonly ContentBlock[],
  maxImages = MAX_IMAGES_PER_TOOL_RESULT,
  placeholder = IMAGE_OMITTED_PLACEHOLDER,
): readonly ContentBlock[] {
  const limit = Math.max(0, Math.floor(maxImages));
  let imageCount = 0;
  for (const item of items) if (item.type === "image") imageCount += 1;
  if (imageCount <= limit) return items;
  let toEvict = imageCount - limit;
  return items.map((item): ContentBlock => {
    if (toEvict > 0 && item.type === "image") {
      toEvict -= 1;
      return { type: "text", text: placeholder };
    }
    return item;
  });
}

export function prunePromptImages<T extends { readonly type: string }>(
  input: readonly T[],
  maxImages: number,
  placeholder = IMAGE_OMITTED_PLACEHOLDER,
): readonly (T | { readonly type: "text"; readonly text: string })[] {
  const limit = Math.max(0, Math.floor(maxImages));
  let imageCount = 0;
  for (const item of input) if (item.type === "localImage") imageCount += 1;
  if (imageCount <= limit) return input;
  let toEvict = imageCount - limit;
  return input.map((item) => {
    if (toEvict > 0 && item.type === "localImage") {
      toEvict -= 1;
      return { type: "text" as const, text: placeholder };
    }
    return item;
  });
}

export const COMPACT_IMAGE_CONTEXT_SOURCE = `const IMAGE_COMPACTION_HIGH_WATER = ${IMAGE_COMPACTION_HIGH_WATER};
const IMAGE_COMPACTION_LOW_WATER = ${IMAGE_COMPACTION_LOW_WATER};
const IMAGE_OMITTED_PLACEHOLDER = ${JSON.stringify(IMAGE_OMITTED_PLACEHOLDER)};
const UNTOUCHED_ROLES = new Set(["assistant", "model", "system", "developer"]);
const NESTED_TOOL_RESULT_TYPES = new Set(["tool_result", "tool-result"]);

const isObj = (value) => typeof value === "object" && value !== null && !Array.isArray(value);
const isImageMime = (value) => typeof value === "string" && value.toLowerCase().startsWith("image/");
const isImagePart = (part) => {
  if (!isObj(part)) return false;
  const type = part.type;
  if (type === "image" || type === "image_url" || type === "input_image" || type === "inputImage") return true;
  if (type === "file") return isImageMime(part.mime) || isImageMime(part.mediaType) || isImageMime(part.mimeType);
  if (isObj(part.inlineData) && isImageMime(part.inlineData.mimeType)) return true;
  if (isObj(part.inline_data) && isImageMime(part.inline_data.mime_type)) return true;
  return false;
};
const isToolResultBlock = (part) =>
  isObj(part) &&
  ((typeof part.type === "string" && NESTED_TOOL_RESULT_TYPES.has(part.type)) ||
    isObj(part.functionResponse) ||
    isObj(part.function_response));
const placeholderForPart = (part, placeholder) => {
  if (part.type === "input_image") return { type: "input_text", text: placeholder };
  if (part.type === "inputImage") return { type: "inputText", text: placeholder };
  if (part.type === undefined && (isObj(part.inlineData) || isObj(part.inline_data))) return { text: placeholder };
  return { type: "text", text: placeholder };
};
const cloneWithPatch = (value, patch) => Object.assign(Object.create(Object.getPrototypeOf(value)), value, patch);
const latestUserPromptIndex = (messages) => {
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (!isObj(message) || message.role !== "user") continue;
    const list = Array.isArray(message.content) ? message.content : Array.isArray(message.parts) ? message.parts : null;
    if (list !== null && list.length > 0 && list.every(isToolResultBlock)) continue;
    return index;
  }
  return -1;
};
const evictionCountForEpoch = (evictableCount, highWater, lowWater) => {
  if (evictableCount <= 0) return 0;
  const high = Math.max(0, Math.floor(highWater));
  if (evictableCount <= high) return 0;
  if (high === 0) return evictableCount;
  const clampedLow = Math.max(0, Math.floor(lowWater));
  const effLow = clampedLow < high ? clampedLow : Math.floor(high / 2);
  const step = high - effLow;
  return Math.floor((evictableCount - 1 - effLow) / step) * step;
};
const countSlotsInParts = (parts, isProtectedScope, isCurrentTurnTool, state) => {
  for (const part of parts) {
    if (isImagePart(part)) {
      const id = state.nextId++;
      if (isProtectedScope) state.protectedIds.push(id);
      else {
        state.evictableIds.push(id);
        if (isCurrentTurnTool) state.hasCurrentTurnToolImage = true;
      }
      continue;
    }
    if (!isObj(part)) continue;
    if (typeof part.type === "string" && NESTED_TOOL_RESULT_TYPES.has(part.type)) {
      if (Array.isArray(part.content)) countSlotsInParts(part.content, false, isCurrentTurnTool, state);
      if (Array.isArray(part.output)) countSlotsInParts(part.output, false, isCurrentTurnTool, state);
    }
    if (isObj(part.functionResponse) && Array.isArray(part.functionResponse.parts))
      countSlotsInParts(part.functionResponse.parts, false, isCurrentTurnTool, state);
    if (isObj(part.function_response) && Array.isArray(part.function_response.parts))
      countSlotsInParts(part.function_response.parts, false, isCurrentTurnTool, state);
  }
};
const rewriteFunctionResponse = (fnResponse, evicted, placeholder, cursor) => {
  if (!Array.isArray(fnResponse.parts)) return fnResponse;
  let removed = 0;
  const kept = [];
  for (const part of fnResponse.parts) {
    if (isImagePart(part)) {
      const id = cursor.id++;
      if (evicted.has(id)) {
        removed += 1;
        continue;
      }
    }
    kept.push(part);
  }
  if (removed === 0) return fnResponse;
  const baseResponse = isObj(fnResponse.response) ? fnResponse.response : {};
  const next = cloneWithPatch(fnResponse, { response: { ...baseResponse, imageCompactionNote: placeholder } });
  if (kept.length > 0) next.parts = kept;
  else delete next.parts;
  return next;
};
const rewriteParts = (parts, evicted, placeholder, cursor) => {
  let changed = false;
  const next = parts.map((part) => {
    if (isImagePart(part)) {
      const id = cursor.id++;
      if (!evicted.has(id)) return part;
      changed = true;
      return placeholderForPart(part, placeholder);
    }
    if (!isObj(part)) return part;
    let updated = part;
    if (typeof part.type === "string" && NESTED_TOOL_RESULT_TYPES.has(part.type)) {
      if (Array.isArray(part.content)) {
        const content = rewriteParts(part.content, evicted, placeholder, cursor);
        if (content !== part.content) updated = cloneWithPatch(updated, { content });
      }
      if (Array.isArray(part.output)) {
        const output = rewriteParts(part.output, evicted, placeholder, cursor);
        if (output !== part.output) updated = cloneWithPatch(updated, { output });
      }
    }
    if (isObj(part.functionResponse) && Array.isArray(part.functionResponse.parts)) {
      const nextResponse = rewriteFunctionResponse(part.functionResponse, evicted, placeholder, cursor);
      if (nextResponse !== part.functionResponse) updated = cloneWithPatch(updated, { functionResponse: nextResponse });
    }
    if (isObj(part.function_response) && Array.isArray(part.function_response.parts)) {
      const nextResponse = rewriteFunctionResponse(part.function_response, evicted, placeholder, cursor);
      if (nextResponse !== part.function_response)
        updated = cloneWithPatch(updated, { function_response: nextResponse });
    }
    if (updated !== part) changed = true;
    return updated;
  });
  return changed ? next : parts;
};
const messageArrayKeys = (message) => {
  const keys = [];
  if (Array.isArray(message.content)) keys.push("content");
  if (Array.isArray(message.parts)) keys.push("parts");
  if (message.type === "function_call_output" && Array.isArray(message.output)) keys.push("output");
  return keys;
};
const compactMessageImages = (
  messages,
  highWater = IMAGE_COMPACTION_HIGH_WATER,
  lowWater = IMAGE_COMPACTION_LOW_WATER,
  placeholder = IMAGE_OMITTED_PLACEHOLDER,
) => {
  if (!Array.isArray(messages) || messages.length === 0) return messages;
  const high = Math.max(0, Math.floor(highWater));
  const low = Math.max(0, Math.floor(lowWater));
  const latestUser = latestUserPromptIndex(messages);
  const counter = { nextId: 0, protectedIds: [], evictableIds: [], hasCurrentTurnToolImage: false };
  for (let index = 0; index < messages.length; index += 1) {
    const message = messages[index];
    if (!isObj(message) || (typeof message.role === "string" && UNTOUCHED_ROLES.has(message.role))) continue;
    const isProtected = index === latestUser;
    const isCurrentTurnTool = latestUser >= 0 && index >= latestUser;
    for (const key of messageArrayKeys(message)) {
      countSlotsInParts(message[key], isProtected && key !== "output", isCurrentTurnTool, counter);
    }
  }
  const total = counter.protectedIds.length + counter.evictableIds.length;
  if (total <= high) return messages;
  const maxProtected = counter.hasCurrentTurnToolImage ? Math.max(0, high - 1) : high;
  const protectedEvict = Math.max(0, counter.protectedIds.length - maxProtected);
  const keptProtected = counter.protectedIds.length - protectedEvict;
  const evictableHigh = Math.max(0, high - keptProtected);
  const evictableEvict = evictionCountForEpoch(counter.evictableIds.length, evictableHigh, low);
  const evicted = new Set([
    ...counter.evictableIds.slice(0, evictableEvict),
    ...counter.protectedIds.slice(0, protectedEvict),
  ]);
  if (evicted.size === 0) return messages;
  const cursor = { id: 0 };
  let changed = false;
  const next = messages.map((message) => {
    if (!isObj(message) || (typeof message.role === "string" && UNTOUCHED_ROLES.has(message.role))) return message;
    const keys = messageArrayKeys(message);
    if (keys.length === 0) return message;
    let updated = message;
    for (const key of keys) {
      const rewritten = rewriteParts(message[key], evicted, placeholder, cursor);
      if (rewritten !== message[key]) updated = cloneWithPatch(updated, { [key]: rewritten });
    }
    if (updated !== message) changed = true;
    return updated;
  });
  return changed ? next : messages;
};
const compactPayloadImages = (
  payload,
  highWater = IMAGE_COMPACTION_HIGH_WATER,
  lowWater = IMAGE_COMPACTION_LOW_WATER,
  placeholder = IMAGE_OMITTED_PLACEHOLDER,
) => {
  if (!isObj(payload)) return payload;
  let updated = payload;
  for (const field of ["messages", "input", "contents"]) {
    if (!Array.isArray(payload[field])) continue;
    const compacted = compactMessageImages(payload[field], highWater, lowWater, placeholder);
    if (compacted !== payload[field]) updated = cloneWithPatch(updated, { [field]: compacted });
  }
  return updated;
};
const capToolResultImages = (items, maxImages = IMAGE_COMPACTION_HIGH_WATER, placeholder = IMAGE_OMITTED_PLACEHOLDER) => {
  if (!Array.isArray(items) || items.length === 0) return items;
  const limit = Math.max(0, Math.floor(maxImages));
  let imageCount = 0;
  for (const item of items) if (isImagePart(item)) imageCount += 1;
  if (imageCount <= limit) return items;
  let toEvict = imageCount - limit;
  return items.map((item) => {
    if (toEvict > 0 && isImagePart(item)) {
      toEvict -= 1;
      return placeholderForPart(item, placeholder);
    }
    return item;
  });
};
`;
