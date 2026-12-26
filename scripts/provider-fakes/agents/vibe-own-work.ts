import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type AcpPeer, logEntry, serveFakeAcpAgent } from "../acp-agent";

const CHILD = "child-0a1b2c";
const FIRST_COMMAND = "process-3d4e5f";
const SECOND_COMMAND = "process-6a7b8c";
const finishDir = process.env.FAKE_FINISH_DIR ?? "";
const savedSessions = join(process.env.VIBE_HOME ?? "", "logs", "session", "unified");
const MODELS = { availableModels: [{ modelId: "vibe-fake", name: "Vibe Fake" }], currentModelId: "vibe-fake" };
let opened = 0;
const running = new Set<string>();

function save(json: string, ...path: string[]): void {
  const file = join(savedSessions, ...path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, json);
}

function saveChild(type: string, tokenUsage: object | null): void {
  const session = { status: { type }, updatedAt: Date.now(), tokenUsage };
  save(JSON.stringify({ entry: { session } }), CHILD, "listing-summary.json");
}

function saveCommand(sessionId: string, id: string, finalized: boolean): void {
  save(JSON.stringify({ process_id: id, finalized }), sessionId, "processes", id, "output-state.json");
}

function finishWork(sessionId: string): void {
  for (const work of running) {
    if (!existsSync(join(finishDir, work))) continue;
    running.delete(work);
    if (work === CHILD) saveChild("idle", { totalTokens: 15 });
    else saveCommand(sessionId, work, true);
    logEntry({ event: "work-finished", text: work });
  }
}

function start(peer: AcpPeer, sessionId: string, work: string): void {
  running.add(work);
  const toolCallId = `effect-${work}`;
  peer.update(sessionId, { sessionUpdate: "tool_call", toolCallId, title: "Starting", status: "in_progress" });
  if (work === CHILD) saveChild("idle", null);
  else saveCommand(sessionId, work, false);
  peer.update(sessionId, {
    sessionUpdate: "tool_call_update",
    toolCallId,
    status: "completed",
    ...(work === CHILD
      ? { _meta: { tool_name: "agents.spawn", effect_kind: "subagent", child_session_id: CHILD } }
      : {
          _meta: { tool_name: "process.start", effect_kind: "process" },
          rawOutput: { processId: work, status: "running" },
        }),
  });
  if (work === CHILD)
    setTimeout(() => {
      if (running.has(CHILD)) saveChild("running", null);
    }, 200);
  setInterval(() => finishWork(sessionId), 50);
}

logEntry({ event: "started", text: process.env.VIBE_DISABLED_TOOLS ?? "" });
serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "@mistralai/mistral-vibe", version: "3.2.9" },
      agentCapabilities: { loadSession: true, sessionCapabilities: { list: {}, resume: {}, close: {} } },
    }),
  "session/new": (request, peer) => {
    opened += 1;
    const sessionId = `vibe-${process.pid}-${opened}`;
    peer.reply(request, { sessionId, models: MODELS });
  },
  "session/prompt": (request, peer) => {
    const sessionId = request.params.sessionId ?? "";
    const text = (request.params.prompt ?? []).map((block) => block.text ?? "").join("");
    const wake = text.includes("openbot_background_wake");
    logEntry({ event: wake ? "wake" : "prompt", sessionId, text });
    if (text.includes("start subagent")) start(peer, sessionId, CHILD);
    if (text.includes("start commands")) for (const id of [FIRST_COMMAND, SECOND_COMMAND]) start(peer, sessionId, id);
    peer.say(sessionId, wake ? "The work is done." : "Started it.");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
