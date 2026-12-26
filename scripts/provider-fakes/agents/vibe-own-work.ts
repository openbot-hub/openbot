import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { type AcpPeer, logEntry, serveFakeAcpAgent } from "../acp-agent";

const CHILD = "child-0a1b2c";
const PROCESS = "process-3d4e5f";
const finishDir = process.env.FAKE_FINISH_DIR ?? "";
const childDir = join(process.env.VIBE_HOME ?? "", "logs", "session", "unified", CHILD);
const MODELS = { availableModels: [{ modelId: "vibe-fake", name: "Vibe Fake" }], currentModelId: "vibe-fake" };
const sessions = new Map<string, { cwd: string; updatedAt: number }>();
const running = new Set<string>();

function writeChildStatus(type: string, tokenUsage: object | null): void {
  mkdirSync(childDir, { recursive: true });
  const session = { status: { type }, updatedAt: Date.now(), tokenUsage };
  writeFileSync(join(childDir, "listing-summary.json"), JSON.stringify({ entry: { session } }));
}

function finishWork(sessionId: string): void {
  const session = sessions.get(sessionId);
  for (const work of running) {
    if (!session || !existsSync(join(finishDir, work))) continue;
    running.delete(work);
    session.updatedAt = Date.now();
    if (work === CHILD) writeChildStatus("idle", { totalTokens: 15 });
    logEntry({ event: "work-finished", text: work });
  }
}

function start(peer: AcpPeer, sessionId: string, work: string): void {
  running.add(work);
  const toolCallId = `effect-${work}`;
  peer.update(sessionId, { sessionUpdate: "tool_call", toolCallId, title: "Starting", status: "in_progress" });
  if (work === CHILD) writeChildStatus("idle", null);
  peer.update(sessionId, {
    sessionUpdate: "tool_call_update",
    toolCallId,
    status: "completed",
    ...(work === CHILD
      ? { _meta: { tool_name: "agents.spawn", effect_kind: "subagent", child_session_id: CHILD } }
      : {
          _meta: { tool_name: "process.start", effect_kind: "process" },
          rawOutput: { processId: PROCESS, status: "running" },
        }),
  });
  if (work === CHILD)
    setTimeout(() => {
      if (running.has(CHILD)) writeChildStatus("running", null);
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
    const sessionId = `vibe-${process.pid}-${sessions.size + 1}`;
    sessions.set(sessionId, { cwd: request.params.cwd ?? "", updatedAt: Date.now() });
    peer.reply(request, { sessionId, models: MODELS });
  },
  "session/list": (request, peer) => {
    logEntry({ event: "list" });
    peer.reply(request, {
      sessions: [...sessions].map(([sessionId, { cwd, updatedAt }]) => ({
        sessionId,
        cwd,
        updatedAt: new Date(updatedAt).toISOString(),
      })),
    });
  },
  "session/prompt": (request, peer) => {
    const sessionId = request.params.sessionId ?? "";
    const session = sessions.get(sessionId);
    const text = (request.params.prompt ?? []).map((block) => block.text ?? "").join("");
    const wake = text.includes("openbot_background_wake");
    logEntry({ event: wake ? "wake" : "prompt", sessionId, text });
    if (text.includes("start subagent")) start(peer, sessionId, CHILD);
    if (text.includes("start process")) start(peer, sessionId, PROCESS);
    peer.say(sessionId, wake ? "The work is done." : "Started it.");
    if (session) session.updatedAt = Date.now();
    peer.reply(request, { stopReason: "end_turn" });
  },
});
