import { readFileSync, writeFileSync } from "node:fs";
import { logEntry, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("1.6.1\n");
  process.exit(0);
}

const MODELS = ["gemini-helium", "gemini-4-neon"];
const controlPath = process.env.FAKE_CONTROL ?? "";

function takeEmptySession(): boolean {
  const control: { emptySessions: number } = JSON.parse(readFileSync(controlPath, "utf8"));
  if (control.emptySessions <= 0) return false;
  writeFileSync(controlPath, JSON.stringify({ emptySessions: control.emptySessions - 1 }));
  return true;
}

let count = 0;
serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "Antigravity ACP Server", version: "1.6.1" },
      agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } },
      authMethods: [],
    }),
  "session/new": (request, peer) => {
    count += 1;
    const ids = takeEmptySession() ? [] : MODELS;
    logEntry({ event: "session/new", pid: process.pid, at: Date.now(), models: ids });
    peer.reply(request, {
      sessionId: `agy-${process.pid}-${count}`,
      models: { availableModels: ids.map((modelId) => ({ modelId, name: modelId })), currentModelId: ids[0] ?? "" },
    });
  },
  "session/prompt": (request, peer) => peer.reply(request, { stopReason: "end_turn" }),
});
