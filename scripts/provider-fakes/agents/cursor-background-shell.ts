import { spawn } from "node:child_process";
import { logEntry, serveFakeAcpAgent } from "../acp-agent";

const MODEL = "gpt-fake";
const setup = { models: { availableModels: [{ modelId: MODEL, name: "Fake" }], currentModelId: MODEL } };
const PRINTING_JOB = "for step in 1 2 3 4 5 6 7 8; do echo $step; sleep 0.5; done; echo finished";
let count = 0;

function startToolServer() {
  spawn("sleep", ["600"], { stdio: "ignore" });
}

function startBackgroundShell(text: string) {
  const shell = spawn("/bin/sh", ["-c", PRINTING_JOB], { detached: true, stdio: ["ignore", "pipe", "pipe"] });
  let output = "";
  shell.stdout.on("data", (chunk: Buffer) => {
    output += chunk.toString("utf8");
  });
  shell.once("close", () => {
    if (output.includes("finished")) logEntry({ event: "shell-finished", text, pid: process.pid });
  });
}

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentCapabilities: { loadSession: true, sessionCapabilities: { list: {} } },
      authMethods: [],
    }),
  "session/new": (request, peer) => {
    startToolServer();
    count += 1;
    peer.reply(request, { sessionId: `s-${process.pid}-${count}`, ...setup });
  },
  "session/load": (request, peer) => {
    startToolServer();
    peer.reply(request, setup);
  },
  "session/prompt": (request, peer) => {
    const { sessionId } = request.params;
    const text = request.params.prompt?.at(-1)?.text ?? "";
    logEntry({ event: "prompt", text, pid: process.pid });
    if (text.startsWith("shell")) {
      startBackgroundShell(text);
      const toolCallId = `shell-${count}-${Date.now()}`;
      peer.update(sessionId, {
        sessionUpdate: "tool_call",
        toolCallId,
        title: "`npm test`",
        kind: "execute",
        status: "pending",
        rawInput: { command: "npm test" },
      });
      peer.update(sessionId, {
        sessionUpdate: "tool_call_update",
        toolCallId,
        status: "completed",
        rawOutput: { exitCode: 0, stdout: "", stderr: "" },
      });
    }
    peer.say(sessionId, "OK");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
