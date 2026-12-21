import { existsSync } from "node:fs";
import { join } from "node:path";
import { type AcpPeer, type AcpRequest, logEntry, serveFakeAcpAgent } from "../acp-agent";

const FLAVORS = {
  opencode: { version: "2.4.5", model: "opencode/model-one", name: "Model One" },
  antigravity: { version: "1.5.11", model: "gemini-4-neon", name: "Gemini 4 Neon" },
};
const flavor = process.env.FAKE_FLAVOR === "antigravity" ? FLAVORS.antigravity : FLAVORS.opencode;
const provider = process.env.FAKE_FLAVOR === "antigravity" ? "antigravity" : "opencode";
const control = process.env.FAKE_CONTROL ?? "";

if (process.argv.includes("--version")) {
  process.stdout.write(`${flavor.version}\n`);
  process.exit(0);
}

const promptText = (request: AcpRequest) => (request.params.prompt ?? []).map((part) => part.text ?? "").join(" ");

function setup(request: AcpRequest, peer: AcpPeer, sessionId: string): void {
  peer.reply(request, {
    sessionId,
    models: { availableModels: [{ modelId: flavor.model, name: flavor.name }], currentModelId: flavor.model },
  });
}

function answerWhenReleased(text: string, answer: () => void): void {
  if (!text.includes("hold")) {
    answer();
    return;
  }
  const timer = setInterval(() => {
    if (!existsSync(join(control, "go"))) return;
    clearInterval(timer);
    answer();
  }, 20);
}

let sessions = 0;
serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } },
      authMethods: [],
    }),
  "session/new": (request, peer) => {
    sessions += 1;
    setup(request, peer, `${provider}-${process.pid}-${sessions}`);
  },
  "session/resume": (request, peer) => setup(request, peer, request.params.sessionId ?? ""),
  "session/load": (request, peer) => setup(request, peer, request.params.sessionId ?? ""),
  "session/list": (request, peer) => peer.reply(request, { sessions: [] }),
  "session/prompt": (request, peer) => {
    const sessionId = request.params.sessionId ?? "";
    const text = promptText(request).slice(-300);
    logEntry({ event: "prompt", provider, model: flavor.model, text });
    answerWhenReleased(text, () => {
      peer.say(sessionId, "Done.");
      peer.reply(request, { stopReason: "end_turn" });
    });
  },
});
