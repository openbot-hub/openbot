import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, defaultProviderModel } from "@openbot/contracts/ipc";
import { type WebSocket, WebSocketServer } from "ws";
import type { AgentClient } from "../src/backend/agent-client";
import { getString, isRecord } from "../src/backend/protocol";
import { completeLines } from "./complete-lines";
import { MODEL_CATALOG, SEARCH_MODEL } from "./provider-fakes/codex-code-mode-model";
import { idleAgentBrowser as browser } from "./provider-fakes/host";

const SCRIPT = resolve(import.meta.dirname, "network-change-session-e2e.ts");
const OUT = resolve(import.meta.dirname, "../.openbot-build/network-change-session-e2e");
const MODEL_HOST = "10.9.9.9";
const MODEL_PORT = 8080;
const START_LIMIT_MS = 20_000;
const ANSWER_LIMIT_MS = 15_000;
const BACKGROUND_WATCH_MS = 4_000;
const STOP_LIMIT_MS = 5_000;
const PROVIDERS = ["claude", "codex"] as const;
const CHANGES = [
  "address",
  "late-address",
  "tunnel-on",
  "late-tunnel",
  "tunnel-off",
  "undocked",
  "other-interface",
  "loopback-source",
  "background",
  "stopped-turn",
] as const;
const SAME_CONNECTION: readonly Change[] = ["other-interface", "loopback-source"];
type Provider = (typeof PROVIDERS)[number];
type Change = (typeof CHANGES)[number];

interface ModelRequest {
  from: string;
  marks: string[];
}

interface CaseReport {
  provider: string;
  change: string;
  answerMs?: number;
  newConnection?: boolean;
  keptHistory?: boolean;
  backgroundAlive?: boolean;
  passed: boolean;
  error?: string;
}

const NETWORK = `
set -e
unshare -n sleep 120 & SERVER=$!
sleep 0.3
server() { nsenter -t $SERVER -n "$@"; }
ip link add c0 type veth peer name s0 netns $SERVER
ip link set lo up; ip addr add 10.0.1.2/24 dev c0; ip link set c0 up; ip route add default via 10.0.1.1
server ip link set lo up; server ip addr add ${MODEL_HOST}/32 dev lo
server ip addr add 10.0.1.1/24 dev s0; server ip link set s0 up
server ip route add 10.8.0.0/24 via 10.0.1.2
tunnel_on() {
  ip link add wg0 type wireguard; ip addr add 10.8.0.2/24 dev wg0; ip link set wg0 up
  ip rule add from 10.8.0.2 lookup 100; ip route add default via 10.0.1.1 table 100
  ip route replace default dev wg0
}
[ "$CHANGE" != tunnel-off ] || tunnel_on
if [ "$CHANGE" = loopback-source ]; then
  ip addr add 10.7.7.7/32 dev lo; server ip route add 10.7.7.7/32 via 10.0.1.2
  ip route replace default via 10.0.1.1 src 10.7.7.7
fi
nsenter -t $SERVER -n bun "$SCRIPT" model & MODEL=$!
trap 'kill $MODEL $SERVER 2>/dev/null || true' EXIT
new_address() {
  ip addr add 10.0.2.2/24 dev c0
  server ip addr del 10.0.1.1/24 dev s0; server ip addr add 10.0.2.1/24 dev s0
  ip route replace default via 10.0.2.1
}
(
  while [ ! -e "$WORK/change" ]; do sleep 0.05; done
  case "$CHANGE" in
    tunnel-on) tunnel_on ;;
    tunnel-off) ip link del wg0; ip route add default via 10.0.1.1 ;;
    loopback-source) ;;
    other-interface) ip link add docker0 type dummy; ip addr add 172.17.0.1/16 dev docker0; ip link set docker0 up ;;
    late-address) ip addr del 10.0.1.2/24 dev c0; touch "$WORK/changed"; sleep 3; new_address ;;
    late-tunnel) ip route del default; touch "$WORK/changed"; sleep 3; tunnel_on ;;
    undocked)
      ip link add e0 type veth peer name f0 netns $SERVER; ip addr add 10.0.5.2/24 dev e0; ip link set e0 up
      server ip addr add 10.0.5.1/24 dev f0; server ip link set f0 up
      ip route replace default via 10.0.5.1; touch "$WORK/docked"
      while [ ! -e "$WORK/undock" ]; do sleep 0.05; done
      ip addr del 10.0.1.2/24 dev c0 ;;
    *) ip addr del 10.0.1.2/24 dev c0; new_address ;;
  esac
  touch "$WORK/changed"
) &
while [ ! -e "$WORK/listening" ]; do sleep 0.05; done
unshare -U --map-user=1000 --map-group=1000 bun "$SCRIPT" agent "$PROVIDER" "$CHANGE"
`;

