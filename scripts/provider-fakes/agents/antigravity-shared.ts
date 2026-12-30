import { type AcpRequest, logEntry, mcpRequest, promptText, serveFakeAcpAgent } from "../acp-agent";

const MODELS = { availableModels: [{ modelId: "gemini-fake", name: "Gemini Fake" }], currentModelId: "gemini-fake" };
if (process.argv.includes("--version")) {
  process.stdout.write(`${process.env.FAKE_VERSION ?? "1.6.5"}\n`);
  process.exit(0);
}
const running = new Map<string, AcpRequest>();
let sessions = 0;

async function listTools(request: AcpRequest): Promise<void> {
  for (const server of request.params.mcpServers ?? [])
    await mcpRequest(server, "tools/list", {}).catch(() => undefined);
}

serveFakeAcpAgent(
  {
    initialize: (request, peer) =>
      peer.reply(request, {
        protocolVersion: 1,
        agentInfo: { name: "Antigravity ACP Server", version: process.env.FAKE_VERSION ?? "1.6.5" },
        agentCapabilities: {
          loadSession: true,
          sessionCapabilities: { resume: {}, close: {} },
          mcpCapabilities: { http: true },
        },
        authMethods: [],
      }),
    "session/new": (request, peer) => {
      sessions += 1;
      const sessionId = `agy-${process.pid}-${sessions}`;
      logEntry({ event: "new", pid: process.pid, sessionId });
      void listTools(request).then(() => peer.reply(request, { sessionId, models: MODELS }));
    },
    "session/resume": (request, peer) => {
      const sessionId = request.params.sessionId ?? "";
      if (!sessionId.startsWith("agy-"))
        return peer.fail(request, { code: -32602, message: `Session not found: ${sessionId}` });
      logEntry({ event: "resume", pid: process.pid, sessionId });
      void listTools(request).then(() => peer.reply(request, { models: MODELS }));
    },
    "session/close": (request, peer) => {
      logEntry({ event: "close", pid: process.pid, sessionId: request.params.sessionId });
      if (process.env.FAKE_IGNORE_CLOSE !== "1") peer.reply(request, {});
    },
    "session/prompt": (request, peer) => {
      const sessionId = request.params.sessionId ?? "";
      const text = promptText(request);
      logEntry({ event: "prompt", pid: process.pid, sessionId, text });
      if (text.includes("wait")) {
        running.set(sessionId, request);
        peer.say(sessionId, `started ${sessionId}`);
        return;
      }
      peer.say(sessionId, `answer ${sessionId}`);
      peer.reply(request, { stopReason: "end_turn" });
    },
  },
  {
    onNotification: (method, params) => {
      const sessionId = params.sessionId ?? "";
      const request = running.get(sessionId);
      if (method !== "session/cancel" || !request) return;
      logEntry({ event: "cancel", pid: process.pid, sessionId });
      running.delete(sessionId);
      process.stdout.write(
        `${JSON.stringify({ jsonrpc: "2.0", id: request.id, result: { stopReason: "cancelled" } })}\n`,
      );
    },
  },
);
