import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { createInterface } from "node:readline";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";

interface Request {
  id?: number | string;
  method?: string;
  params?: { threadId?: string; model?: string; input?: { text?: string }[] };
}

if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.160.1\n");
  process.exit(0);
}

const catalogFile = process.env.FAKE_CATALOG ?? "";
const logFile = process.env.FAKE_LOG ?? "";
const accountsRoot = process.env.FAKE_ACCOUNTS ?? "";
const releaseFile = process.env.FAKE_RELEASE ?? "";
const email = process.env.CODEX_HOME?.startsWith(accountsRoot) ? "second@example.com" : "first@example.com";
const FREE_WINDOW = { usedPercent: 5, windowDurationMins: 300, resetsAt: Math.floor(Date.now() / 1000) + 3600 };
let serial = 0;

const write = (message: DynamicRecord) => process.stdout.write(`${JSON.stringify(message)}\n`);
const nextId = (kind: string) => {
  serial += 1;
  return `${kind}-${process.pid}-${serial}`;
};

function runTurn(id: Request["id"], { threadId, model, input = [] }: NonNullable<Request["params"]>): boolean {
  const turnId = nextId("turn");
  const held = input.some(({ text }) => text?.includes("HOLD"));
  appendFileSync(logFile, `${JSON.stringify({ threadId, model, held })}\n`);
  write({ id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
  write({ method: "turn/started", params: { threadId, turn: { id: turnId } } });
  if (!held) return finishTurn(threadId, turnId);
  const wait = setInterval(() => {
    if (!existsSync(releaseFile)) return;
    clearInterval(wait);
    finishTurn(threadId, turnId);
  }, 20);
  return true;
}

function finishTurn(threadId: string | undefined, turnId: string): boolean {
  const item = { type: "agentMessage", id: nextId("message"), text: "Done.", phase: "final_answer" };
  write({ method: "item/completed", params: { threadId, turnId, item } });
  return write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
}

function answer({ id, method, params = {} }: Request): boolean {
  const reply = (result: DynamicRecord) => write({ id, result });
  switch (method) {
    case "initialize":
    case "config/batchWrite":
      return reply({});
    case "account/read":
      return reply({ account: { type: "chatgpt", email } });
    case "account/rateLimits/read":
      return reply({
        rateLimits: { limitId: "codex", primary: FREE_WINDOW, secondary: null },
        rateLimitsByLimitId: null,
      });
    case "model/list":
      return reply({ data: JSON.parse(readFileSync(catalogFile, "utf8")) });
    case "plugin/list":
      return reply({ marketplaces: [] });
    case "config/read":
      return reply({
        config: { mcp_servers: {} },
        layers: [
          {
            name: { type: "user", file: "/fake/.codex/config.toml", profile: null },
            version: "1",
            config: { mcp_servers: {} },
          },
        ],
      });
    case "thread/start":
      return reply({ thread: { id: nextId("thread"), turns: [] } });
    case "thread/resume":
    case "thread/read":
      return reply({ thread: { id: params.threadId, turns: [] } });
    case "thread/unsubscribe":
      return reply({ status: "Unsubscribed" });
    case "thread/turns/list":
    case "thread/items/list":
      return reply({ data: [], nextCursor: null });
    case "turn/start":
      return runTurn(id, params);
    default:
      return write({ id, error: { code: -32601, message: `Method not found: ${method}` } });
  }
}

createInterface({ input: process.stdin }).on("line", (line) => {
  const message: Request = JSON.parse(line);
  if (message.method && message.id !== undefined) answer(message);
});
