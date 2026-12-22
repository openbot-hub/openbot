import type { AgentDockVoiceTarget } from "@openbot/ui/features/agent-dock/AgentDock";
import { createEffect } from "solid-js";
import { actionToast } from "../../action-toast";
import { composerVoice, createAgentDockVoice } from "../agent-dock/agent-dock-voice";
import type { ConversationRuntime } from "../conversation/conversation-runtime";

export function createStudioVoice(
  serverId: string,
  runtime: ConversationRuntime | undefined,
  target: Omit<AgentDockVoiceTarget, "showError">,
  blocked: () => boolean,
  selected: () => boolean = () => true,
) {
  if (runtime && !runtime.dictation) return;
  const voice = createAgentDockVoice(() => serverId, runtime);
  createEffect(
    () => ({ active: voice.phase !== "idle", selected: selected() }),
    ({ active, selected }) => {
      if (!active) return;
      if (!selected) {
        voice.onCancel();
        return;
      }
      const cancel = (event: KeyboardEvent) => {
        if (event.key !== "Escape" || event.isComposing || event.defaultPrevented) return;
        event.preventDefault();
        voice.onCancel();
        target.focus();
      };
      window.addEventListener("keydown", cancel, true);
      return () => window.removeEventListener("keydown", cancel, true);
    },
  );
  return composerVoice(voice, () => ({ ...target, showError: (message) => actionToast.error(message) }), blocked);
}