const requestLog = (work: string) => join(work, "requests.jsonl");
const marksIn = (text: string) => [...text.matchAll(/MARK-\d/gu)].map(([mark]) => mark);

function codexEvents(id: number, item: ReturnType<typeof codexItem>) {
  const response = { id: `response_${id}`, status: "completed", output: [item] };
  const usage = { input_tokens: 1, output_tokens: 1, total_tokens: 2 };
  return [
    { type: "response.created", response: { id: response.id, status: "in_progress" } },
    { type: "response.output_item.done", output_index: 0, item },
    { type: "response.completed", response: { ...response, usage } },
  ];
}

function codexItem(id: number, answer: string, command: string | null) {
  return command === null
    ? {
        type: "message",
        id: `message_${id}`,
        role: "assistant",
        phase: "final_answer",
        content: [{ type: "output_text", text: answer }],
      }
    : {
        type: "function_call",
        id: `call_item_${id}`,
        call_id: `call_${id}`,
        name: "exec_command",
        arguments: JSON.stringify({ cmd: command, yield_time_ms: 250 }),
      };
}

function claudeEvents(id: number, model: string, answer: string, command: string | null) {
  const usage = { input_tokens: 1, output_tokens: 1 };
  const block =
    command === null
      ? { start: { type: "text", text: "" }, delta: { type: "text_delta", text: answer } }
      : {
          start: { type: "tool_use", id: `toolu_${id}`, name: "Bash", input: {} },
          delta: {
            type: "input_json_delta",
            partial_json: JSON.stringify({ command, description: "Background step", run_in_background: true }),
          },
        };
  const message = { id: `msg_${id}`, type: "message", role: "assistant", model, content: [], stop_reason: null, usage };
  return [
    { type: "message_start", message },
    { type: "content_block_start", index: 0, content_block: block.start },
    { type: "content_block_delta", index: 0, delta: block.delta },
    { type: "content_block_stop", index: 0 },
    {
      type: "message_delta",
      delta: { stop_reason: command === null ? "end_turn" : "tool_use", stop_sequence: null },
      usage,
    },
    { type: "message_stop" },
  ];
}

async function runModel(work: string, change: string) {
  let requests = 0;
  let commandSent = false;
  let lastMark = "MARK-0";
  const answerFor = (raw: string, from: string) => {
    const marks = marksIn(raw);
    lastMark = marks.at(-1) ?? lastMark;
    if (marks.length > 0) appendFileSync(requestLog(work), `${JSON.stringify({ from, marks })}\n`);
    const command = change === "background" && lastMark === "MARK-1" && !commandSent;
    if (command) commandSent = true;
    return {
      id: ++requests,
      answer: lastMark.replace("MARK", "ANSWER"),
      command: command ? `sleep ${process.env.BACKGROUND_SECONDS}` : null,
      silent: change === "stopped-turn" && marks.at(-1) === "MARK-2",
    };
  };
  const server = createServer((request, response) => {
    let raw = "";
    request.on("data", (chunk) => {
      raw += chunk;
    });
    request.on("end", () => {
      const codex = request.url?.endsWith("/responses") ?? false;
      if (request.method !== "POST" || (!codex && !request.url?.includes("/messages")))
        return response.writeHead(404).end();
      const body = JSON.parse(raw || "{}");
      const model = getString(body, "model") ?? "";
      if (!isRecord(body) || body.stream !== true) {
        const usage = { input_tokens: 1, output_tokens: 1 };
        const content = [{ type: "text", text: "ok" }];
        response.setHeader("content-type", "application/json");
        return response.end(
          JSON.stringify({
            id: "m",
            type: "message",
            role: "assistant",
            model,
            content,
            stop_reason: "end_turn",
            usage,
          }),
        );
      }
      const { id, answer, command, silent } = answerFor(
        raw,
        `${request.socket.remoteAddress}:${request.socket.remotePort}`,
      );
      if (silent) return;
      response.writeHead(200, { "content-type": "text/event-stream" });
      const events = codex ? codexEvents(id, codexItem(id, answer, command)) : claudeEvents(id, model, answer, command);
      for (const event of events) response.write(`event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`);
      response.end();
    });
  });
  server.keepAliveTimeout = 3_600_000;
  const sockets = new WebSocketServer({ server });
  sockets.on("connection", (socket: WebSocket, request) => {
    socket.on("message", (data) => {
      const raw = data.toString();
      const { id, answer, command, silent } = answerFor(
        raw,
        `${request.socket.remoteAddress}:${request.socket.remotePort}`,
      );
      if (silent) return;
      for (const event of codexEvents(id, codexItem(id, answer, command))) socket.send(JSON.stringify(event));
    });
  });
  await new Promise<void>((done) => server.listen(MODEL_PORT, MODEL_HOST, done));
  writeFileSync(join(work, "listening"), "");
}

