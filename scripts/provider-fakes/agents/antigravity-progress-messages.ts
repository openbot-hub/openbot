import { existsSync, watch } from "node:fs";
import { dirname } from "node:path";
import type { SessionUpdate } from "@agentclientprotocol/sdk";
import { type AcpHandler, type AcpParams, type AcpRequest, logEntry, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("1.5.27\n");
  process.exit(0);
}

const MODEL = "gemini-4-neon";
const MODELS = { availableModels: [{ modelId: MODEL, name: "Gemini 4 Neon" }], currentModelId: MODEL };
const NOTE = "I will write a number, then wait.";
const NUMBERS = ["Number 1: 17", "Number 2: 42", "Number 3: 8"];
const ANSWER = "All 3 numbers are written.";
const STEER_NOTE = "Waiting for the next number.";
const STEER_ANSWER = "5 + 5 = 10";
const STEER_NUMBER = "Number 2: 42";
const STEER_FINAL = "Both numbers are written.";
const FINISH_CHECK = "OpenBot finish check";
const servers = new Map<string, NonNullable<AcpParams["mcpServers"]>>();
let sessions = 0;

type McpServer = NonNullable<AcpParams["mcpServers"]>[number];

async function mcpRequest(server: McpServer, method: string, id: number, params: unknown): Promise<string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
  };
  for (const header of server.headers ?? []) headers[header.name] = header.value;
  const response = await fetch(server.url ?? "", {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id, method, params }),
  });
  return response.text();
}

function mcpAnswer(text: string): { result?: { isError?: boolean; tools?: readonly { name: string }[] } } {
  return JSON.parse(text.startsWith("{") ? text : (/^data: (.*)$/mu.exec(text)?.[1] ?? "{}"));
}

function openBotServer(sessionId: string): McpServer | undefined {
  return (servers.get(sessionId) ?? []).find((entry) => entry.type === "http" && entry.name === "openbot");
}

async function listedTools(server: McpServer): Promise<string[]> {
  await mcpRequest(server, "initialize", 1, {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "fake-agy", version: "1" },
  });
  return (mcpAnswer(await mcpRequest(server, "tools/list", 2, {})).result?.tools ?? []).map((tool) => tool.name);
}

const text = (value: string): SessionUpdate => ({
  sessionUpdate: "agent_message_chunk",
  content: { type: "text", text: value },
});

function progressStep(id: string, value: string, status: "pending" | "completed"): SessionUpdate {
  return {
    sessionUpdate: status === "pending" ? "tool_call" : "tool_call_update",
    toolCallId: id,
    title: "Run mcp_openbot_send_progress_message",
    kind: "other",
    status,
    rawInput: { ServerName: "openbot", ToolName: "send_progress_message", Arguments: { text: value } },
  };
}

function afterRelease(release: string | undefined): Promise<void> {
  if (!release) return Promise.resolve();
  return new Promise((released) => {
    const watcher = watch(dirname(release), () => {
      if (!existsSync(release)) return;
      watcher.close();
      released();
    });
    if (existsSync(release)) {
      watcher.close();
      released();
    }
  });
}

const steeredPrompts = new Map<string, AcpRequest>();
let progressCalls = 0;

async function sendProgress(peer: Parameters<AcpHandler>[1], sessionId: string, value: string) {
  const server = openBotServer(sessionId);
  progressCalls += 1;
  const id = `progress-call-${progressCalls}`;
  peer.update(sessionId, progressStep(id, value, "pending"));
  const answer = server
    ? mcpAnswer(
        await mcpRequest(server, "tools/call", 100 + progressCalls, {
          name: "send_progress_message",
          arguments: { text: value },
        }),
      )
    : {};
  logEntry({ event: "call", sessionId, value, shown: answer.result?.isError === false });
  peer.update(sessionId, progressStep(id, value, "completed"));
}

