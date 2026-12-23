import { createEffect, createRoot, createSignal, getOwner, runWithOwner } from "solid-js";
import type { createCodexLiveConversation } from "./codex-live-conversation-store";
import type { createGeminiLiveConversation } from "./gemini-live-conversation-store";
import type { createVoiceConversation } from "./voice-conversation-store";

export type VoiceConversationKind = "transcribed" | "codex-live" | "gemini-live";
type VoiceConversation =
  | ReturnType<typeof createCodexLiveConversation>
  | ReturnType<typeof createGeminiLiveConversation>
  | ReturnType<typeof createVoiceConversation>;

interface VoiceSession {
  readonly agentId: string;
  readonly kind: VoiceConversationKind;
  readonly conversation: VoiceConversation;
  readonly dispose: () => void;
}

interface OwnVoice {
  readonly agentId: string;
  readonly muted: boolean;
}

export function createVoiceSessions() {
  const owner = getOwner();
  let session: VoiceSession | undefined;
  const [activeAgentId, setActiveAgentId] = createSignal<string | null>(null);
  const [ownVoice, setOwnVoice] = createSignal<OwnVoice | null>(null);

  function end(ended: VoiceSession | undefined = session): void {
    if (!ended || ended !== session) return;
    session = undefined;
    ended.dispose();
  }

  return {
    active(agentId: string): boolean {
      return activeAgentId() === agentId;
    },
    start(agentId: string): void {
      if (activeAgentId() === agentId) return;
      if (session?.agentId !== agentId) end();
      setOwnVoice(null);
      setActiveAgentId(agentId);
    },
    stop(agentId: string): void {
      if (activeAgentId() !== agentId) return;
      setOwnVoice(null);
      setActiveAgentId(null);
      if (session?.agentId === agentId) end();
    },
    ownVoice(agentId: string): OwnVoice | null {
      const own = ownVoice();
      return own?.agentId === agentId ? own : null;
    },
    switchToOwnVoice(agentId: string, muted: boolean): void {
      if (activeAgentId() === agentId) setOwnVoice({ agentId, muted });
    },
    running(agentId: string): VoiceConversationKind | null {
      return session?.agentId === agentId ? session.kind : null;
    },
    open(agentId: string, kind: VoiceConversationKind, create: () => VoiceConversation): VoiceConversation {
      if (session?.agentId === agentId && session.kind === kind) return session.conversation;
      end();
      const next = runWithOwner(owner, () =>
        createRoot((dispose): VoiceSession => {
          const opened: VoiceSession = { agentId, kind, conversation: create(), dispose };
          createEffect(
            () => activeAgentId() === agentId,
            (on) => {
              if (!on) queueMicrotask(() => end(opened));
            },
          );
          return opened;
        }),
      );
      session = next;
      return next.conversation;
    },
    activeAgentId,
    release(): void {
      end();
    },
  };
}
