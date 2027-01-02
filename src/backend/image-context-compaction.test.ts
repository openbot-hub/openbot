import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { type DynamicRecord, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { afterAll, describe, expect, it } from "vitest";
import { imageCountDiagnosticLimit, isImageCountDiagnostic } from "./agent/provider-diagnostics";
import {
  capDynamicToolResultImages,
  capMcpContentImages,
  compactMessageImages,
  compactPayloadImages,
  evictionCountForEpoch,
  IMAGE_COMPACTION_HIGH_WATER,
  IMAGE_COMPACTION_LOW_WATER,
  IMAGE_OMITTED_PLACEHOLDER,
  prunePromptImages,
} from "./image-context-compaction";
import { OPENCODE_IMAGE_COMPACTION_PLUGIN } from "./opencode-image-compaction-plugin";
import { writePiImageCompactionExtension } from "./pi-image-compaction";

interface PiMessage {
  role: "user" | "assistant" | "toolResult" | "system";
  content: Array<
    | { type: "text"; text: string }
    | { type: "image"; data: string; mimeType: string }
    | { type: "thinking"; thinking: string }
    | { type: "toolCall"; id: string; name: string; arguments: Record<string, string> }
  >;
  toolCallId?: string;
  toolName?: string;
}

function countImages(messages: readonly unknown[]) {
  let count = 0;
  const walk = (value: unknown): void => {
    if (Array.isArray(value)) {
      for (const item of value) walk(item);
      return;
    }
    if (!isDynamicRecord(value)) return;
    if (
      value.type === "image" ||
      value.type === "image_url" ||
      value.type === "input_image" ||
      value.type === "inputImage" ||
      (value.type === "file" && isString(value.mediaType) && value.mediaType.startsWith("image/")) ||
      isDynamicRecord(value.inlineData)
    ) {
      count += 1;
      return;
    }
    for (const child of Object.values(value)) walk(child);
  };
  walk(messages);
  return count;
}

function toolScreenshotStep(step: number): PiMessage[] {
  return [
    {
      role: "assistant",
      content: [
        { type: "thinking", thinking: `Inspect step ${step}` },
        { type: "toolCall", id: `call-${step}`, name: "screenshot", arguments: { step: String(step) } },
      ],
    },
    {
      role: "toolResult",
      toolCallId: `call-${step}`,
      toolName: "screenshot",
      content: [
        { type: "text", text: `captured step ${step}` },
        { type: "image", data: `BASE64_STEP_${step}`, mimeType: "image/jpeg" },
      ],
    },
  ];
}

const tempFolders: string[] = [];

afterAll(async () => {
  await Promise.all(tempFolders.map((folder) => rm(folder, { recursive: true, force: true })));
});

describe("evictionCountForEpoch", () => {
  it("keeps eviction constant across each epoch step and bounds remaining images <= highWater", () => {
    const high = 12;
    const low = 6;
    for (let total = 0; total <= 100; total += 1) {
      const evicted = evictionCountForEpoch(total, high, low);
      const kept = total - evicted;
      expect(kept).toBeLessThanOrEqual(high);
      if (total > high) expect(kept).toBeGreaterThanOrEqual(low + 1);
    }
    expect(evictionCountForEpoch(12, 12, 6)).toBe(0);
    expect(evictionCountForEpoch(13, 12, 6)).toBe(6);
    expect(evictionCountForEpoch(18, 12, 6)).toBe(6);
    expect(evictionCountForEpoch(19, 12, 6)).toBe(12);
    expect(evictionCountForEpoch(1, 1, 0)).toBe(0);
    expect(evictionCountForEpoch(2, 1, 0)).toBe(1);
    expect(evictionCountForEpoch(5, 4, 6)).toBe(2);
    expect(evictionCountForEpoch(6, 4, 6)).toBe(2);
    expect(evictionCountForEpoch(7, 4, 6)).toBe(4);
  });
});

describe("compactMessageImages", () => {
  it("keeps a 100-screenshot agent loop bounded <= highWater with byte-identical prefixes within each epoch", () => {
    const history: PiMessage[] = [{ role: "user", content: [{ type: "text", text: "Scroll through the feed." }] }];
    let previousCompacted: readonly PiMessage[] = history;
    let prefixChanges = 0;

    for (let step = 1; step <= 100; step += 1) {
      history.push(...toolScreenshotStep(step));
      const compacted = compactMessageImages(history, {
        highWater: IMAGE_COMPACTION_HIGH_WATER,
        lowWater: IMAGE_COMPACTION_LOW_WATER,
      });

      const liveImages = countImages(compacted);
      expect(liveImages).toBeLessThanOrEqual(IMAGE_COMPACTION_HIGH_WATER);

      if (step <= IMAGE_COMPACTION_HIGH_WATER) {
        expect(compacted).toBe(history);
      } else {
        expect(liveImages).toBeGreaterThanOrEqual(IMAGE_COMPACTION_LOW_WATER + 1);
      }

      if (step > 1) {
        const previousPrefix = JSON.stringify(previousCompacted);
        const currentPrefix = JSON.stringify(compacted.slice(0, previousCompacted.length));
        if (previousPrefix !== currentPrefix) prefixChanges += 1;
      }
      previousCompacted = compacted;
    }

    // 100 steps with highWater=12, lowWater=6 (step=6) only shifts epochs at steps 13, 19, 25, ..., 97 (15 shifts).
    expect(prefixChanges).toBe(15);
  });

  it("prioritizes current-turn user-attached images over older tool-result screenshots and leaves text/assistant blocks untouched", () => {
    const assistantMsg: PiMessage = {
      role: "assistant",
      content: [
        { type: "thinking", thinking: "Need to verify button location" },
        { type: "toolCall", id: "call-1", name: "tap", arguments: { x: "100" } },
      ],
    };
    const messages: PiMessage[] = [
      {
        role: "user",
        content: [
          { type: "text", text: "Match this reference layout." },
          { type: "image", data: "USER_REF_1", mimeType: "image/png" },
          { type: "image", data: "USER_REF_2", mimeType: "image/png" },
        ],
      },
      assistantMsg,
    ];
    for (let step = 1; step <= 20; step += 1) {
      messages.push(...toolScreenshotStep(step));
    }

    const compacted = compactMessageImages(messages, { highWater: 6, lowWater: 3 });
    expect(countImages(compacted)).toBeLessThanOrEqual(6);

    // Current-turn user message and its two images remain completely untouched by reference.
    expect(compacted[0]).toBe(messages[0]);
    expect(compacted[1]).toBe(assistantMsg);

    // Evicted tool results keep their text and replace only the image block with the placeholder.
    const firstToolResult = compacted[3];
    expect(firstToolResult?.role).toBe("toolResult");
    expect(firstToolResult?.content).toEqual([
      { type: "text", text: "captured step 1" },
      { type: "text", text: IMAGE_OMITTED_PLACEHOLDER },
    ]);

    // Latest tool screenshot is retained intact.
    const latestToolResult = compacted.at(-1);
    expect(latestToolResult?.content[1]).toEqual({ type: "image", data: "BASE64_STEP_20", mimeType: "image/jpeg" });

    // Once a newer user turn starts, the earlier user images become historical and compact normally.
    messages.push({ role: "user", content: [{ type: "text", text: "Move to the next screen." }] });
    const afterNextTurn = compactMessageImages(messages, { highWater: 6, lowWater: 3 });
    expect(countImages(afterNextTurn)).toBeLessThanOrEqual(6);
    expect(afterNextTurn[0]?.content[1]).toEqual({ type: "text", text: IMAGE_OMITTED_PLACEHOLDER });
    expect(afterNextTurn[0]?.content[2]).toEqual({ type: "text", text: IMAGE_OMITTED_PLACEHOLDER });
  });

  it("handles Anthropic nested tool_result blocks, OpenAI Responses payloads, Gemini contents, and OpenCode file parts", () => {
    const anthropicMessages = [
      {
        role: "user",
        content: [
          { type: "text", text: "Compare against this mockup" },
          { type: "image", source: { type: "base64", media_type: "image/png", data: "MOCKUP" } },
        ],
      },
      {
        role: "user",
        content: [
          {
            type: "tool_result",
            tool_use_id: "t1",
            content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "SHOT_1" } }],
          },
          {
            type: "tool_result",
            tool_use_id: "t2",
            content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "SHOT_2" } }],
          },
          {
            type: "tool_result",
            tool_use_id: "t3",
            content: [{ type: "image", source: { type: "base64", media_type: "image/jpeg", data: "SHOT_3" } }],
          },
        ],
      },
    ];
    const compactedAnthropic = compactMessageImages(anthropicMessages, { highWater: 2, lowWater: 1 });
    expect(countImages(compactedAnthropic)).toBe(2);
    expect(compactedAnthropic[0]).toBe(anthropicMessages[0]);

    const responsesPayload = {
      model: "vision",
      input: [
        { role: "user", content: [{ type: "input_text", text: "go" }] },
        { type: "function_call_output", call_id: "c1", output: [{ type: "input_image", image_url: "data:..." }] },
        { type: "function_call_output", call_id: "c2", output: [{ type: "input_image", image_url: "data:..." }] },
        { type: "function_call_output", call_id: "c3", output: [{ type: "input_image", image_url: "data:..." }] },
      ],
    };
    const compactedResponses = compactPayloadImages(responsesPayload, { highWater: 2, lowWater: 1 });
    expect(countImages(compactedResponses.input)).toBe(2);
    expect(compactedResponses.input[1]).toEqual({
      type: "function_call_output",
      call_id: "c1",
      output: [{ type: "input_text", text: IMAGE_OMITTED_PLACEHOLDER }],
    });

    const geminiPayload = {
      contents: [
        { role: "user", parts: [{ inlineData: { mimeType: "image/png", data: "A" } }] },
        { role: "model", parts: [{ text: "ok" }] },
        {
          role: "user",
          parts: [
            {
              functionResponse: {
                name: "screenshot",
                response: { ok: true },
                parts: [{ inlineData: { mimeType: "image/png", data: "B" } }],
              },
            },
          ],
        },
        { role: "user", parts: [{ inlineData: { mimeType: "image/png", data: "C" } }] },
        { role: "user", parts: [{ inlineData: { mimeType: "image/png", data: "D" } }] },
      ],
    };
    const compactedGemini = compactPayloadImages(geminiPayload, { highWater: 2, lowWater: 1 });
    expect(countImages(compactedGemini.contents)).toBe(2);
    expect(compactedGemini.contents[0]).toEqual({ role: "user", parts: [{ text: IMAGE_OMITTED_PLACEHOLDER }] });
    expect(compactedGemini.contents[1]).toBe(geminiPayload.contents[1]);
    expect(compactedGemini.contents[2]).toEqual({
      role: "user",
      parts: [
        {
          functionResponse: {
            name: "screenshot",
            response: { ok: true, imageCompactionNote: IMAGE_OMITTED_PLACEHOLDER },
          },
        },
      ],
    });

    // When current user attachments alone fill highWater, reserve 1 slot for the newest tool screenshot.
    const fullUserBudget: PiMessage[] = [
      {
        role: "user",
        content: [
          { type: "text", text: "Compare these 4" },
          { type: "image", data: "U1", mimeType: "image/png" },
          { type: "image", data: "U2", mimeType: "image/png" },
          { type: "image", data: "U3", mimeType: "image/png" },
          { type: "image", data: "U4", mimeType: "image/png" },
        ],
      },
      ...toolScreenshotStep(1),
      ...toolScreenshotStep(2),
    ];
    const reservedTool = compactMessageImages(fullUserBudget, { highWater: 4, lowWater: 2 });
    expect(countImages(reservedTool)).toBe(4);
    expect(reservedTool.at(-1)?.content[1]).toEqual({ type: "image", data: "BASE64_STEP_2", mimeType: "image/jpeg" });
    expect(reservedTool[0]?.content[1]).toEqual({ type: "text", text: IMAGE_OMITTED_PLACEHOLDER });

    // Without a current-turn tool image, highWater=1 keeps the current user attachment and evicts older history.
    const singleImageBudget: PiMessage[] = [
      { role: "user", content: [{ type: "image", data: "OLD_USER", mimeType: "image/png" }] },
      { role: "user", content: [{ type: "image", data: "NEW_USER", mimeType: "image/png" }] },
    ];
    const singleCompacted = compactMessageImages(singleImageBudget, { highWater: 1, lowWater: 0 });
    expect(countImages(singleCompacted)).toBe(1);
    expect(singleCompacted[0]?.content[0]).toEqual({ type: "text", text: IMAGE_OMITTED_PLACEHOLDER });
    expect(singleCompacted[1]).toBe(singleImageBudget[1]);

    const openCodeMessages = [
      { role: "tool", content: [{ type: "file", mediaType: "image/png", url: "data:1" }] },
      { role: "tool", content: [{ type: "file", mediaType: "image/png", url: "data:2" }] },
      { role: "tool", content: [{ type: "file", mediaType: "image/png", url: "data:3" }] },
    ];
    const compactedOpenCode = compactMessageImages(openCodeMessages, { highWater: 2, lowWater: 1 });
    expect(countImages(compactedOpenCode)).toBe(2);
    expect(compactedOpenCode[0]).toEqual({
      role: "tool",
      content: [{ type: "text", text: IMAGE_OMITTED_PLACEHOLDER }],
    });
  });
});

