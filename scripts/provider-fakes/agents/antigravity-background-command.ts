import { existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { type AcpPeer, type AcpRequest, logEntry, serveFakeAcpAgent } from "../acp-agent";

const MODELS = { availableModels: [{ modelId: "gemini-fake", name: "Gemini Fake" }], currentModelId: "gemini-fake" };
const COMMAND = "tool-linger";
const ownReply = process.env.FAKE_OWN_REPLY === "1";
const silentWake = process.env.FAKE_SILENT_WAKE === "1";
const answerChunks: (string | { messageId: string; text: string })[] = process.env.FAKE_ANSWER
  ? JSON.parse(process.env.FAKE_ANSWER)
  : ["The report is ready."];
const continues = process.env.FAKE_CONTINUES;
const cancelled = new Set<string>();
const sessions = new Map<string, { cwd: string; updatedAt: number; commandAt: number | null; finished: boolean }>();
let opened = 0;
let replies = 0;

function promptText(request: AcpRequest): string {
  return (request.params.prompt ?? [])
    .map((block) => block.text ?? "")
    .join("")
    .replace(/^[\s\S]*<\/openbot-developer-instructions>/u, "")
    .trim();
}

function replyAfterCommand(peer: AcpPeer, sessionId: string): void {
  peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: COMMAND, status: "completed" });
  peer.say(sessionId, process.env.FAKE_OWN_REPLY_TEXT ?? "The command finished by itself.");
  peer.update(sessionId, { sessionUpdate: "usage_update", used: 100, size: 1000 });
}

function continueAfterCommand(peer: AcpPeer, sessionId: string, endPrompt: (stopReason: string) => void): void {
  const watch = setInterval(() => {
    if (cancelled.has(sessionId)) endPrompt("cancelled");
    if (!existsSync(join(process.env.FAKE_FINISH_DIR ?? "", sessionId))) return;
    clearInterval(watch);
    if (cancelled.has(sessionId)) {
      logEntry({ event: "stayed-stopped", sessionId });
      return;
    }
    peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: COMMAND, status: "completed" });
    for (const step of ["step-1", "step-2"]) {
      logEntry({ event: "step", sessionId });
      peer.update(sessionId, { sessionUpdate: "tool_call", toolCallId: step, title: step, status: "in_progress" });
      peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: step, status: "completed" });
    }
    peer.say(sessionId, "All work is done.");
    endPrompt("end_turn");
  }, 25);
}

function finishedCommand(sessionId: string, peer?: AcpPeer): boolean {
  const session = sessions.get(sessionId);
  if (!session) return false;
  const finish = join(process.env.FAKE_FINISH_DIR ?? "", sessionId);
  if (session.commandAt !== null && existsSync(finish) && statSync(finish).mtimeMs >= session.commandAt) {
    session.commandAt = null;
    session.finished = true;
    session.updatedAt += 1_000;
    logEntry({ event: "command-finished", sessionId });
    if (ownReply && peer) setTimeout(() => replyAfterCommand(peer, sessionId), 500);
  }
  return session.finished;
}

serveFakeAcpAgent(
  {
    initialize: (request, peer) =>
      peer.reply(request, {
        protocolVersion: 1,
        agentInfo: { name: "Antigravity ACP Server", version: process.env.FAKE_VERSION ?? "1.5.14" },
        agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {}, list: {} } },
        authMethods: [],
      }),
    "session/new": (request, peer) => {
      opened += 1;
      const sessionId = `agy-${process.pid}-${opened}`;
      sessions.set(sessionId, {
        cwd: request.params.cwd ?? "",
        updatedAt: Date.now(),
        commandAt: null,
        finished: false,
      });
      peer.reply(request, { sessionId, models: MODELS });
    },
    "session/resume": (request, peer) => {
      const sessionId = request.params.sessionId ?? "";
      if (!sessions.has(sessionId))
        sessions.set(sessionId, {
          cwd: request.params.cwd ?? "",
          updatedAt: Date.now(),
          commandAt: null,
          finished: false,
        });
      peer.reply(request, { models: MODELS });
    },
    "session/list": (request, peer) => {
      const listed = [...sessions.entries()]
        .filter(([sessionId, session]) => {
          finishedCommand(sessionId, peer);
          return session.cwd === request.params.cwd;
        })
        .map(([sessionId, session]) => ({
          sessionId,
          cwd: session.cwd,
          updatedAt: new Date(session.updatedAt).toISOString(),
        }));
      logEntry({ event: "list" });
      peer.reply(request, { sessions: listed });
    },
    "session/prompt": (request, peer) => {
      const sessionId = request.params.sessionId ?? "";
      const text = promptText(request);
      logEntry({ event: "prompt", sessionId, text });
      if (process.env.FAKE_PROMPT_ERROR)
        return peer.fail(request, { code: -32603, message: process.env.FAKE_PROMPT_ERROR });
      const session = sessions.get(sessionId);
      if (text.endsWith("linger") && session) {
        session.commandAt = Date.now();
        session.finished = false;
        if (process.env.FAKE_ANSWER) peer.say(sessionId, "Checking the build.");
        peer.update(sessionId, {
          sessionUpdate: "tool_call",
          toolCallId: COMMAND,
          title: "ffprobe -",
          kind: "execute",
          status: "in_progress",
          rawInput: { CommandLine: "ffprobe -" },
        });
        for (const chunk of answerChunks) {
          if (typeof chunk === "string") peer.say(sessionId, chunk);
          else
            peer.update(sessionId, {
              sessionUpdate: "agent_message_chunk",
              messageId: chunk.messageId,
              content: { type: "text", text: chunk.text },
            });
        }
        peer.update(sessionId, { sessionUpdate: "usage_update", used: 100, size: 1000 });
        if (continues) {
          let open = continues === "prompt";
          continueAfterCommand(peer, sessionId, (stopReason) => {
            if (open) peer.reply(request, { stopReason });
            open = false;
          });
          if (open) return;
        }
      } else if (text.includes("<openbot_background_wake>") && finishedCommand(sessionId)) {
        peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: COMMAND, status: "completed" });
        if (!silentWake) peer.say(sessionId, "The command finished.");
      } else if (text.endsWith("status") && session?.commandAt) {
        session.commandAt = null;
        session.finished = true;
        peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: COMMAND, status: "completed" });
        peer.say(sessionId, "The command already finished.");
      } else peer.say(sessionId, "ok");
      replies += 1;
      peer.reply(request, {
        stopReason: "end_turn",
        usage: { inputTokens: replies, outputTokens: 1, totalTokens: replies + 1 },
      });
    },
  },
  {
    onNotification: (method, params) => {
      if (method !== "session/cancel" || !params.sessionId) return;
      cancelled.add(params.sessionId);
      logEntry({ event: "cancel", sessionId: params.sessionId });
    },
  },
);
