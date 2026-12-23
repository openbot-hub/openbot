import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { logEntry, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("2.4.5\n");
  process.exit(0);
}

const log = process.env.FAKE_LOG ?? "";
const cutLimit = Number(process.env.FAKE_CUTS ?? "1");
const together = Number(process.env.FAKE_TOGETHER ?? "1");
const loadsSessions = process.env.FAKE_NO_LOAD !== "1";
const exitMode = process.env.FAKE_EXIT ?? "exit";
const models = {
  currentModelId: "opencode/big-pickle",
  availableModels: [{ modelId: "opencode/big-pickle", name: "Big Pickle" }],
};
const cuts = () => (existsSync(log) ? readFileSync(log, "utf8").split('"event":"cut"').length - 1 : 0);
let count = 0;
let waiting = 0;

function end() {
  logEntry({ event: "cut", pid: process.pid });
  if (exitMode === "held-errors")
    spawn("sleep", ["6"], { stdio: ["ignore", "ignore", "inherit"], detached: true }).unref();
  process.exit(1);
}

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentCapabilities: loadsSessions
        ? { loadSession: true, sessionCapabilities: { resume: {} } }
        : { loadSession: false },
    }),
  "session/new": (request, peer) => peer.reply(request, { sessionId: `ses_${process.pid}_${++count}`, models }),
  "session/resume": (request, peer) => peer.reply(request, { models }),
  "session/load": (request, peer) => peer.reply(request, { models }),
  "session/prompt": (request, peer) => {
    const { sessionId } = request.params;
    const text = (request.params.prompt ?? []).map((part) => part.text ?? "").join("\n");
    logEntry({ event: "prompt", pid: process.pid, text });
    const continued = text.includes("Your last turn stopped before you finished");
    const cut = (text.includes("CUT-") || continued) && cuts() < cutLimit;
    if (!cut) {
      peer.say(sessionId, "Done.");
      peer.reply(request, { stopReason: "end_turn" });
      return;
    }
    if (text.includes("CUT-TOOLS"))
      peer.update(sessionId, {
        sessionUpdate: "tool_call",
        toolCallId: `tool-${++count}`,
        title: "sleep 60",
        kind: "execute",
        status: "in_progress",
        rawInput: { command: "sleep 60" },
      });
    else peer.say(sessionId, "Here is the first part");
    waiting += 1;
    if (waiting >= together) setTimeout(end, 400);
  },
});
