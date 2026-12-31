import type { AgentProfile } from "../../data";
import { spotlight } from "../../spotlight";
import { agentTint } from "../agents/agent-tint";

function messageBox(message: HTMLElement): HTMLElement {
  const stack = message.querySelector<HTMLElement>(".message-stack");
  if (stack) return stack;
  const bubbles = message.querySelectorAll<HTMLElement>(".ui-bubble");
  return (bubbles.length === 1 && bubbles[0]) || message;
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
    { color },
  );
}