async function startSteeredProgress(peer: Parameters<AcpHandler>[1], request: AcpRequest, sessionId: string) {
  const server = openBotServer(sessionId);
  if (server) await listedTools(server);
  await sendProgress(peer, sessionId, NUMBERS[0] ?? "");
  peer.update(sessionId, text(STEER_NOTE));
  steeredPrompts.set(sessionId, request);
  logEntry({ event: "waiting", sessionId });
}

async function answerSteer(
  peer: Parameters<AcpHandler>[1],
  request: AcpRequest,
  sessionId: string,
  previous: AcpRequest,
  prompt: string,
) {
  peer.reply(previous, { stopReason: "end_turn" });
  logEntry({ event: "steered", sessionId, prompt });
  await afterRelease(process.env.FAKE_AFTER_STEER_RELEASE);
  await sendProgress(peer, sessionId, STEER_ANSWER);
  await sendProgress(peer, sessionId, STEER_NUMBER);
  peer.update(sessionId, text(STEER_FINAL));
  peer.reply(request, { stopReason: "end_turn" });
}

async function playProgress(peer: Parameters<AcpHandler>[1], request: AcpRequest, sessionId: string) {
  const server = openBotServer(sessionId);
  const tools = server ? await listedTools(server) : [];
  logEntry({ event: "tools", sessionId, offered: tools.includes("send_progress_message") });
  peer.update(sessionId, text(NOTE));
  for (const [index, value] of NUMBERS.entries()) {
    const id = `progress-${index}`;
    peer.update(sessionId, progressStep(id, value, "pending"));
    const answer = server
      ? mcpAnswer(
          await mcpRequest(server, "tools/call", 10 + index, {
            name: "send_progress_message",
            arguments: { text: value },
          }),
        )
      : {};
    logEntry({ event: "call", sessionId, value, shown: answer.result?.isError === false });
    peer.update(sessionId, progressStep(id, value, "completed"));
    await new Promise((done) => setTimeout(done, 20));
  }
  peer.update(sessionId, text(ANSWER));
  peer.reply(request, { stopReason: "end_turn" });
}

const open = (sessionId: string, request: AcpRequest, peer: Parameters<AcpHandler>[1]) => {
  servers.set(sessionId, request.params.mcpServers ?? []);
  peer.reply(request, request.method === "session/new" ? { sessionId, models: MODELS } : { models: MODELS });
};

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "Antigravity ACP Server", version: "1.5.27" },
      agentCapabilities: { loadSession: true, sessionCapabilities: { resume: {} } },
      authMethods: [],
    }),
  "session/new": (request, peer) => {
    sessions += 1;
    open(`agy-${process.pid}-${sessions}`, request, peer);
  },
  "session/resume": (request, peer) => open(request.params.sessionId ?? "", request, peer),
  "session/load": (request, peer) => open(request.params.sessionId ?? "", request, peer),
  "session/set_model": (request, peer) => peer.reply(request, {}),
  "session/prompt": (request, peer) => {
    const sessionId = String(request.params.sessionId ?? "");
    const prompt = (request.params.prompt ?? []).map((block) => block.text ?? "").join("");
    if (prompt.includes(FINISH_CHECK)) {
      logEntry({ event: "finish-check", sessionId, prompt });
      peer.say(sessionId, JSON.stringify({ verdict: "done" }));
      peer.reply(request, { stopReason: "end_turn" });
      return;
    }
    const steered = steeredPrompts.get(sessionId);
    if (steered) {
      steeredPrompts.delete(sessionId);
      void answerSteer(peer, request, sessionId, steered, prompt);
      return;
    }
    if (prompt.includes("PROGRESS-STEER")) {
      void startSteeredProgress(peer, request, sessionId);
      return;
    }
    if (prompt.includes("PROGRESS-NUMBERS")) {
      void playProgress(peer, request, sessionId);
      return;
    }
    peer.say(sessionId, "Hello.");
    peer.reply(request, { stopReason: "end_turn" });
  },
});
