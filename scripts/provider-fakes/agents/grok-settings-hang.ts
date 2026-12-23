import { existsSync, readFileSync } from "node:fs";
import { type AcpPeer, type AcpRequest, logEntry, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("grok 1.0.92\n");
  process.exit(0);
}
const MODELS = [
  { modelId: "grok-4.5", name: "Grok 4.5" },
  { modelId: "grok-4.6", name: "Grok 4.6" },
];
const REFUSED_REQUEST = {
  code: -32603,
  message: "Internal error",
  data: {
    message: "API error (status 400 Bad Request): invalid-argument: Invalid arguments passed to the model.",
    http_status: 400,
  },
};
const controlled = (mode: string) =>
  existsSync(process.env.FAKE_CONTROL ?? "") && readFileSync(process.env.FAKE_CONTROL ?? "", "utf8").includes(mode);
const hangs = () => controlled("hang");
let count = 0;
const setup = (request: AcpRequest, peer: AcpPeer) => {
  const sessionId =
    request.method === "session/new" ? `grok-${process.pid}-${++count}` : (request.params.sessionId ?? "");
  logEntry({ event: request.method, sessionId });
  peer.reply(request, { sessionId, models: { availableModels: MODELS, currentModelId: "grok-4.5" } });
  peer.notify("_x.ai/mcp_initialized", { sessionId });
};
const settings = (request: AcpRequest, peer: AcpPeer) => {
  logEntry({ event: request.method, hang: hangs() });
  if (hangs()) return;
  peer.reply(request, {});
};
serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "grok", version: "1.0.92" },
      agentCapabilities: { loadSession: true },
      authMethods: [],
    }),
  "session/new": setup,
  "session/load": setup,
  "session/resume": setup,
  "session/set_model": settings,
  "session/set_config_option": settings,
  "session/prompt": (request, peer) => {
    const refused = controlled("refuse");
    logEntry({ event: "prompt", sessionId: request.params.sessionId ?? "", refused });
    if (controlled("after-work")) {
      const step = { toolCallId: "read-1", status: "completed" } as const;
      peer.update(request.params.sessionId, {
        ...step,
        sessionUpdate: "tool_call",
        title: "read_file picture.png",
        kind: "read",
      });
    }
    if (refused) {
      peer.fail(request, REFUSED_REQUEST);
      return;
    }
    peer.say(request.params.sessionId ?? "", "grok ok");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