describe("tool-result and prompt image caps", () => {
  it("caps excessive images in a single tool result while preserving text and newest images", () => {
    const items = [
      { type: "inputText" as const, text: "summary" },
      ...Array.from({ length: 15 }, (_, index) => ({
        type: "inputImage" as const,
        imageUrl: `data:image/jpeg;base64,IMG_${index}`,
      })),
    ];
    const capped = capDynamicToolResultImages(items, 4);
    const remainingImages = capped.filter((item) => item.type === "inputImage");
    expect(remainingImages).toHaveLength(4);
    expect(remainingImages[0]).toEqual({ type: "inputImage", imageUrl: "data:image/jpeg;base64,IMG_11" });
    expect(remainingImages[3]).toEqual({ type: "inputImage", imageUrl: "data:image/jpeg;base64,IMG_14" });
    expect(capped[0]).toEqual({ type: "inputText", text: "summary" });
    expect(capped[1]).toEqual({ type: "inputText", text: IMAGE_OMITTED_PLACEHOLDER });
    const small = items.slice(0, 4);
    expect(capDynamicToolResultImages(small, 4)).toBe(small);

    const mcpBlocks = [
      { type: "text" as const, text: "caption" },
      ...Array.from({ length: 6 }, (_, index) => ({
        type: "image" as const,
        data: `MCP_${index}`,
        mimeType: "image/png",
      })),
    ];
    const cappedMcp = capMcpContentImages(mcpBlocks, 2);
    expect(cappedMcp.filter((item) => item.type === "image")).toHaveLength(2);
    expect(cappedMcp[1]).toEqual({ type: "text", text: IMAGE_OMITTED_PLACEHOLDER });
  });

  it("prunes older localImage entries from a retried prompt while keeping text and newest images", () => {
    const input = [
      { type: "text" as const, text: "Inspect these screenshots" },
      { type: "localImage" as const, path: "/tmp/1.png" },
      { type: "localImage" as const, path: "/tmp/2.png" },
      { type: "localImage" as const, path: "/tmp/3.png" },
      { type: "localImage" as const, path: "/tmp/4.png" },
      { type: "localImage" as const, path: "/tmp/5.png" },
    ];
    const pruned = prunePromptImages(input, 3);
    expect(pruned).toEqual([
      { type: "text", text: "Inspect these screenshots" },
      { type: "text", text: IMAGE_OMITTED_PLACEHOLDER },
      { type: "text", text: IMAGE_OMITTED_PLACEHOLDER },
      { type: "localImage", path: "/tmp/3.png" },
      { type: "localImage", path: "/tmp/4.png" },
      { type: "localImage", path: "/tmp/5.png" },
    ]);
    expect(prunePromptImages(input, 5)).toBe(input);
  });
});

