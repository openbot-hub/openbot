import { type AcpRequest, logEntry, serveFakeAcpAgent } from "../acp-agent";

const GUARDS: Readonly<Record<string, readonly string[]>> = {
  "openai-codex:plain": [],
  "openai-codex:long.chat": ["context_cache"],
  "openai-codex:expensive": ["cost", "context_cache"],
  "openai-codex:training": ["data_policy"],
  "openai-codex:other-target": ["context_cache"],
  "opencode-zen:zen-long": ["context_cache"],
};
const QUESTION_PROVIDERS: Readonly<Record<string, string>> = { "opencode-zen": "opencode" };
const NAMED_MODELS: Readonly<Record<string, string>> = {
  "openai-codex:long.chat": "openai/long-chat",
  "openai-codex:other-target": "something-else",
};
const current = new Map<string, string>();
let questions = 0;

if (process.argv.includes("--version")) {
  process.stdout.write("Hermes Agent v0.23.5\n");
  process.exit(0);
}

function configOptions(sessionId: string) {
  return [
    {
      id: "model",
      name: "Model",
      category: "model",
      type: "select",
      currentValue: current.get(sessionId) ?? "openai-codex:plain",
      options: Object.keys(GUARDS).map((value) => ({ value, name: value.replace("openai-codex:", "") })),
    },
  ];
}

function outcomeOf(reply: unknown): string {
  if (typeof reply !== "object" || reply === null || !("outcome" in reply)) return "none";
  const { outcome } = reply;
  if (typeof outcome !== "object" || outcome === null) return "none";
  return "optionId" in outcome && typeof outcome.optionId === "string" ? outcome.optionId : "cancelled";
}

function confirmation(sessionId: string, value: string, guards: readonly string[]) {
  questions += 1;
  const [picker = "", name = ""] = value.split(":");
  const model = NAMED_MODELS[value] ?? name;
  return {
    sessionId,
    toolCall: {
      toolCallId: `model-confirm-${questions}`,
      title: `Model Selection Warning: ${model}`,
      kind: "other",
      status: "pending",
      content: [{ type: "content", content: { type: "text", text: "Confirm only if you intend to switch now." } }],
      rawInput: { model, provider: QUESTION_PROVIDERS[picker] ?? picker, guards },
    },
    options: [
      { optionId: "allow_once", kind: "allow_once", name: "Switch anyway" },
      { optionId: "deny", kind: "reject_once", name: "Cancel" },
    ],
  };
}

const openSession = (request: AcpRequest) => ({
  configOptions: configOptions(request.params.sessionId ?? ""),
  modes: { currentModeId: "default", availableModes: [{ id: "default", name: "Default" }] },
});

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "hermes-agent", version: "0.23.5" },
      agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {}, close: {} } },
      authMethods: [],
    }),
  "session/new": (request, peer) => {
    const sessionId = `hermes-${process.pid}-${current.size + 1}`;
    current.set(sessionId, "openai-codex:plain");
    peer.reply(request, { sessionId, configOptions: configOptions(sessionId) });
  },
  "session/resume": (request, peer) => peer.reply(request, openSession(request)),
  "session/close": (request, peer) => {
    logEntry({ event: "closed", sessionId: request.params.sessionId });
    peer.reply(request, {});
  },
  "session/load": (request, peer) => peer.reply(request, openSession(request)),
  "session/set_config_option": async (request, peer) => {
    const { sessionId = "", value = "" } = request.params;
    const guards = GUARDS[value] ?? [];
    if (current.get(sessionId) !== value && guards.length > 0) {
      logEntry({ event: "asked", text: value, sessionId, pid: process.pid });
      const outcome = outcomeOf(await peer.ask("session/request_permission", confirmation(sessionId, value, guards)));
      logEntry({ event: "confirm", text: value, sessionId, outcome });
      if (outcome !== "allow_once") {
        peer.fail(request, { code: -32603, message: "Internal error", data: { details: "model_switch_cancelled" } });
        return;
      }
    }
    current.set(sessionId, value);
    peer.reply(request, { configOptions: configOptions(sessionId) });
  },
  "session/prompt": (request, peer) => {
    const { sessionId = "" } = request.params;
    logEntry({ event: "prompt", text: current.get(sessionId), sessionId });
    peer.say(sessionId, "Done.");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
