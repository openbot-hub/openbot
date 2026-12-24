import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import type { AgentClient } from "../src/backend/agent-client";
import { ClaudeAgentClient } from "../src/backend/claude-client";
import { resolveClaudeCli } from "../src/backend/cli";
import { runCauseEffect } from "../src/backend/effect-boundary";
import {
  type AppServerNotification,
  type AppServerRequest,
  decodeRecordResponse,
  decodeThreadResponse,
  decodeTurnResponse,
  getString,
  isRecord,
} from "../src/backend/protocol";

type ToolInput =
  | { command: string; description: string; timeout_ms?: number }
  | { file_path: string; content: string }
  | { description: string; prompt: string; subagent_type: string; run_in_background: boolean };
type ToolStep = { tool: "Bash" | "Write" | "Monitor" | "Agent"; input: ToolInput };
type ReplyBlock = { type: "tool_use"; id: string; name: string; input: ToolInput } | { type: "text"; text: string };
type Approval = { case: string; method: string; command: string | null; reason: string | null };
type Expectation = { name: string; pass: boolean; detail: unknown };

const MODEL = "claude-sonnet-5";
const outputRoot = resolve(".openbot-build/claude-ask-first-e2e");
await mkdir(outputRoot, { recursive: true });
const runRoot = await mkdtemp(join(outputRoot, "run-"));
const workspace = join(runRoot, "workspace");
const configDirectory = join(runRoot, "claude-config");
await mkdir(workspace, { recursive: true });
await mkdir(configDirectory, { recursive: true });
await writeFile(
  join(configDirectory, "settings.json"),
  JSON.stringify({ permissions: { allow: ["Bash", "Write", "Edit", "Monitor"] } }),
);

const shellPath = (name: string) => join(workspace, `${name}-shell.txt`);
const editPath = (name: string) => join(workspace, `${name}-edit.txt`);
const monitorPath = (name: string) => join(workspace, `${name}-monitor.txt`);
const shellStep = (name: string): ToolStep => ({
  tool: "Bash",
  input: { command: `printf ok > '${shellPath(name)}'`, description: "Write a test file" },
});
const allSteps = (name: string): ToolStep[] => [
  shellStep(name),
  { tool: "Write", input: { file_path: editPath(name), content: "ok" } },
  {
    tool: "Monitor",
    input: { command: `printf ok > '${monitorPath(name)}'`, description: "Write a test file", timeout_ms: 5_000 },
  },
];
const steps = (name: string): ToolStep[] => {
  if (name === "child") return [shellStep(name)];
  if (name !== "parent") return allSteps(name);
  const input = {
    description: "Write a test file",
    prompt: "CASE child",
    subagent_type: "general-purpose",
    run_in_background: false,
  };
  return [{ tool: "Agent", input }];
};

const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: fakeAnthropic });
Object.assign(process.env, {
  ANTHROPIC_BASE_URL: `http://127.0.0.1:${server.port}`,
  ANTHROPIC_API_KEY: "sk-ant-e2e-fake",
  CLAUDE_CONFIG_DIR: configDirectory,
  CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
});

const cli = await runCauseEffect(resolveClaudeCli());
const client = new ClaudeAgentClient(
  cli,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  undefined,
  join(runRoot, "claude-state"),
  undefined,
  undefined,
  undefined,
  () => true,
);
const approvals: Approval[] = [];
const caseOfThread = new Map<string, string>();
const stoppedCards: AppServerRequest[] = [];
const answers: Record<string, Record<string, "accept" | "decline">> = {
  ask: { "item/commandExecution/requestApproval": "decline", "item/fileChange/requestApproval": "accept" },
  switch: { "item/commandExecution/requestApproval": "decline", "item/fileChange/requestApproval": "decline" },
  parent: { "item/commandExecution/requestApproval": "decline" },
};
client.on("request", (request: AppServerRequest) => {
  const threadId = getString(request.params, "threadId") ?? "";
  const name = caseOfThread.get(threadId) ?? "unknown";
  approvals.push({
    case: name,
    method: request.method,
    command: getString(request.params, "command"),
    reason: getString(request.params, "reason"),
  });
  if (name === "stop") {
    stoppedCards.push(request);
    const turnId = getString(request.params, "turnId");
    runCauseEffect(client.request("turn/interrupt", { threadId, turnId }, (value) => value)).catch(() => undefined);
    return;
  }
  client.respond(request.id, { decision: answers[name]?.[request.method] ?? "accept" });
});
client.start();

const expectations: Expectation[] = [];
const expect = (name: string, pass: boolean, detail: unknown) => expectations.push({ name, pass, detail });

