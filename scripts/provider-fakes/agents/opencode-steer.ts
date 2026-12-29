import { type AcpPeer, type AcpRequest, logEntry, promptText, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("2.3.0\n");
  process.exit(0);
}

const MODELS = {
  availableModels: [{ modelId: "opencode/fake-free", name: "Fake Free" }],
  currentModelId: "opencode/fake-free",
};
const agentName = process.env.FAKE_AGENT_NAME ?? "OpenCode";
const steers = process.env.FAKE_NO_STEERING !== "1";
const neverRunning = process.env.FAKE_NEVER_RUNNING === "1";
const idleSteer = process.env.FAKE_IDLE_STEER;
const replyIds = process.env.FAKE_REPLY_IDS === "1";
const workAfterSteer = process.env.FAKE_WORK_AFTER_STEER === "1";
const steersPerTurn = Number(process.env.FAKE_STEERS_PER_TURN ?? "1");
const heldReply = process.env.FAKE_HELD_REPLY === "1";
const steerAt = process.env.FAKE_STEER_AT;
const retriesAnswer = process.env.FAKE_RETRY_ANSWER === "1";
const open = new Map<string, AcpRequest>();
const steered = new Map<string, number>();
let count = 0;

function sayInMessage(peer: AcpPeer, sessionId: string, messageId: string, value: string): void {
  peer.update(sessionId, { sessionUpdate: "agent_message_chunk", messageId, content: { type: "text", text: value } });
}

function answerSteer(peer: AcpPeer, sessionId: string, steer: string): void {
  const index = (steered.get(sessionId) ?? 0) + 1;
  steered.set(sessionId, index);
  if (index === 1 && !steerAt) sayInMessage(peer, sessionId, "msg-ready", heldReply ? "</think>Ready." : "dy.");
  setTimeout(() => {
    const thinksInside = process.env.FAKE_THINK_ANSWER === "inside";
    if (process.env.FAKE_THINK_ANSWER === "1")
      peer.update(sessionId, {
        sessionUpdate: "agent_thought_chunk",
        messageId: `thought-answer-${index}`,
        content: { type: "text", text: "The user asks why." },
      });
    if (retriesAnswer) {
      sayInMessage(peer, sessionId, "msg-cut", "answer: swi");
      peer.update(sessionId, {
        sessionUpdate: "session_info_update",
        _meta: { "opencode/retry": { attempt: 2, error: { message: "Provider overloaded" } } },
      });
    }
    if (thinksInside) {
      sayInMessage(peer, sessionId, `msg-answer-${index}`, "answer: ");
      peer.update(sessionId, {
        sessionUpdate: "agent_thought_chunk",
        messageId: `msg-answer-${index}:reasoning:0`,
        content: { type: "text", text: "The user asks why." },
      });
    }
    sayInMessage(peer, sessionId, `msg-answer-${index}`, thinksInside ? steer : `answer: ${steer}`);
    if (index < steersPerTurn) return;
    const prompt = open.get(sessionId);
    open.delete(sessionId);
    if (workAfterSteer) {
      peer.update(sessionId, {
        sessionUpdate: "tool_call",
        toolCallId: "tool-2",
        title: "Switch branch",
        kind: "execute",
        status: "in_progress",
      });
      peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "tool-2", status: "completed" });
      sayInMessage(peer, sessionId, "msg-done", "done");
    }
    if (prompt) peer.reply(prompt, { stopReason: "end_turn" });
  }, 200);
}

function runStep(peer: AcpPeer, sessionId: string, toolCallId: string, status: "in_progress" | "completed"): void {
  peer.update(sessionId, {
    sessionUpdate: "tool_call",
    toolCallId,
    title: "Read app",
    kind: "execute",
    status: "in_progress",
  });
  if (status === "completed")
    peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId, status: "completed" });
}

function openStepBeforeSteer(peer: AcpPeer, sessionId: string): void {
  sayInMessage(peer, sessionId, "msg-ready", "Ready.");
  runStep(peer, sessionId, "tool-before", steerAt === "tool" ? "in_progress" : "completed");
  if (steerAt === "thinking" || steerAt === "text")
    peer.update(sessionId, {
      sessionUpdate: "agent_thought_chunk",
      messageId: "msg-step",
      content: { type: "text", text: "The next app." },
    });
  peer.update(sessionId, { sessionUpdate: "usage_update", used: 100, size: 1000 });
}

