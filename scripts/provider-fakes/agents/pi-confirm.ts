import { appendFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { isDynamicRecord, type DynamicRecord as RpcRecord } from "@openbot/contracts/runtime-values";

if (process.argv.includes("--version")) {
  process.stdout.write("1.6.0\n");
  process.exit(0);
}

const sessionFile = join(process.env.FAKE_DIR ?? process.cwd(), `pi-${process.pid}.jsonl`);
let streaming = false;

function log(entry: RpcRecord): void {
  const path = process.env.FAKE_LOG;
  if (path) appendFileSync(path, `${JSON.stringify(entry)}\n`);
}

function write(record: RpcRecord): void {
  process.stdout.write(`${JSON.stringify(record)}\n`);
}

function answer(command: RpcRecord, data: RpcRecord = {}): void {
  write({ type: "response", id: command.id, command: command.type, success: true, data });
}

function settle(text: string): void {
  streaming = false;
  const usage = { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 };
  write({
    type: "message_end",
    message: { role: "assistant", content: [{ type: "text", text }], stopReason: "stop", usage },
  });
  write({ type: "agent_settled" });
}

const handlers: Record<string, (command: RpcRecord) => void> = {
  get_state: (command) => answer(command, { sessionFile, isStreaming: streaming, isCompacting: false }),
  switch_session: (command) => answer(command, { cancelled: false }),
  prompt: (command) => {
    const text = String(command.message);
    log({ event: "prompt", text });
    streaming = true;
    answer(command, { disposition: "started" });
    if (text.includes(process.env.FAKE_ASK_MARK ?? "ASK"))
      write({ type: "extension_ui_request", id: "confirm-1", method: "confirm", title: "Gate", message: "Run it?" });
    else settle("Pi read the message.");
  },
  abort: (command) => {
    answer(command);
    if (streaming) settle("aborted");
  },
  extension_ui_response: (command) => {
    log({ event: "dialog", confirmed: command.confirmed ?? null, cancelled: command.cancelled === true });
    settle("The dialog ended.");
  },
};

createInterface({ input: process.stdin }).on("line", (line) => {
  const command = line.trim() ? JSON.parse(line) : null;
  if (!isDynamicRecord(command)) return;
  const handler = handlers[String(command.type)];
  if (handler) handler(command);
  else answer(command);
});