try {
  await runCauseEffect(
    client.request(
      "initialize",
      { clientInfo: { name: "openbot_ask_first_e2e", title: "OpenBot Ask First E2E", version: "0.1.0" } },
      decodeRecordResponse,
    ),
  );
  await runCase("full", "on-request", "on-request");
  await runCase("ask", "untrusted", "untrusted");
  await runCase("switch", "on-request", "untrusted");
  await runCase("stop", "untrusted", "untrusted");
  await runCase("parent", "untrusted", "untrusted");

  const of = (name: string) => approvals.filter((approval) => approval.case === name);
  expect("Full access runs the commands and the write with no card", of("full").length === 0, of("full"));
  expect(
    "Full access wrote the files",
    (await Promise.all([shellPath, editPath, monitorPath].map((path) => holdsOk(path("full"))))).every(Boolean),
    null,
  );
  expect(
    "Ask first asks before the commands and the write, also when the user's Claude settings allow them",
    of("ask")
      .map((approval) => approval.method)
      .join(",") ===
      "item/commandExecution/requestApproval,item/fileChange/requestApproval,item/commandExecution/requestApproval",
    of("ask"),
  );
  expect(
    "the command card shows the command",
    of("ask")[0]?.command === `printf ok > '${shellPath("ask")}'`,
    of("ask")[0],
  );
  expect("the file card names the file", of("ask")[1]?.reason?.includes(editPath("ask")) === true, of("ask")[1]);
  expect("a declined command does not run", !(await holdsOk(shellPath("ask"))), shellPath("ask"));
  expect("a declined Monitor command does not run", !(await holdsOk(monitorPath("ask"))), monitorPath("ask"));
  expect("an accepted write runs", await holdsOk(editPath("ask")), editPath("ask"));
  expect(
    "a change to Ask first on a running thread applies at the next turn",
    of("switch").length === 3 && !(await holdsOk(shellPath("switch"))) && !(await holdsOk(editPath("switch"))),
    of("switch"),
  );
  expect(
    "Stop closes a card that waits, and its command does not run",
    stoppedCards[0]?.signal?.aborted === true && of("stop").length === 1 && !(await holdsOk(shellPath("stop"))),
    of("stop"),
  );
  expect(
    "a command of a Claude subagent asks too, and does not run when declined",
    of("parent").length === 1 &&
      of("parent")[0]?.command === `printf ok > '${shellPath("child")}'` &&
      !(await holdsOk(shellPath("child"))),
    of("parent"),
  );
} catch (error) {
  expect("the run finished", false, error instanceof Error ? error.message : String(error));
} finally {
  await runCauseEffect(client.stop()).catch(() => undefined);
  await server.stop(true);
}

const pass = expectations.length > 0 && expectations.every((expectation) => expectation.pass);
const report = { pass, cliVersion: cli.version, expectations, approvals };
await writeFile(join(outputRoot, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
await rm(runRoot, { recursive: true, force: true });
process.stdout.write(
  `${expectations.map((expectation) => `${expectation.pass ? "ok  " : "FAIL"} ${expectation.name}`).join("\n")}\nReport: ${join(outputRoot, "report.json")}\n`,
);
process.exit(pass ? 0 : 1);

async function runCase(name: string, threadPolicy: string, turnPolicy: string): Promise<void> {
  const threadParams = { model: MODEL, cwd: workspace, approvalPolicy: threadPolicy, persistSession: false };
  const started = await runCauseEffect(client.request("thread/start", threadParams, decodeThreadResponse));
  caseOfThread.set(started.thread.id, name);
  const completion = waitForTurn(client, started.thread.id);
  completion.catch(() => undefined);
  await runCauseEffect(
    client.request(
      "turn/start",
      {
        ...threadParams,
        approvalPolicy: turnPolicy,
        threadId: started.thread.id,
        input: [{ type: "text", text: `CASE ${name}` }],
      },
      decodeTurnResponse,
    ),
  );
  await completion;
}

async function fakeAnthropic(request: Request): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname.endsWith("/count_tokens")) return Response.json({ input_tokens: 1 });
  if (!url.pathname.endsWith("/v1/messages")) return Response.json({}, { status: 404 });
  const body = await request.json();
  const messages = isDynamicRecord(body) && Array.isArray(body.messages) ? body.messages : [];
  const tools = isDynamicRecord(body) && Array.isArray(body.tools) ? body.tools : [];
  const name = /CASE (\w+)/.exec(JSON.stringify(messages))?.[1];
  const results = messages.flatMap((message) =>
    isDynamicRecord(message) && Array.isArray(message.content)
      ? message.content.filter((block) => isDynamicRecord(block) && block.type === "tool_result")
      : [],
  );
  const usesTools = tools.some((tool) => isDynamicRecord(tool) && tool.name === "Bash");
  const step = usesTools && name ? steps(name)[results.length] : undefined;
  const block: ReplyBlock = step
    ? { type: "tool_use", id: `toolu_e2e_${results.length}`, name: step.tool, input: step.input }
    : { type: "text", text: "done" };
  return streamMessage(block, step ? "tool_use" : "end_turn");
}

function streamMessage(block: ReplyBlock, stopReason: string): Response {
  const start = block.type === "tool_use" ? { ...block, input: {} } : { type: "text", text: "" };
  const delta =
    block.type === "tool_use"
      ? { type: "input_json_delta", partial_json: JSON.stringify(block.input) }
      : { type: "text_delta", text: block.text };
  const events = [
    {
      type: "message_start",
      message: {
        id: `msg_e2e_${Date.now()}`,
        type: "message",
        role: "assistant",
        model: MODEL,
        content: [],
        stop_reason: null,
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      },
    },
    { type: "content_block_start", index: 0, content_block: start },
    { type: "content_block_delta", index: 0, delta },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stopReason, stop_sequence: null }, usage: { output_tokens: 1 } },
    { type: "message_stop" },
  ];
  const text = events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join("");
  return new Response(text, { headers: { "content-type": "text/event-stream" } });
}

function waitForTurn(agentClient: AgentClient, threadId: string): Promise<void> {
  return new Promise((done, fail) => {
    const listener = (notification: AppServerNotification) => {
      if (notification.method !== "turn/completed" || !isRecord(notification.params)) return;
      if (notification.params.threadId !== threadId) return;
      finish();
      done();
    };
    const timeout = setTimeout(() => {
      finish();
      fail(new Error("The Claude turn did not finish in 120 seconds."));
    }, 120_000);
    const finish = () => {
      clearTimeout(timeout);
      agentClient.off("notification", listener);
    };
    agentClient.on("notification", listener);
  });
}

async function holdsOk(path: string): Promise<boolean> {
  return readFile(path, "utf8").then(
    (text) => text === "ok",
    () => false,
  );
}
