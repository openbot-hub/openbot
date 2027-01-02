import { join } from "node:path";
import { answer, log, type RpcRecord, serveFakePi, write } from "../pi-agent";

if (process.argv.includes("--version")) {
  process.stdout.write("1.6.0\n");
  process.exit(0);
}

let sessionFile = join(process.env.FAKE_DIR ?? process.cwd(), `pi-${process.pid}.jsonl`);
let scenario = "AFTER";
let responses = 0;
let timer: NodeJS.Timeout | null = null;
const MAX_RESPONSES = 25;

function respond(): void {
  if (scenario === "AFTER" || responses >= MAX_RESPONSES) {
    write({
      type: "message_end",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "Done." }],
        stopReason: "stop",
        usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 },
      },
    });
    write({ type: "agent_settled" });
    return;
  }
  responses += 1;
  log({ event: "model_response", index: responses });
  write({ type: "agent_start" });
  write({
    type: "tool_execution_start",
    toolCallId: `step-${responses}`,
    toolName: "read",
    args: { index: responses },
  });
  write({
    type: "tool_execution_end",
    toolCallId: `step-${responses}`,
    toolName: "read",
    result: { content: [{ type: "text", text: `result-${responses}` }] },
  });
  write({
    type: "message_end",
    message: {
      role: "assistant",
      content: [{ type: "toolCall", id: `step-${responses}`, name: "read", arguments: { index: responses } }],
      stopReason: "toolUse",
      usage: {
        input: scenario === "TOKENS" ? 600 : 1,
        output: 1,
        cacheRead: 0,
        cacheWrite: 0,
        cost: { total: scenario === "COST" ? 0.13 : 0 },
      },
    },
  });
  timer = setTimeout(respond, 10);
}

function stop(): boolean {
  if (!timer) return false;
  clearTimeout(timer);
  timer = null;
  return true;
}

const handlers: Record<string, (command: RpcRecord) => void> = {
  get_state: (command) => answer(command, { sessionFile, isStreaming: false, isCompacting: false }),
  switch_session: (command) => {
    sessionFile = String(command.sessionPath);
    answer(command, { cancelled: false });
  },
  get_session_stats: (command) => answer(command, { tokens: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 } }),
  prompt: (command) => {
    const text = String(command.message ?? "");
    scenario = ["STEPS", "TOKENS", "COST", "TIME", "AFTER"].find((name) => text.trim().endsWith(name)) ?? "AFTER";
    responses = 0;
    log({ event: "prompt", text });
    answer(command, { disposition: "started" });
    respond();
  },
  abort: (command) => {
    const stopped = stop();
    log({ event: "abort", stopped });
    answer(command);
    write({
      type: "message_end",
      message: {
        role: "assistant",
        content: [{ type: "text", text: "" }],
        stopReason: "aborted",
        usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
      },
    });
    write({ type: "agent_settled" });
  },
  clear_queue: (command) => answer(command, { steering: [], followUp: [] }),
  get_messages: (command) => answer(command, { messages: [] }),
  get_available_models: (command) =>
    answer(command, { models: [{ provider: "openrouter", id: "fake/budget", name: "Fake budget", reasoning: true }] }),
  set_model: (command) => answer(command, { provider: "openrouter", id: "fake/budget" }),
  set_thinking_level: (command) => answer(command),
};

serveFakePi(handlers, stop);