async function waitFor(label: string, read: () => boolean | Promise<boolean>, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  while (!(await read())) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

function runsBackgroundCommand(): boolean {
  const command = `sleep\0${process.env.BACKGROUND_SECONDS}\0`;
  return readdirSync("/proc").some((entry) => {
    try {
      return readFileSync(`/proc/${entry}/cmdline`, "utf8") === command;
    } catch {
      return false;
    }
  });
}

function modelRequests(work: string): ModelRequest[] {
  if (!existsSync(requestLog(work))) return [];
  return completeLines(readFileSync(requestLog(work), "utf8"))
    .filter(Boolean)
    .map((line): ModelRequest => JSON.parse(line));
}

async function runAgent(work: string, provider: Provider, change: Change) {
  const home = join(work, "home");
  const codexHome = join(home, ".codex");
  const claudeHome = join(home, ".claude");
  mkdirSync(codexHome, { recursive: true });
  mkdirSync(claudeHome, { recursive: true });
  Object.assign(process.env, {
    HOME: home,
    CODEX_HOME: codexHome,
    CLAUDE_CONFIG_DIR: claudeHome,
    ANTHROPIC_BASE_URL: `http://${MODEL_HOST}:${MODEL_PORT}`,
    ANTHROPIC_API_KEY: "sk-ant-e2e",
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  });
  const catalog = join(codexHome, "catalog.json");
  writeFileSync(catalog, JSON.stringify(MODEL_CATALOG));
  writeFileSync(
    join(codexHome, "config.toml"),
    `model_provider="fixture"
model_catalog_json=${JSON.stringify(catalog)}
[model_providers.fixture]
name="Fixture"
base_url="http://${MODEL_HOST}:${MODEL_PORT}/v1"
wire_api="responses"
env_key="FIXTURE_KEY"
supports_websockets=true
`,
  );
  const { AgentService } = await import("../src/backend/agent-service");
  const { AgentStore } = await import("../src/backend/agent-store");
  const { CodexAppServerClient } = await import("../src/backend/app-server-client");
  const { ClaudeAgentClient } = await import("../src/backend/claude-client");
  const { runCauseEffect } = await import("../src/backend/effect-boundary");
  const { MailboxStore } = await import("../src/backend/mailbox-store");
  const { OpenBotDatabase } = await import("../src/backend/openbot-database");

  const model = provider === "claude" ? defaultProviderModel("claude") : SEARCH_MODEL;
  const userData = join(work, "data");
  const database = new OpenBotDatabase(userData);
  const store = new AgentStore(userData, home, database);
  const agents = new AgentService({
    store,
    mailbox: new MailboxStore(userData, store.sharedRoot, store.database),
    browser,
    preferredProvider: provider,
    offProviders: AGENT_PROVIDERS.filter((candidate) => candidate !== provider),
    clientFactory: (_provider, cli): AgentClient => {
      if (provider === "codex")
        return new CodexAppServerClient(
          cli.executable,
          15_000,
          { CODEX_HOME: codexHome, FIXTURE_KEY: "e2e" },
          undefined,
          [],
          undefined,
          undefined,
          cli.version,
        );
      return new ClaudeAgentClient(
        cli,
        undefined,
        undefined,
        30_000,
        undefined,
        undefined,
        undefined,
        undefined,
        join(work, "state"),
      );
    },
  });
  const report: CaseReport = { provider, change, passed: false };
  try {
    await runCauseEffect(agents.initialize());
    const agent = await runCauseEffect(
      agents.createAgent({
        name: "Maple",
        description: "Answers.",
        avatarSeed: "maple",
        avatarHue: null,
        provider,
        model,
        initialMessage: "MARK-1",
      }),
    );
    const idle = async () => (await runCauseEffect(agents.readConversation(agent.id))).activeTurnId === null;
    const answered = async (mark: number) =>
      (await runCauseEffect(agents.readConversation(agent.id))).messages.some((message) =>
        message.text.includes(`ANSWER-${mark}`),
      ) && (await idle());
    const send = (mark: number) => runCauseEffect(agents.sendMessage({ agentId: agent.id, text: `MARK-${mark}` }));
    const requestsFor = (mark: number) =>
      modelRequests(work).filter((request) => request.marks.at(-1) === `MARK-${mark}`);

    await waitFor("the first answer", () => answered(1), START_LIMIT_MS);
    if (change === "background") await waitFor("the background command", runsBackgroundCommand, START_LIMIT_MS);
    if (change === "stopped-turn") {
      await send(2);
      await waitFor("the silent request", () => requestsFor(2).length > 0, START_LIMIT_MS);
    }
    await new Promise((done) => setTimeout(done, 300));
    writeFileSync(join(work, "change"), "");
    if (change === "undocked") {
      await waitFor("the second network", () => existsSync(join(work, "docked")), START_LIMIT_MS);
      await send(2);
      await waitFor("the answer on the second network", () => answered(2), START_LIMIT_MS);
      await new Promise((done) => setTimeout(done, 300));
      writeFileSync(join(work, "undock"), "");
    }
    await waitFor("the network change", () => existsSync(join(work, "changed")), START_LIMIT_MS);
    if (change === "stopped-turn") {
      const { activeTurnId } = await runCauseEffect(agents.readConversation(agent.id));
      if (activeTurnId) await runCauseEffect(agents.interrupt(agent.id, activeTurnId));
      await waitFor("the stopped turn", idle, START_LIMIT_MS);
    }
    const sentAt = Date.now();
    await send(3);
    if (change === "background") {
      await new Promise((done) => setTimeout(done, BACKGROUND_WATCH_MS));
      report.backgroundAlive = runsBackgroundCommand();
      report.passed = report.backgroundAlive;
    } else {
      await waitFor("the answer after the network change", () => answered(3), ANSWER_LIMIT_MS);
      report.answerMs = Date.now() - sentAt;
      const [last] = requestsFor(3);
      report.newConnection = last !== undefined && last.from !== requestsFor(1).at(-1)?.from;
      report.keptHistory = last?.marks.includes("MARK-1") ?? false;
      const sameConnection = SAME_CONNECTION.includes(change);
      const sentWhole = report.keptHistory || (provider === "codex" && sameConnection);
      report.passed = report.newConnection !== sameConnection && sentWhole;
    }
  } catch (error) {
    report.error = error instanceof Error ? error.message : String(error);
  }
  writeFileSync(join(work, "report.json"), JSON.stringify(report));
  await Promise.race([
    runCauseEffect(agents.stop()).catch(() => {}),
    new Promise((done) => setTimeout(done, STOP_LIMIT_MS)),
  ]);
  process.exit(0);
}

let cases = 0;

async function runCase(provider: Provider, change: Change): Promise<CaseReport> {
  const work = await mkdtemp(join(tmpdir(), "openbot-network-change-"));
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([name]) => !/proxy|^(CLAUDE|ANTHROPIC|OPENAI|CODEX)/iu.test(name)),
  );
  const child = spawn("timeout", ["45", "unshare", "-rnm", "bash", "-c", NETWORK], {
    env: {
      ...env,
      SCRIPT,
      WORK: work,
      PROVIDER: provider,
      CHANGE: change,
      BACKGROUND_SECONDS: `40.${Date.now()}${++cases}`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let log = "";
  for (const stream of [child.stdout, child.stderr])
    stream.on("data", (chunk) => {
      log += chunk;
    });
  await new Promise((done) => child.once("exit", done));
  const path = join(work, "report.json");
  const report: CaseReport = existsSync(path)
    ? JSON.parse(readFileSync(path, "utf8"))
    : { provider, change, passed: false, error: log.slice(-1_500) };
  if (!report.passed) writeFileSync(join(OUT, `${provider}-${change}.log`), log);
  await rm(work, { recursive: true, force: true });
  process.stderr.write(`${JSON.stringify(report)}\n`);
  return report;
}

const [role, providerName, changeName] = process.argv.slice(2);
const provider = PROVIDERS.find((candidate) => candidate === providerName);
const change = CHANGES.find((candidate) => candidate === changeName);
if (role === "model") await runModel(process.env.WORK ?? "", process.env.CHANGE ?? "");
else if (role === "agent" && provider && change) await runAgent(process.env.WORK ?? "", provider, change);
else {
  if (process.platform !== "linux" || spawnSync("unshare", ["-rnm", "true"]).status !== 0)
    throw new Error("This check needs Linux with unprivileged network namespaces.");
  mkdirSync(OUT, { recursive: true });
  const only = process.argv.slice(2);
  const selected = PROVIDERS.flatMap((name) => CHANGES.map((entry) => ({ name, entry }))).filter(
    ({ name, entry }) => only.length === 0 || only.includes(`${name}:${entry}`),
  );
  const results = await Promise.all(selected.map(({ name, entry }) => runCase(name, entry)));
  const report = { passed: results.every((entry) => entry.passed), cases: results };
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.passed) process.exitCode = 1;
}
