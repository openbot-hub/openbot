import { latestTurnAnswer } from "@openbot/contracts/ipc";
import { useCallback, useEffect, useId, useLayoutEffect, useState, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import { create } from "zustand";
import { useAppLock } from "@/features/app-lock/model/app-lock";
import { useMobileSession } from "@/features/auth/context/mobile-session-context";
import type { ChatAttachment } from "@/features/chat/components/use-chat-attachments";
import { useOutbox } from "@/features/chat/context/outbox-context";
import { liveReplyTurn } from "@/features/chat/model/live-conversation";
import { replyVoiceReady } from "@/features/voice/model/reply-voice";
import type { VoiceCallMode } from "@/features/voice/model/voice-call";
import {
  useMobileWorkspaceReader,
  useMobileWorkspaceSelector,
} from "@/features/workspace/context/mobile-workspace-context";
import type { MobileAgent } from "@/features/workspace/model/workspace-types";
import { useAppForeground } from "@/shared/lib/use-app-foreground";
import { assistant } from "./assistant-native";
import { shortcutAccountKey, useShortcutAgent } from "./model/shortcut-agent";
import { useAgentAccess, useVoiceChoice } from "./shortcut-voice-call";

interface PanelChat {
  recipient: string;
  agent: MobileAgent;
  serverName: string;
  online: boolean;
  canSend: boolean;
  voiceReady: boolean;
  voiceMode: VoiceCallMode | null;
  startVoice: boolean;
  send: (text: string, file: ChatAttachment | null) => boolean;
  reply: string | null;
  failed: boolean;
}

interface PanelState {
  gesture: string | null;
  chat: PanelChat | null;
  missing: boolean;
}

export const useAssistantPanel = create<PanelState>(() => ({ gesture: null, chat: null, missing: false }));

export function panelActive(gesture: string): boolean {
  const lock = useAppLock.getState();
  return (
    useAssistantPanel.getState().gesture === gesture &&
    AppState.currentState === "active" &&
    lock.status === "ready" &&
    !lock.covered &&
    !lock.locked &&
    assistant?.panelActive(gesture) === true
  );
}

export function AssistantPanelHost() {
  const gesture = useAssistantPanel((state) => state.gesture);
  return gesture ? <AssistantPanelController key={gesture} gesture={gesture} /> : null;
}

function AssistantPanelController({ gesture }: { gesture: string }) {
  const { session } = useMobileSession();
  const choice = useShortcutAgent();
  const target = choice.target;
  const serverId = target?.serverId ?? "";
  const agentId = target?.agentId ?? "";
  const foreground = useAppForeground();
  const unlocked = useAppLock((state) => state.status === "ready" && !state.locked && !state.covered);
  const loaded = useMobileWorkspaceSelector((state) => state.serverDirectoryState !== "loading");
  const server = useMobileWorkspaceSelector((state) => state.servers.find((item) => item.id === serverId));
  const agent = useMobileWorkspaceSelector((state) =>
    state.agents.find((item) => item.id === agentId && item.serverId === serverId),
  );
  const { known, viewOnly, denied } = useAgentAccess(serverId, agentId);
  const ready =
    session &&
    choice.account === shortcutAccountKey(session.apiUrl, session.user.id) &&
    !choice.saving &&
    foreground &&
    unlocked;
  const missing = Boolean(ready && (!target || denied || (loaded && (!server || !agent))));

  useLayoutEffect(() => {
    if (useAssistantPanel.getState().gesture === gesture) useAssistantPanel.setState({ missing });
    return () => {
      if (useAssistantPanel.getState().gesture === gesture) useAssistantPanel.setState({ missing: false });
    };
  }, [gesture, missing]);

  if (!ready || !server || !agent || denied || !target) return null;
  return (
    <PanelConversation
      key={JSON.stringify([choice.account, serverId, agentId])}
      gesture={gesture}
      agent={agent}
      serverName={server.name}
      online={server.state === "online"}
      canSend={known && !viewOnly}
      startVoice={target.startVoice === true}
    />
  );
}

function PanelConversation({
  gesture,
  agent,
  serverName,
  online,
  canSend,
  startVoice,
}: Pick<PanelChat, "agent" | "serverName" | "online" | "canSend" | "startVoice"> & { gesture: string }) {
  const recipient = useId();
  const { serverId, id: agentId } = agent;
  const voice = useVoiceChoice(serverId);
  const voiceMode = voice.gptLive ? "gpt" : voice.phoneVoice && replyVoiceReady() ? "phone" : null;
  const { store, snapshot } = useOutbox();
  const workspace = useMobileWorkspaceReader();
  const conversations = useMobileWorkspaceSelector((state) => state.conversationStore);
  const [sent, setSent] = useState<{ clientId: string; messageId: string | null } | null>(null);
  const outgoing = snapshot.messages.find((item) => item.clientMessageId === sent?.clientId);
  const messageId = outgoing?.messageId ?? sent?.messageId;
  const tracking = Boolean(sent);
  useEffect(() => {
    if (outgoing?.messageId && sent && !sent.messageId) setSent({ ...sent, messageId: outgoing.messageId });
  }, [sent, outgoing?.messageId]);
  useEffect(() => {
    if (tracking) return workspace().syncCollections.conversationLogs.retain(serverId, agentId);
  }, [workspace, serverId, agentId, tracking]);
  const subscribe = useCallback(
    (notify: () => void) => conversations.subscribe(agentId, notify),
    [conversations, agentId],
  );
  const messages = useSyncExternalStore(subscribe, () => conversations.get(agentId)?.messages);
  const turn = messages && messageId ? liveReplyTurn(messages, [], messageId) : null;
  const answer = messages && turn ? latestTurnAnswer(messages, turn) : undefined;
  const reply = sent ? (answer?.text ?? "") : null;
  const failed = outgoing?.state === "failed" || answer?.status === "failed";
  const send = useCallback(
    (text: string, file: ChatAttachment | null) => {
      if (!panelActive(gesture) || !canSend || (!text && !file) || useAssistantPanel.getState().chat?.agent !== agent)
        return false;
      const message = store.add(
        { kind: "agent", serverId, agentId },
        { text, files: file ? [file] : [], replyToMessageId: null },
      );
      setSent({ clientId: message.clientMessageId, messageId: null });
      return true;
    },
    [gesture, canSend, agent, store, serverId, agentId],
  );
  useLayoutEffect(() => {
    if (useAssistantPanel.getState().gesture !== gesture) return;
    useAssistantPanel.setState({
      chat: {
        recipient,
        agent,
        serverName,
        online,
        canSend,
        voiceReady: voice.ready,
        voiceMode,
        startVoice,
        send,
        reply,
        failed,
      },
    });
  }, [gesture, recipient, agent, serverName, online, canSend, voice.ready, voiceMode, startVoice, send, reply, failed]);
  useLayoutEffect(
    () => () => {
      if (useAssistantPanel.getState().gesture === gesture) useAssistantPanel.setState({ chat: null });
    },
    [gesture],
  );
  return null;
}
