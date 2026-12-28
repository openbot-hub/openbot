import type { SessionConfigOption } from "@agentclientprotocol/sdk";
import { logEntry, serveFakeAcpAgent } from "../acp-agent";

const MODEL_UPDATE_DELAY_MS = 50;
const MODEL_EFFORTS: Readonly<Record<string, readonly string[]>> = {
  auto: [],
  "claude-opus-5.5": ["low", "medium", "high", "xhigh", "max"],
  "gpt-6-luna": ["none", "low", "medium", "high", "xhigh", "max"],
};
const engine = process.argv[process.argv.indexOf("--agent-engine") + 1];
const v3 = process.argv.includes("--agent-engine") && engine === "v3";
const models = new Map<string, string>();
const efforts = new Map<string, string>();
let sessions = 0;

logEntry({ event: "start", argv: process.argv.slice(2) });

function configOptions(sessionId: string, withModel: boolean): SessionConfigOption[] {
  const mode: SessionConfigOption = {
    id: "mode",
    name: "Mode",
    category: "mode",
    type: "select",
    currentValue: "vibe",
    options: [{ value: "vibe", name: "Default" }],
  };
  if (!withModel) return [mode];
  const model = models.get(sessionId) ?? "auto";
  const levels = MODEL_EFFORTS[model] ?? [];
  return [
    mode,
    {
      id: "model",
      name: "Model",
      category: "model",
      type: "select",
      currentValue: model,
      options: Object.keys(MODEL_EFFORTS).map((value) => ({ value, name: value })),
    },
    ...(levels.length > 0
      ? [
          {
            id: "effortLevel",
            name: "Effort",
            category: "thought_level",
            type: "select" as const,
            currentValue: efforts.get(sessionId) ?? "medium",
            options: levels.map((value) => ({ value, name: value })),
          },
        ]
      : []),
  ];
}

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "Kiro CLI Agent", version: "3.14.0" },
      agentCapabilities: { loadSession: true },
      authMethods: [],
    }),
  "session/new": (request, peer) => {
    sessions += 1;
    const sessionId = `kiro-${process.pid}-${sessions}`;
    if (!v3) {
      peer.reply(request, {
        sessionId,
        models: {
          currentModelId: "auto",
          availableModels: Object.keys(MODEL_EFFORTS).map((modelId) => ({ modelId, name: modelId })),
        },
      });
      return;
    }
    peer.reply(request, { sessionId, configOptions: configOptions(sessionId, false) });
    setTimeout(
      () =>
        peer.update(sessionId, {
          sessionUpdate: "config_option_update",
          configOptions: configOptions(sessionId, true),
        }),
      MODEL_UPDATE_DELAY_MS,
    );
  },
  "session/set_config_option": (request, peer) => {
    const sessionId = request.params.sessionId ?? "";
    const { configId, value } = request.params;
    logEntry({ event: "set", sessionId, configId, value });
    if (!v3) {
      peer.fail(request, { code: -32601, message: "Method not found", data: "session/set_config_option" });
      return;
    }
    if (configId === "model" && value) models.set(sessionId, value);
    if (configId === "effortLevel" && value) efforts.set(sessionId, value);
    peer.reply(request, { configOptions: configOptions(sessionId, true) });
  },
  "session/prompt": (request, peer) => {
    const sessionId = request.params.sessionId ?? "";
    logEntry({ event: "prompt", sessionId, model: models.get(sessionId), effort: efforts.get(sessionId) });
    peer.say(sessionId, "pong");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