function answerTwoSteers(peer: AcpPeer, sessionId: string, steer: string): void {
  const index = (steered.get(sessionId) ?? 0) + 1;
  steered.set(sessionId, index);
  if (index === 1) {
    endStepBeforeAnswer(peer, sessionId);
    peer.update(sessionId, {
      sessionUpdate: "agent_thought_chunk",
      messageId: "msg-first",
      content: { type: "text", text: "The user asks." },
    });
    peer.update(sessionId, {
      sessionUpdate: "plan",
      entries: [{ content: "Answer", priority: "medium", status: "in_progress" }],
    });
    return;
  }
  setTimeout(() => {
    sayInMessage(peer, sessionId, "msg-first", "answer: the first question");
    runStep(peer, sessionId, "tool-first", "completed");
    sayInMessage(peer, sessionId, "msg-second", `answer: ${steer}`);
    runStep(peer, sessionId, "tool-second", "completed");
    sayInMessage(peer, sessionId, "msg-done", "done");
    const prompt = open.get(sessionId);
    open.delete(sessionId);
    if (prompt) peer.reply(prompt, { stopReason: "end_turn" });
  }, 200);
}

function endStepBeforeAnswer(peer: AcpPeer, sessionId: string): void {
  if (steerAt === "tool")
    peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "tool-before", status: "completed" });
  if (steerAt !== "thinking" && steerAt !== "text") return;
  sayInMessage(peer, sessionId, "msg-step", "Now I read app two.");
  if (steerAt === "thinking") runStep(peer, sessionId, "tool-step", "completed");
}

function finish(peer: AcpPeer, sessionId: string, reply: string): void {
  const prompt = open.get(sessionId);
  if (!prompt) return;
  open.delete(sessionId);
  peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "tool-1", status: "completed" });
  peer.say(sessionId, reply);
  peer.reply(prompt, { stopReason: "end_turn" });
}

serveFakeAcpAgent(
  {
    initialize: (request, peer) =>
      peer.reply(request, {
        protocolVersion: 1,
        agentInfo: { name: agentName, version: steers ? "2.3.0" : "2.2.6" },
        agentCapabilities: { loadSession: true, promptCapabilities: { image: true } },
        authMethods: [],
        ...(steers ? { _meta: { steering: { supported: true } } } : {}),
      }),
    "session/new": (request, peer) => {
      count += 1;
      peer.reply(request, { sessionId: `ses-${process.pid}-${count}`, models: MODELS });
    },
    "session/prompt": (request, peer) => {
      const sessionId = request.params.sessionId ?? "";
      const prompt = promptText(request);
      logEntry({ event: "prompt", sessionId, text: prompt });
      if (replyIds && /(^|>)ask$/u.test(prompt)) {
        open.set(sessionId, request);
        if (steerAt) openStepBeforeSteer(peer, sessionId);
        else if (heldReply) {
          sayInMessage(peer, sessionId, "msg-before", "Before.");
          sayInMessage(peer, sessionId, "msg-ready", "<think>Plan");
          peer.update(sessionId, { sessionUpdate: "usage_update", used: 100, size: 1000 });
        } else sayInMessage(peer, sessionId, "msg-ready", "Rea");
        return;
      }
      if (!/(^|>)work$/u.test(prompt)) {
        peer.say(sessionId, "ok");
        peer.reply(request, { stopReason: "end_turn" });
        return;
      }
      open.set(sessionId, request);
      peer.update(sessionId, {
        sessionUpdate: "tool_call",
        toolCallId: "tool-1",
        title: "Long build",
        kind: "execute",
        status: "in_progress",
      });
    },
    "_session/steering": (request, peer) => {
      const sessionId = request.params.sessionId ?? "";
      const text = promptText(request);
      logEntry({
        event: "steering",
        sessionId,
        text,
        content: (request.params.prompt ?? []).map((block) => block.type),
      });
      if (!steers) {
        peer.fail(request, { code: -32601, message: "Method not found" });
        return;
      }
      if (neverRunning || !open.has(sessionId)) {
        peer.reply(request, { outcome: "promptRequired", reason: "noRunningTurn" });
        finish(peer, sessionId, "done without steering");
        return;
      }
      if (idleSteer === "before") {
        finish(peer, sessionId, "done before the steer");
        peer.reply(request, { outcome: "injected" });
        return;
      }
      if (idleSteer === "after") {
        peer.update(sessionId, { sessionUpdate: "tool_call_update", toolCallId: "tool-1", status: "completed" });
        peer.say(sessionId, "done before the steer");
        peer.reply(request, { outcome: "injected" });
        const prompt = open.get(sessionId);
        open.delete(sessionId);
        if (prompt) setTimeout(() => peer.reply(prompt, { stopReason: "end_turn" }), 200);
        return;
      }
      peer.reply(request, { outcome: "injected" });
      if (steerAt && steersPerTurn === 2) {
        answerTwoSteers(peer, sessionId, text);
        return;
      }
      if (steerAt) endStepBeforeAnswer(peer, sessionId);
      if (replyIds) answerSteer(peer, sessionId, text);
      else finish(peer, sessionId, `steered: ${text}`);
    },
  },
  {
    onNotification: (method, params) => {
      if (method !== "session/cancel") return;
      logEntry({ event: "cancel", sessionId: params.sessionId ?? "" });
    },
  },
);
