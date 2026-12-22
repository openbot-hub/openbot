import type { ChatWindowTarget } from "@openbot/contracts/ipc";
import { createSignal, onSettled } from "solid-js";
import { turnsPort } from "../../turns-port";
import { conversationPort } from "../conversation/conversation-port";
import { localGameStudio } from "./game-studio-port";
import type { GameWindowPort, StudioEnginePort, StudioProjectPort } from "./studio-project-port";

const RESTORED_CHANNEL = "openbot.game-studio.restored";

export const desktopEngine: StudioEnginePort = {
  read: () => localGameStudio().engine(),
  subscribe: (listener) => localGameStudio().onEngineStatus(listener),
};

export function desktopStudioConversation(
  serverId: () => string,
): Pick<StudioProjectPort, "read" | "markRead" | "send" | "stop" | "subscribe"> {
  return {
    read: (agentId, before) =>
      conversationPort().agent.readConversationPage(
        { agentId, anchor: before ? { type: "before", cursor: before } : { type: "latest" }, limit: 50 },
        serverId(),
      ),
    async markRead(agentId, throughMessageId) {
      await conversationPort().agent.markConversationRead({ agentId, throughMessageId }, serverId());
    },
    async send(agentId, text, attachmentDraftIds, clientMessageId) {
      const receipt = await conversationPort().agent.sendMessage(
        { agentId, text, attachmentDraftIds, clientMessageId },
        serverId(),
      );
      return receipt.deliveries[0]?.id ?? receipt.messageId;
    },
    stop: (agentId, turnId) => turnsPort().agent.interrupt({ agentId, turnId }, serverId()),
    subscribe: (listener) =>
      conversationPort().agent.onScopedEvent((scoped) => {
        if (scoped.serverId === serverId()) listener(scoped.event);
      }),
  };
}

function sameTarget(left: ChatWindowTarget, right: ChatWindowTarget): boolean {
  return left.serverId === right.serverId && left.agentId === right.agentId;
}

export function createGameWindowPort(serverId: () => string): GameWindowPort {
  const [targets, setTargets] = createSignal<readonly ChatWindowTarget[]>([]);
  const target = (agentId: string): ChatWindowTarget => ({ serverId: serverId(), agentId });
  onSettled(() => {
    let heard = false;
    let disposed = false;
    const stop = localGameStudio().onWindowTargets((next) => {
      heard = true;
      setTargets(next);
    });
    void localGameStudio()
      .listWindows()
      .then(
        (first) => {
          if (!disposed && !heard) setTargets(first);
        },
        () => undefined,
      );
    return () => {
      disposed = true;
      stop();
    };
  });
  return {
    isOpen: (agentId) => targets().some((open) => sameTarget(open, target(agentId))),
    open: (agentId) => localGameStudio().openWindow(target(agentId)),
    close: (agentId) => localGameStudio().closeWindow(target(agentId)),
    showRestored(agentId) {
      const channel = new BroadcastChannel(RESTORED_CHANNEL);
      channel.postMessage(target(agentId));
      channel.close();
    },
  };
}

export function onGameRestored(target: ChatWindowTarget, listener: () => void): () => void {
  const channel = new BroadcastChannel(RESTORED_CHANNEL);
  channel.onmessage = (event: MessageEvent<ChatWindowTarget>) => {
    if (sameTarget(event.data, target)) listener();
  };
  return () => channel.close();
}
