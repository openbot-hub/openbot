import { randomUUID } from "node:crypto";
import { appendFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";

const args = process.argv.slice(2);
if (args.includes("--version")) {
  process.stdout.write("2.1.355 (Claude Code)\n");
  process.exit(0);
}

function option(name: string): string | null {
  const index = args.findIndex((arg) => arg === name || arg.startsWith(`${name}=`));
  if (index < 0) return null;
  return args[index] === name ? (args[index + 1] ?? null) : (args[index]?.slice(name.length + 1) ?? null);
}

const sessionId = option("--resume") ?? option("--session-id") ?? randomUUID();
const transcript = join(process.env.FAKE_PROJECTS ?? process.cwd(), `${sessionId}.jsonl`);
const releasePath = process.env.FAKE_RELEASE ?? "";
const usage = { input_tokens: 1, output_tokens: 1 };
let parentUuid: string | null = null;

function write(message: DynamicRecord): void {
  process.stdout.write(`${JSON.stringify({ parent_tool_use_id: null, session_id: sessionId, ...message })}\n`);
}

function save(type: string, uuid: unknown, message: unknown): void {
  const entry = { type, uuid, message, parentUuid, sessionId, timestamp: new Date().toISOString(), isSidechain: false };
  appendFileSync(transcript, `${JSON.stringify(entry)}\n`);
  parentUuid = String(uuid);
}

function stream(event: DynamicRecord): void {
  write({ type: "stream_event", uuid: randomUUID(), event });
}

function startMessage(): string {
  const id = `msg_${randomUUID()}`;
  stream({ type: "message_start", message: { id, type: "message", role: "assistant", content: [] } });
  return id;
}

function reply(prompt: DynamicRecord, id: string, content: DynamicRecord[], stopReason: string): void {
  const uuid = randomUUID();
  const message = {
    id,
    type: "message",
    role: "assistant",
    model: process.env.FAKE_MODEL,
    content,
    stop_reason: stopReason,
    usage,
  };
  save("assistant", uuid, message);
  write({ type: "assistant", uuid, message, user_message_uuid: prompt.uuid });
}

async function tool(
  prompt: DynamicRecord,
  call: { id: string; name: string; input: DynamicRecord },
  written: () => Promise<void> = async () => {},
): Promise<void> {
  const id = startMessage();
  const block = { type: "tool_use", id: call.id, name: call.name };
  stream({ type: "content_block_start", index: 0, content_block: { ...block, input: {} } });
  await written();
  const delta = { type: "input_json_delta", partial_json: JSON.stringify(call.input) };
  stream({ type: "content_block_delta", index: 0, delta });
  stream({ type: "content_block_stop", index: 0 });
  reply(prompt, id, [{ ...block, input: call.input }], "tool_use");
  const uuid = randomUUID();
  const message = { role: "user", content: [{ type: "tool_result", tool_use_id: call.id, content: "ok" }] };
  save("user", uuid, message);
  write({ type: "user", uuid, message });
}

async function released(suffix = ""): Promise<void> {
  while (!existsSync(`${releasePath}${suffix}`)) await new Promise((done) => setTimeout(done, 25));
}

let droppedWrite: DynamicRecord | null = null;

async function turn(prompt: DynamicRecord): Promise<void> {
  save("user", prompt.uuid, prompt.message);
  if (droppedWrite) {
    const dropped = droppedWrite;
    droppedWrite = null;
    endTurn(dropped, "", "aborted_streaming");
    await released("-dropped");
  } else if (JSON.stringify(prompt.message).includes("DROPPED-WRITE")) {
    droppedWrite = prompt;
    startMessage();
    const block = { type: "tool_use", id: "call_dropped", name: "Write", input: {} };
    stream({ type: "content_block_start", index: 0, content_block: block });
    return;
  }
  if (JSON.stringify(prompt.message).includes("LONG-WRITE")) {
    await tool(prompt, { id: "call_quick", name: "Bash", input: { command: "true" } });
    await tool(
      prompt,
      { id: "call_long", name: "Write", input: { file_path: "story.txt", content: "Story" } },
      released,
    );
  }
  reply(prompt, startMessage(), [{ type: "text", text: "Done." }], "end_turn");
  endTurn(prompt, "Done.", "completed");
}

function endTurn(prompt: DynamicRecord, result: string, reason: string): void {
  write({
    type: "result",
    subtype: "success",
    is_error: false,
    result,
    uuid: randomUUID(),
    user_message_uuid: prompt.uuid,
    user_message_uuids: [prompt.uuid],
    terminal_reason: reason,
    duration_ms: 1,
    duration_api_ms: 1,
    num_turns: 1,
    total_cost_usd: 0,
    usage,
    permission_denials: [],
  });
}

createInterface({ input: process.stdin })
  .on("line", (line) => {
    const message = line.trim() ? JSON.parse(line) : null;
    if (!isDynamicRecord(message)) return;
    if (message.type === "control_request")
      write({
        type: "control_response",
        response: { subtype: "success", request_id: message.request_id, response: {} },
      });
    else if (message.type === "user") void turn(message);
  })
  .on("close", () => process.exit(0));
