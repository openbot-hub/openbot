import { logEntry, serveFakeAcpAgent } from "../acp-agent";

const LISTED = "openai-codex:gpt-5.5";
const ACCEPTED = "openai-codex:gpt-6.2-astra";
const REFUSED = "openai-codex:gpt-6.2-luna";
const ALL_MODELS = [LISTED, ACCEPTED, REFUSED];
const sessions = new Map<string, { listed: readonly string[]; current: string }>();

function configOptions(sessionId: string) {
  const { listed, current } = sessions.get(sessionId) ?? { listed: ALL_MODELS, current: LISTED };
  return [
    {
      id: "model",
      name: "Model",
      category: "model",
      type: "select",
      currentValue: current,
      options: listed.map((value) => ({ value, name: value })),
    },
  ];
}

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "hermes-agent", version: "0.23.5" },
      agentCapabilities: { loadSession: true },
    }),
  "session/new": (request, peer) => {
    const sessionId = `s-${process.pid}-${sessions.size + 1}`;
    sessions.set(sessionId, { listed: sessions.size === 0 ? ALL_MODELS : [LISTED], current: LISTED });
    peer.reply(request, { sessionId, configOptions: configOptions(sessionId) });
  },
  "session/set_config_option": (request, peer) => {
    const { sessionId = "", value = "" } = request.params;
    const session = sessions.get(sessionId);
    logEntry({ event: "model-set", sessionId, value });
    if (!session || value === REFUSED) {
      peer.fail(request, {
        code: -32603,
        message: "Internal error",
        data: { details: "model_resolution_failed" },
      });
      return;
    }
    session.current = value;
    peer.reply(request, { configOptions: configOptions(sessionId) });
  },
  "session/prompt": (request, peer) => {
    const { sessionId = "" } = request.params;
    peer.say(sessionId, sessions.get(sessionId)?.current ?? "");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
