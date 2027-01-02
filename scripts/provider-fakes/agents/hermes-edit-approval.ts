import { existsSync, writeFileSync } from "node:fs";
import { logEntry, promptText, serveFakeAcpAgent } from "../acp-agent";

const offersChoice = process.env.FAKE_EDIT_APPROVAL !== "none";
const refused = process.env.FAKE_REFUSED_POLICY;
const lostTurn = process.env.FAKE_LOST_TURN;
const BUSY = "Mode changes apply when the session is idle; try again after this turn.";
const LOST = "Mode changes wait for the lost turn: send `/discard lost-1` here.";
let busySets = Number(process.env.FAKE_BUSY_SETS ?? 0);
let current = process.env.FAKE_EDIT_POLICY ?? "ask";

if (process.argv.includes("discard") && lostTurn) {
  writeFileSync(lostTurn, "");
  process.exit(0);
}

const configOptions = () =>
  offersChoice
    ? [
        {
          id: "edit_approval_policy",
          name: "Edits",
          category: "mode",
          type: "select",
          currentValue: current,
          options: ["ask", "workspace_session", "session"].map((value) => ({ value, name: value })),
        },
      ]
    : [];

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "hermes-agent", version: "1.1.3" },
      agentCapabilities: { loadSession: true, sessionCapabilities: { close: {} } },
    }),
  "session/new": (request, peer) =>
    peer.reply(request, {
      sessionId: `s-${process.pid}`,
      models: { availableModels: [{ modelId: "scripted", name: "Scripted" }], currentModelId: "scripted" },
      configOptions: configOptions(),
    }),
  "session/close": (request, peer) => peer.reply(request, {}),
  "session/load": async (request, peer) => {
    logEntry({ event: "load", text: current });
    await new Promise((next) => setTimeout(next, 500));
    peer.reply(request, {
      models: { availableModels: [{ modelId: "scripted", name: "Scripted" }], currentModelId: "scripted" },
      modes: { currentModeId: "default", availableModes: [] },
      configOptions: configOptions(),
    });
  },
  "session/set_config_option": async (request, peer) => {
    const value = String(request.params.value);
    const busy = value === "ask" && busySets > 0;
    const lost = value === "ask" && lostTurn !== undefined && !existsSync(lostTurn);
    if (busy) busySets -= 1;
    if (busy || lost || value === refused) {
      const message = busy ? BUSY : lost ? LOST : "The setting was refused.";
      logEntry({ event: "refused", text: value });
      if (busy || lost) peer.say(request.params.sessionId, `${message}\n`);
      peer.fail(request, { code: -32603, message });
      return;
    }
    logEntry({ event: "set", text: value });
    if (value === "session") await new Promise((next) => setTimeout(next, Number(process.env.FAKE_SET_MS ?? 0)));
    current = value;
    peer.reply(request, { configOptions: configOptions() });
  },
  "session/prompt": async (request, peer) => {
    logEntry({ event: "prompt", text: current });
    if (promptText(request).includes("HOLD")) await new Promise((next) => setTimeout(next, 800));
    logEntry({ event: "end", text: current });
    peer.say(request.params.sessionId, "PONG");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
