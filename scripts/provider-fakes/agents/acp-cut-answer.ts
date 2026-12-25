import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { type AcpRequest, logEntry, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write(`${process.env.FAKE_CLI_VERSION ?? "2.4.5"}\n`);
  process.exit(0);
}

const log = process.env.FAKE_LOG ?? "";
const cutLimit = Number(process.env.FAKE_CUTS ?? "1");
const together = Number(process.env.FAKE_TOGETHER ?? "1");
const loadsSessions = process.env.FAKE_NO_LOAD !== "1";
const exitMode = process.env.FAKE_EXIT ?? "exit";
const steer = process.env.FAKE_STEER;
const continuesWell = process.env.FAKE_CONTINUES === "1";
const restart = process.env.FAKE_RESTART;
const isCursor = process.env.FAKE_CURSOR === "1";
const version = process.env.FAKE_VERSION;
const modelId = process.env.FAKE_MODEL ?? "opencode/big-pickle";
const models = { currentModelId: modelId, availableModels: [{ modelId, name: "Fake Model" }] };
const cuts = () => (existsSync(log) ? readFileSync(log, "utf8").split('"event":"cut"').length - 1 : 0);
let count = 0;
let waiting = 0;
let answering = false;
if (restart === "refuse" && cuts() > 0) process.exit(1);

function end() {
  logEntry({ event: "cut", pid: process.pid });
  if (exitMode === "held-errors")
    spawn("sleep", ["6"], { stdio: ["ignore", "ignore", "inherit"], detached: true }).unref();
  process.exit(1);
}

async function reachMcpServers(request: AcpRequest) {
  if (!isCursor) return;
  for (const { url, headers = [] } of request.params.mcpServers ?? []) {
    if (!url) continue;
    await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...Object.fromEntries(headers.map(({ name, value }) => [name, value])),
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "fake", version: "1" } },
      }),
    });
  }
}

serveFakeAcpAgent({
  initialize: (request, peer) => {
    if (restart === "hang" && cuts() > 0) return;
    logEntry({ event: "start", pid: process.pid });
    peer.reply(request, {
      protocolVersion: 1,
      ...(version ? { agentInfo: { name: "OpenCode", version } } : {}),
      agentCapabilities: loadsSessions
        ? {
            loadSession: true,
            sessionCapabilities: isCursor ? { list: {} } : { resume: {} },
            ...(steer === "prompt" ? { _meta: { "cognition.ai/midTurnPrompts": true } } : {}),
          }
        : { loadSession: false },
      ...(steer === "read" || steer === "unread" ? { _meta: { steering: { supported: true } } } : {}),
    });
  },
  "session/new": async (request, peer) => {
    await reachMcpServers(request);
    peer.reply(request, { sessionId: `ses_${process.pid}_${++count}`, models });
  },
  "session/resume": (request, peer) => peer.reply(request, { models }),
  "session/load": async (request, peer) => {
    await reachMcpServers(request);
    peer.reply(request, { models });
  },
  "session/prompt": (request, peer) => {
    const { sessionId } = request.params;
    const text = (request.params.prompt ?? []).map((part) => part.text ?? "").join("\n");
    logEntry({ event: "prompt", pid: process.pid, text });
    if (steer === "prompt" && answering) {
      setTimeout(end, 600);
      return;
    }
    const continued = text.includes("Your last turn stopped before you finished");
    if (text.includes("HOLD-") && !continued) {
      if (text.includes("HOLD-PARTIAL")) peer.say(sessionId, "Here is the first part");
      return;
    }
    const cut = (text.includes("CUT-") || (continued && !continuesWell)) && cuts() < cutLimit;
    if (!cut) {
      peer.say(sessionId, "Done.");
      peer.reply(request, { stopReason: "end_turn" });
      return;
    }
    answering = true;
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
    if (steer) return;
    waiting += 1;
    if (waiting >= together) setTimeout(end, 400);
  },
  "_session/steering": (request, peer) => {
    logEntry({ event: "steering", pid: process.pid });
    peer.reply(request, { outcome: "injected" });
    if (steer === "read") setTimeout(() => peer.say(request.params.sessionId, " and the next part"), 200);
    setTimeout(end, 600);
  },
});
