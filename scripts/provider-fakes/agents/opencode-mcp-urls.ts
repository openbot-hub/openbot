import { logEntry, serveFakeAcpAgent } from "../acp-agent";

const MODEL = "opencode/big-pickle";
let sessions = 0;

serveFakeAcpAgent({
  initialize: (request, peer) => {
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "OpenCode", version: "2.2.0" },
      agentCapabilities: { loadSession: true, mcpCapabilities: { http: true, sse: true } },
    });
  },
  "session/new": (request, peer) => {
    sessions += 1;
    const sessionId = `ses_${sessions}`;
    logEntry({ session: sessionId, urls: (request.params.mcpServers ?? []).map((server) => server.url ?? "") });
    peer.reply(request, {
      sessionId,
      models: { availableModels: [{ modelId: MODEL, name: "Big Pickle" }], currentModelId: MODEL },
    });
  },
  "session/load": (request, peer) => peer.reply(request, {}),
});