describe("imageCountDiagnosticLimit", () => {
  it("extracts provider image limits and ignores rate/quota periods", () => {
    expect(imageCountDiagnosticLimit("At most 3 images may be provided in one request.")).toBe(3);
    expect(imageCountDiagnosticLimit("Error: 18 images exceed the maximum of 10 allowed.")).toBe(10);
    expect(imageCountDiagnosticLimit("The request contains more images than the limit of 5.")).toBe(5);
    expect(imageCountDiagnosticLimit("Number of images is greater than the limit: 8")).toBe(8);
    expect(imageCountDiagnosticLimit("Maximum number of images: 2")).toBe(2);
    expect(isImageCountDiagnostic("Too many images in the request.")).toBe(true);
    expect(imageCountDiagnosticLimit("Too many images in the request.")).toBeNull();
    expect(imageCountDiagnosticLimit("You may send at most 5 images per minute.")).toBeNull();
    expect(isImageCountDiagnostic("At most 3 images may be provided per minute.")).toBe(false);
    expect(imageCountDiagnosticLimit("At most 3 images may be provided per minute.")).toBeNull();
    expect(imageCountDiagnosticLimit("Internal server error")).toBeNull();
  });
});

describe("generated Pi extension and OpenCode plugin", () => {
  it("runs Pi context_with_system, before_provider_request, and tool_result hooks with custom maxImages", async () => {
    const folder = await mkdtemp(join(tmpdir(), "openbot-image-compaction-test-"));
    tempFolders.push(folder);
    const extensionPath = await Effect.runPromise(writePiImageCompactionExtension(folder, 4));
    const mod = await import(pathToFileURL(extensionPath).href);
    expect(isDynamicRecord(mod) && typeof mod.default === "function").toBe(true);
    if (!isDynamicRecord(mod) || typeof mod.default !== "function") return;

    const handlers = new Map<string, (event: DynamicRecord) => unknown>();
    mod.default({
      on: (name: string, fn: (event: DynamicRecord) => unknown) => {
        handlers.set(name, fn);
      },
    });

    const messages: PiMessage[] = [{ role: "user", content: [{ type: "text", text: "Run loop" }] }];
    for (let step = 1; step <= 10; step += 1) messages.push(...toolScreenshotStep(step));

    const contextResult = handlers.get("context_with_system")?.({ messages });
    expect(isDynamicRecord(contextResult) && Array.isArray(contextResult.messages)).toBe(true);
    if (!isDynamicRecord(contextResult) || !Array.isArray(contextResult.messages)) return;
    expect(countImages(contextResult.messages)).toBeLessThanOrEqual(4);

    // Passing the already-compacted messages into before_provider_request is a no-op.
    const payloadResult = handlers.get("before_provider_request")?.({
      payload: { messages: contextResult.messages },
    });
    expect(payloadResult).toBeUndefined();

    // Single tool_result exceeding maxImages is capped to 4 newest images.
    const bigToolContent = Array.from({ length: 7 }, (_, index) => ({
      type: "image",
      data: `DATA_${index}`,
      mimeType: "image/png",
    }));
    const toolResult = handlers.get("tool_result")?.({ content: bigToolContent });
    expect(isDynamicRecord(toolResult) && Array.isArray(toolResult.content)).toBe(true);
    if (!isDynamicRecord(toolResult) || !Array.isArray(toolResult.content)) return;
    expect(countImages(toolResult.content)).toBe(4);
  });

  it("runs OpenCode plugin hooks across context, compaction, and generate", async () => {
    const folder = await mkdtemp(join(tmpdir(), "openbot-opencode-image-compaction-test-"));
    tempFolders.push(folder);
    const pluginPath = join(folder, "index.mjs");
    await writeFile(pluginPath, OPENCODE_IMAGE_COMPACTION_PLUGIN.source, "utf8");
    const mod = await import(pathToFileURL(pluginPath).href);
    expect(isDynamicRecord(mod) && isDynamicRecord(mod.default) && typeof mod.default.setup === "function").toBe(true);
    if (!isDynamicRecord(mod) || !isDynamicRecord(mod.default) || typeof mod.default.setup !== "function") return;

    const hooks = new Map<string, (event: DynamicRecord) => unknown>();
    await mod.default.setup({
      session: {
        hook: async (name: string, fn: (event: DynamicRecord) => unknown) => {
          hooks.set(name, fn);
        },
      },
    });
    expect([...hooks.keys()]).toEqual(["context", "compaction", "generate"]);

    const model = { providerID: "local", id: "vision-small" };
    const messages: PiMessage[] = [{ role: "user", content: [{ type: "text", text: "Automate UI" }] }];
    for (let step = 1; step <= 20; step += 1) messages.push(...toolScreenshotStep(step));
    const event: DynamicRecord = { model, messages };
    await hooks.get("context")?.(event);
    expect(Array.isArray(event.messages)).toBe(true);
    if (!Array.isArray(event.messages)) return;
    expect(countImages(event.messages)).toBeLessThanOrEqual(IMAGE_COMPACTION_HIGH_WATER);

    // After a 400 image-count refusal below 12, OpenCode learns the tighter cap for that model.
    expect(hooks.has("http.response")).toBe(true);
    await hooks.get("http.response")?.({
      model,
      response: new Response("At most 4 images may be provided in one request.", { status: 400 }),
    });
    const retryEvent: DynamicRecord = { model, messages };
    await hooks.get("context")?.(retryEvent);
    expect(Array.isArray(retryEvent.messages)).toBe(true);
    if (!Array.isArray(retryEvent.messages)) return;
    expect(countImages(retryEvent.messages)).toBeLessThanOrEqual(4);
  });
});
