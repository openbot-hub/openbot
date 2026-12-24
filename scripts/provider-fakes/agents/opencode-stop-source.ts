import { existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { SessionUpdate } from "@agentclientprotocol/sdk";
import { type AcpPeer, type AcpRequest, serveFakeAcpAgent } from "../acp-agent";

const VERSION = "2.6.7";
if (process.argv.includes("--version")) {
  process.stdout.write(`${VERSION}\n`);
  process.exit(0);
}
const MODEL = "opencode/big-pickle";
const RELEASE = process.env.FAKE_RELEASE ?? "";
const held = new Map<string, AcpRequest>();
let count = 0;
let respond: AcpPeer | null = null;

function text(messageId: string, value: string): SessionUpdate {
  return { sessionUpdate: "agent_message_chunk", messageId, content: { type: "text", text: value } };
}

function startTask(peer: AcpPeer, sessionId: string, name: string): void {
  const toolCallId = `${name}_task`;
  peer.update(sessionId, {
    sessionUpdate: "tool_call",
    toolCallId,
    title: "bash",
    kind: "execute",
    status: "pending",
    rawInput: {},
  });
  peer.update(sessionId, {
    sessionUpdate: "tool_call_update",
    toolCallId,
    status: "completed",
    rawOutput: { metadata: { status: "running", shellID: `shell_${name}` } },
  });
  writeFileSync(join(RELEASE, `${name}.started`), "");
  const timer = setInterval(() => {
    if (!existsSync(join(RELEASE, name))) return;
    clearInterval(timer);
    peer.update(sessionId, text(`${name}_result`, `Result of ${name}.`));
  }, 50);
}

serveFakeAcpAgent(
  {
    initialize: (request, peer) => {
      respond = peer;
      peer.reply(request, {
        protocolVersion: 1,
        agentCapabilities: { loadSession: true, sessionCapabilities: { close: {}, list: {}, resume: {} } },
        authMethods: [],
        agentInfo: { name: "OpenCode", version: VERSION },
      });
    },
    "session/new": (request, peer) => {
      count += 1;
      peer.reply(request, {
        sessionId: `ses_${process.pid}_${count}`,
        models: { availableModels: [{ modelId: MODEL, name: "Big Pickle" }], currentModelId: MODEL },
      });
    },
    "session/list": (request, peer) => peer.reply(request, { sessions: [] }),
    "session/prompt": (request, peer) => {
      const sessionId = request.params.sessionId ?? "";
      const prompt = request.params.prompt?.map((part) => part.text ?? "").join("") ?? "";
      const [, action, name] = /REQUEST:(\w+)-(\w+)(?![\s\S]*REQUEST:)/u.exec(prompt) ?? [];
      if (name && action !== "answer") startTask(peer, sessionId, name);
      if (action === "hold") {
        held.set(sessionId, request);
        return;
      }
      peer.update(sessionId, text(`msg_${request.id}`, "Done."));
      peer.reply(request, { stopReason: "end_turn" });
    },
  },
  {
    onNotification: (method, params) => {
      const request = method === "session/cancel" ? held.get(params.sessionId ?? "") : undefined;
      if (!request) return;
      held.delete(params.sessionId ?? "");
      respond?.reply(request, { stopReason: "cancelled" });
    },
  },
);
