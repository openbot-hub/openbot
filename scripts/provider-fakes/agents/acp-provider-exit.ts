import { existsSync, readFileSync } from "node:fs";
import { logEntry, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("2.4.5\n");
  process.exit(0);
}

const model = "opencode/big-pickle";
const models = { currentModelId: model, availableModels: [{ modelId: model, name: "Big Pickle" }] };
const scenario = process.env.FAKE_SCENARIO;
const log = process.env.FAKE_LOG ?? "";
let count = 0;

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } },
    }),
  "session/new": (request, peer) => {
    if (request.params.cwd?.startsWith(process.env.FAKE_AGENTS_ROOT ?? "")) {
      const first = !existsSync(log);
      logEntry({ event: "open" });
      if (scenario === "always" || (scenario === "once" && first)) process.exit(1);
    }
    peer.reply(request, { sessionId: `ses_${process.pid}_${++count}`, models });
  },
  "session/resume": (request, peer) => {
    const first = !readFileSync(log, "utf8").includes('"resume"');
    logEntry({ event: "resume", session: request.params.sessionId });
    if (scenario === "resume" && first) process.exit(1);
    peer.reply(request, { models });
  },
  "session/prompt": (request, peer) => {
    logEntry({ event: "prompt", session: request.params.sessionId });
    if (scenario === "sent") process.exit(1);
    peer.say(request.params.sessionId, "Done.");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
