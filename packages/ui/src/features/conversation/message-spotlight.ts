import type { AgentProfile } from "../../data";
import { spotlight } from "../../spotlight";
import { agentTint } from "../agents/agent-tint";

const MESSAGE_STACK = ".message-stack";
const MESSAGE_BOXES = [MESSAGE_STACK, ".ui-bubble", ".subagents-list", ".chat-action-marker-summary"];

function messageBox(message: HTMLElement): HTMLElement {
  for (const selector of MESSAGE_BOXES) {
    const boxes = message.querySelectorAll<HTMLElement>(selector);
    if (boxes.length === 1 && boxes[0]) return boxes[0];
  }
  return message;
}

function messageParts(box: HTMLElement): HTMLElement[] {
  if (!box.matches(MESSAGE_STACK)) return [box];
  return [...box.children].filter((part) => part instanceof HTMLElement);
}

export function spotlightMessage(
  find: () => HTMLElement | null | undefined,
  agent: AgentProfile | null | undefined,
): void {
  const color = agent ? agentTint(agent) : undefined;
  spotlight(
    () => {
      const message = find();
      return message ? messageBox(message) : null;
    },
    { color, parts: messageParts },
  );
}
