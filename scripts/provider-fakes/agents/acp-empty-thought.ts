import type { SessionUpdate } from "@agentclientprotocol/sdk";
import { type AcpPeer, type AcpRequest, logEntry, serveFakeAcpAgent } from "../acp-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("3000.17.20\n");
  process.exit(0);
}

const MODEL = "feed/fake";
const MODELS = { availableModels: [{ modelId: MODEL, name: "Feed Fake" }], currentModelId: MODEL };
let sessions = 0;

type Step = SessionUpdate | number;

const text = (value: string): SessionUpdate => ({
  sessionUpdate: "agent_message_chunk",
  content: { type: "text", text: value },
});
const thought = (value: string): SessionUpdate => ({
  sessionUpdate: "agent_thought_chunk",
  content: { type: "text", text: value },
});
const tool = (id: string): SessionUpdate[] => [
  { sessionUpdate: "tool_call", toolCallId: id, title: "read", kind: "read", status: "in_progress" },
  { sessionUpdate: "tool_call_update", toolCallId: id, status: "completed" },
];
const plan = (status: "in_progress" | "completed"): SessionUpdate => ({
  sessionUpdate: "plan",
  entries: [{ content: "Read the files", priority: "medium", status }],
});

const REPLY = "The files are intact. Run the backup again tonight.";

const SCRIPTS: Record<string, Step[]> = {
  "PLAN-EMPTY-THOUGHT": [
    plan("in_progress"),
    10,
    ...tool("read"),
    10,
    plan("completed"),
    10,
    text(REPLY),
    10,
    thought(""),
    50,
  ],
  "PLAN-SPACE-THOUGHT": [
    plan("in_progress"),
    10,
    ...tool("read"),
    10,
    plan("completed"),
    10,
    text(REPLY),
    10,
    thought(" \n"),
    50,
  ],
  "SPLIT-REPLY": [
    plan("in_progress"),
    10,
    ...tool("read"),
    10,
    plan("completed"),
    10,
    text("The files are intact. "),
    10,
    thought(""),
    10,
    text("Run the backup again tonight."),
    50,
  ],
  "PLAN-TEXT-THOUGHT": [
    plan("in_progress"),
    10,
    ...tool("read"),
    10,
    plan("completed"),
    10,
    text(REPLY),
    10,
    thought("Check the result."),
    50,
  ],
  "THOUGHT-SPACES": [
    ...tool("read"),
    10,
    thought("Check"),
    10,
    thought(" "),
    10,
    thought("the files."),
    10,
    text(REPLY),
    50,
  ],
  "TOOL-AFTER-REPLY": [
    ...tool("read"),
    10,
    text("Reading the second file."),
    10,
    ...tool("second"),
    10,
    text(REPLY),
    50,
  ],
};

function promptText(request: AcpRequest): string {
  return (request.params.prompt ?? []).map((block) => block.text ?? "").join("");
}

async function play(peer: AcpPeer, request: AcpRequest, sessionId: string, steps: readonly Step[]): Promise<void> {
  for (const step of steps) {
    if (typeof step === "number") await new Promise((done) => setTimeout(done, step));
    else peer.update(sessionId, step);
  }
  peer.reply(request, { stopReason: "end_turn", usage: { inputTokens: 1, outputTokens: 1, totalTokens: 2 } });
}

serveFakeAcpAgent({
  initialize: (request, peer) =>
    peer.reply(request, {
      protocolVersion: 1,
      agentInfo: { name: "Devin", version: "3000.17.20" },
      agentCapabilities: { loadSession: true },
      authMethods: [],
    }),
  "session/new": (request, peer) => {
    sessions += 1;
    peer.reply(request, { sessionId: `empty-thought-${process.pid}-${sessions}`, models: MODELS });
  },
  "session/prompt": (request, peer) => {
    const sessionId = request.params.sessionId ?? "";
    const prompt = promptText(request);
    const name = Object.keys(SCRIPTS).find((key) => prompt.includes(key));
    logEntry({ event: "prompt", sessionId, text: name ?? "other" });
    void play(peer, request, sessionId, name ? (SCRIPTS[name] ?? []) : [text("Hello.")]);
  },
});
