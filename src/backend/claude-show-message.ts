import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

export const SHOW_MESSAGE_TOOL = "show_message";
const CLAUDE_SHOW_MESSAGE_TOOL = `mcp__openbot__${SHOW_MESSAGE_TOOL}`;

export const SHOW_MESSAGE_TOOL_DEFINITION = {
  name: SHOW_MESSAGE_TOOL,
  description:
    "Post a verbatim Markdown message now and continue. Pre-tool text may show only as a one-line summary, so call this alone before AskUserQuestion, openbot.ask_ui, openbot.request_api_key, or waiting cards when the user must read context, comparisons, steps, or links first. Do not repeat in reply. Not for progress, final answers, or subagents.",
  shape: { text: z.string().trim().min(1).describe("Full message in user's language.") },
};

const showMessageInput = z.object(SHOW_MESSAGE_TOOL_DEFINITION.shape);

export function isShowMessageCall(name: string): boolean {
  return name === CLAUDE_SHOW_MESSAGE_TOOL;
}

export function shownMessageText(call: { name: string; input: unknown }): string {
  return isShowMessageCall(call.name) ? messageText(call.input) : "";
}

export function showMessageResult(input: unknown): CallToolResult {
  return messageText(input)
    ? { content: [{ type: "text", text: "Shown to the user." }] }
    : {
        content: [
          { type: "text", text: "Nothing was shown. Call it again with only text, a string that is not empty." },
        ],
        isError: true,
      };
}

function messageText(input: unknown): string {
  return showMessageInput.safeParse(input).data?.text ?? "";
}
