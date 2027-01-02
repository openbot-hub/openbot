import type { AgentIpcRequest } from "@openbot/contracts/ipc";
import type { WebContents } from "electron";
import type { PayloadDecoder } from "../trusted-ipc";
import { agentRequest } from "./agent-inputs";
import { type BoundHandler, eventPayloadHandler } from "./define-ipc-group";
import { routeToServer } from "./route-to-server";
import type { ScopedBranches } from "./scoped-handler";

export function typingHandler<Payload extends { typing: boolean }>(
  decode: PayloadDecoder<Payload>,
  stopped: (payload: Payload) => Payload,
  branches: ScopedBranches<Payload, void>,
): BoundHandler<AgentIpcRequest<Payload>, void> {
  const typingWindows = new Map<WebContents, AgentIpcRequest<Payload>>();
  const watchedWindows = new WeakSet<WebContents>();

  async function send({ serverId, payload }: AgentIpcRequest<Payload>): Promise<void> {
    await routeToServer<void>(serverId, {
      local: () => branches.local(payload),
      remote: (target) => branches.remote(payload, target),
    });
  }

  return eventPayloadHandler(agentRequest(decode), ({ sender }, request) => {
    if (request.payload.typing) typingWindows.set(sender, request);
    else typingWindows.delete(sender);
    if (!watchedWindows.has(sender)) {
      watchedWindows.add(sender);
      sender.once("destroyed", () => {
        const last = typingWindows.get(sender);
        typingWindows.delete(sender);
        if (last) void send({ ...last, payload: stopped(last.payload) }).catch(() => undefined);
      });
    }
    return send(request);
  });
}
