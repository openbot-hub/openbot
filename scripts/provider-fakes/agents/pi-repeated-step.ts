import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { isDynamicRecord, type DynamicRecord as RpcRecord } from "@openbot/contracts/runtime-values";

if (process.argv.includes("--version")) {
  process.stdout.write("1.10.0\n");
  process.exit(0);
}

const STEP_CAP = 60;
const STEP_PACE_MS = 20;
const NAMELESS_CALL_ERROR =
  "The tool did not run. The tool_call has no name. Put the qualified name that tool_search gives in name, such as openbot.history_read, and send the call again.";

let sessionFile = join(process.env.FAKE_DIR ?? process.cwd(), `pi-${process.pid}.jsonl`);
const usage = { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 };
let running: { text: string; steps: number; aborted: boolean } | null = null;

interface ScriptedStep {
  toolName: string;
  args: RpcRecord;
  isError: boolean;
  content: RpcRecord[];
}

function log(entry: RpcRecord): void {
  const path = process.env.FAKE_LOG;
  if (path) appendFileSync(path, `${JSON.stringify({ ...entry, pid: process.pid })}\n`);
}

function write(record: RpcRecord): void {
  process.stdout.write(`${JSON.stringify(record)}\n`);
}

function answer(command: RpcRecord, data: RpcRecord = {}): void {
  write({ type: "response", id: command.id, command: command.type, success: true, data });
}

function refuse(command: RpcRecord, error: string): void {
  write({ type: "response", id: command.id, command: command.type, success: false, error });
}

function assistant(content: RpcRecord[], stopReason = "stop"): void {
  write({ type: "message_end", message: { role: "assistant", content, stopReason, usage } });
}

function scriptFor(text: string): ((index: number) => ScriptedStep) | null {
  if (text.includes("SAME-NAMELESS-CALL"))
    return () => ({
      toolName: "mcp__openbot__tool_call",
      args: { arguments: {} },
      isError: true,
      content: [{ type: "text", text: JSON.stringify({ error: NAMELESS_CALL_ERROR }) }],
    });
  if (text.includes("DIFFERENT-FAILED-CALLS"))
    return (index) => ({
      toolName: "mcp__openbot__tool_call",
      args: { name: `openbot.missing_${index}`, arguments: {} },
      isError: true,
      content: [{ type: "text", text: JSON.stringify({ error: `No tool named openbot.missing_${index}.` }) }],
    });
  if (text.includes("POLL-UNTIL-READY"))
    return () => ({
      toolName: "bash",
      args: { command: "sleep 1; cat build-status.txt" },
      isError: false,
      content: [{ type: "text", text: "still building" }],
    });
  if (text.includes("CHANGING-SCREENSHOTS"))
    return (index) => ({
      toolName: "mcp__openbot_browser__screenshot",
      args: { tabId: "tab-1" },
      isError: false,
      content: [{ type: "image", data: Buffer.from(`frame ${index}`).toString("base64"), mimeType: "image/png" }],
    });
  return null;
}

function step(index: number, scripted: ScriptedStep): void {
  const toolCallId = `call_${index}`;
  write({ type: "tool_execution_start", toolCallId, toolName: scripted.toolName, args: scripted.args });
  assistant([{ type: "toolCall", id: toolCallId, name: scripted.toolName, arguments: scripted.args }], "toolUse");
  write({
    type: "tool_execution_end",
    toolCallId,
    toolName: scripted.toolName,
    args: scripted.args,
    isError: scripted.isError,
    result: { content: scripted.content },
  });
}

function done(): void {
  write({ type: "message_update", assistantMessageEvent: { type: "text_delta", contentIndex: 0, delta: "Done." } });
  assistant([{ type: "text", text: "Done." }]);
}

function loop(text: string, script: (index: number) => ScriptedStep): void {
  const state = { text, steps: 0, aborted: false };
  running = state;
  const next = () => {
    if (state.aborted) return;
    if (state.steps >= STEP_CAP) {
      log({ event: "stopped", text, steps: state.steps, aborted: false });
      done();
      write({ type: "agent_settled" });
      running = null;
      return;
    }
    state.steps += 1;
    step(state.steps, script(state.steps));
    setTimeout(next, STEP_PACE_MS);
  };
  next();
}

function abortRun(): void {
  if (!running) return;
  running.aborted = true;
  log({ event: "stopped", text: running.text, steps: running.steps, aborted: true });
  assistant([], "aborted");
  write({ type: "agent_settled" });
  running = null;
}

const handlers: Record<string, (command: RpcRecord) => void> = {
  get_state: (command) => answer(command, { sessionFile, isStreaming: running !== null, isCompacting: false }),
  switch_session: (command) => {
    sessionFile = String(command.sessionPath);
    answer(command, { cancelled: false });
  },
  get_session_stats: (command) => answer(command, { tokens: { ...usage } }),
  prompt: (command) => {
    const text = String(command.message ?? "");
    log({ event: "prompt", text, sessionFile });
    answer(command, { disposition: "started" });
    const script = scriptFor(text);
    if (script) {
      loop(text, script);
      return;
    }
    done();
    write({ type: "agent_settled" });
  },
  abort: (command) => {
    log({ event: "abort", running: running !== null });
    abortRun();
    answer(command);
  },
  clear_queue: (command) => answer(command, { steering: [], followUp: [] }),
  get_messages: (command) => answer(command, { messages: [] }),
  get_available_models: (command) =>
    answer(command, { models: [{ provider: "openrouter", id: "fake/loop", name: "Fake loop", reasoning: true }] }),
  set_model: (command) => answer(command, { provider: "openrouter", id: "fake/loop" }),
  set_thinking_level: (command) => answer(command),
};

let exited = false;
function exit(): void {
  if (exited) return;
  exited = true;
  process.exit(0);
}

process.on("SIGTERM", exit);
createInterface({ input: process.stdin })
  .on("line", (line) => {
    const command = line.trim() ? JSON.parse(line) : null;
    if (!isDynamicRecord(command)) return;
    const handler = handlers[String(command.type)];
    if (handler) handler(command);
    else refuse(command, `The fake Pi does not implement ${String(command.type)}.`);
  })
  .on("close", exit);
