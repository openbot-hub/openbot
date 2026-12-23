import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, DEFAULT_AGENT_DEFAULTS, defaultProviderModel } from "@openbot/contracts/ipc";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { registerSecretValue } from "@openbot/logging";
import { Effect } from "effect";
import { idleAgentBrowser as browser, installFakeAgent } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/local-script-sign-in-wait-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-local-script-sign-in-"));
const home = join(root, "home");
const automationRoot = join(root, "automation");
const fakeCodex = join(root, "codex");
const fakeOpenCode = join(root, "opencode", "bin", "opencode");
const signedInFlag = join(root, "signed-in");
const brokenFlag = join(root, "broken");
const turnLog = join(root, "turns.jsonl");
const MODEL = defaultProviderModel("codex");
const SECRET = "local-script-saved-value-7431";
const SIGN_IN_TEXT = "Connect ChatGPT to continue.";

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
process.env.OPENBOT_OPENCODE_PATH = fakeOpenCode;
mkdirSync(home, { recursive: true });

const { AgentLifecycleFailed, AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { AutomationServer } = await import("../src/main/automation-server");

const FAKE_CODEX = `#!/usr/bin/env node
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.160.1\\n");
  process.exit(0);
}
const fs = require("node:fs");
const MODEL = ${JSON.stringify(MODEL)};
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
let buffer = "";
let threads = 0;
let turns = 0;
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const runTurn = (threadId, turnId) => {
  const answer = { type: "agentMessage", id: "answer-" + turnId, text: "", phase: "final_answer" };
  write({ method: "item/started", params: { threadId, turnId, item: answer } });
  write({ method: "item/agentMessage/delta", params: { threadId, turnId, itemId: answer.id, delta: "Hello" } });
  write({ method: "item/completed", params: { threadId, turnId, item: { ...answer, text: "Hello there." } } });
  write({ method: "turn/completed", params: { threadId, turn: { id: turnId, status: "completed" } } });
};
const answer = (message) => {
  const params = message.params || {};
  switch (message.method) {
    case "initialize":
      return fs.existsSync(${JSON.stringify(brokenFlag)})
        ? write({ id: message.id, error: { code: -32000, message: "Codex refused the key " + ${JSON.stringify(SECRET)} + "." } })
        : write({ id: message.id, result: {} });
    case "account/read": return write({ id: message.id, result: { account: fs.existsSync(${JSON.stringify(signedInFlag)}) ? { type: "chatgpt", email: "codex@example.com" } : null, requiresOpenaiAuth: true } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: MODEL, displayName: "Primary" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": return write({ id: message.id, result: config });
    case "config/batchWrite": return write({ id: message.id, result: {} });
    case "thread/start": return write({ id: message.id, result: { thread: { id: "thread-" + process.pid + "-" + (++threads), turns: [] } } });
    case "thread/resume": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/turns/list":
    case "thread/items/list": return write({ id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/start": {
      fs.appendFileSync(${JSON.stringify(turnLog)}, JSON.stringify(params.input) + "\\n");
      const turnId = "turn-" + process.pid + "-" + (++turns);
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      return setTimeout(() => runTurn(params.threadId, turnId), 20);
    }
    case "turn/interrupt": {
      write({ id: message.id, result: {} });
      return write({ method: "turn/completed", params: { threadId: params.threadId, turn: { id: params.turnId, status: "interrupted" } } });
    }
    default:
      return write({ id: message.id, error: { code: -32601, message: "Method not found: " + message.method } });
  }
};
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline = buffer.indexOf("\\n");
  while (newline >= 0) {
    const line = buffer.slice(0, newline);
    buffer = buffer.slice(newline + 1);
    if (line) {
      const message = JSON.parse(line);
      if (message.method && message.id !== undefined) answer(message);
    }
    newline = buffer.indexOf("\\n");
  }
});
`;

interface Delivered {
  runs: number;
  statuses: string[];
}

interface Report {
  passed: boolean;
  scenarios: { name: string; signedOut: number[]; chat: string; delivered: Delivered[]; brokenError: string }[];
  error?: string;
}
const report: Report = { passed: false, scenarios: [] };

async function waitFor<T>(label: string, read: () => T | null | undefined | false, timeoutMs = 15_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${label}.`);
    await new Promise((done) => setTimeout(done, 25));
  }
}

const unused = () => {
  throw new Error("Not used by this check.");
};

async function startHost(userData: string, withOpenCode: boolean) {
  const database = new OpenBotDatabase(userData);
  const store = new AgentStore(userData, home, database);
  const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
  const agents = new AgentService({
    store,
    mailbox,
    browser,
    preferredProvider: "codex",
    offProviders: AGENT_PROVIDERS.filter(
      (provider) => provider !== "codex" && !(withOpenCode && provider === "opencode"),
    ),
  });
  const notices: string[] = [];
  agents.signInWaits.on("signInWait", (wait) => notices.push(wait.provider));
  await runCauseEffect(agents.initialize());
  let failure: Error | null = null;
  const automation = new AutomationServer({
    root: automationRoot,
    listAgents: () => agents.listAgents().map((agent) => ({ ...agent, allowAutomation: true })),
    agentDefaults: () => DEFAULT_AGENT_DEFAULTS,
    agentModels: unused,
    poolModel: unused,
    providerStatuses: () => agents.getStatus().providers ?? [],
    listRoutines: () => [],
    createRoutine: unused,
    updateRoutine: unused,
    deleteRoutine: unused,
    readInstructions: unused,
    saveInstructions: unused,
    createTeammate: unused,
    runRoutine: unused,
    sendMessage: (input) =>
      failure
        ? Effect.fail(new AgentLifecycleFailed({ operation: "send message", cause: failure }))
        : agents.sendQueuedMessage(input),
    getLocalAttention: unused,
    respondToLocalAttention: unused,
    delivery: () => null,
    turnAnswer: () => null,
    updateAgent: unused,
    clearAgentContext: unused,
  });
  await Effect.runPromise(automation.sync());
  const post = async (agentId: string, text: string, clientMessageId = text) => {
    const read = (name: string) => readFileSync(join(automationRoot, name), "utf8").trim();
    const response = await fetch(`${read("url")}/v1/agents/${agentId}/messages`, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${read("token")}` },
      body: JSON.stringify({ text, clientMessageId }),
    });
    const body = await response.json();
    assert.ok(isDynamicRecord(body));
    return { status: response.status, body };
  };
  return {
    agents,
    notices,
    post,
    failSends: (error: Error | null) => {
      failure = error;
    },
    stop: async () => {
      await Effect.runPromise(automation.stop());
      await runCauseEffect(agents.stop()).catch(() => {});
      database.close();
    },
  };
}

const turns = () => (existsSync(turnLog) ? readFileSync(turnLog, "utf8") : "");
const timesRun = (text: string) => turns().split(text).length - 1;

async function check(name: string, withOpenCode: boolean): Promise<void> {
  const userData = join(root, name);
  const label = (text: string) => `${name}-${text}`;
  writeFileSync(signedInFlag, "");
  rmSync(brokenFlag, { force: true });
  let host = await startHost(userData, withOpenCode);
  try {
    const { id } = await runCauseEffect(
      host.agents.createAgent({
        name: "Bridge",
        description: "Gets messages from a local script.",
        avatarSeed: "bridge",
        avatarHue: null,
        initialMessage: label("welcome"),
      }),
    );
    const stored = (text: string) =>
      host.agents.listQueue(id).deliveries.filter((delivery) => delivery.text === label(text));
    const idle = () =>
      host.agents.listQueue(id).deliveries.every((delivery) => ["completed", "failed"].includes(delivery.status));
    await waitFor("the first turn", () => timesRun(label("welcome")) === 1 && idle());

    await host.stop();
    rmSync(signedInFlag);
    host = await startHost(userData, withOpenCode);
    const first = await host.post(id, label("one"));
    const again = await host.post(id, label("one"));
    const second = await host.post(id, label("two"));
    assert.deepEqual([first.status, again.status, second.status], [202, 202, 202], JSON.stringify(first.body));
    assert.equal(again.body.messageId, first.body.messageId, "A repeated send gets the first receipt.");
    assert.deepEqual(host.agents.listQueue(id).hold, { reason: "sign-in", provider: "codex" });
    const chat = await runCauseEffect(host.agents.sendMessage({ agentId: id, text: label("chat") })).then(
      () => "accepted",
      (error: unknown) => (error instanceof Error ? error.message : String(error)),
    );
    assert.equal(chat, SIGN_IN_TEXT, "A chat send still gets the reason at once.");
    assert.deepEqual(host.notices, ["codex"], "Two waiting messages give one notice.");

    await host.stop();
    host = await startHost(userData, withOpenCode);
    assert.equal((await host.post(id, label("three"))).status, 202);
    assert.equal((await host.post(id, label("one"))).body.messageId, first.body.messageId);
    assert.deepEqual(
      ["one", "two", "three", "chat"].map((text) => stored(text).map((delivery) => delivery.status)),
      [["queued"], ["queued"], ["queued"], []],
    );
    assert.equal(timesRun(label("one")), 0);

    writeFileSync(signedInFlag, "");
    await runCauseEffect(host.agents.refreshProvider("codex"));
    await waitFor("the waiting messages", () => timesRun(label("three")) > 0 && idle());
    const delivered = ["one", "two", "three"].map((text) => ({
      runs: timesRun(label(text)),
      statuses: stored(text).map((delivery) => delivery.status),
    }));
    for (const entry of delivered) assert.deepEqual(entry, { runs: 1, statuses: ["completed"] });

    await host.stop();
    writeFileSync(brokenFlag, "");
    host = await startHost(userData, withOpenCode);
    const broken = await host.post(id, label("four"));
    assert.equal(broken.status, 500);
    assert.notEqual(broken.body.error, "internal error");
    assert.match(String(broken.body.error), /Codex|ChatGPT/u);
    assert.ok(!JSON.stringify(broken.body).includes(SECRET), "The reason has no saved secret.");
    assert.equal(stored("four").length, 0, "A message that OpenBot refuses is not stored.");

    host.failSends(new Error("An unexpected detail."));
    const unknown = await host.post(id, label("five"));
    assert.deepEqual(unknown, { status: 500, body: { error: "internal error" } });
    report.scenarios.push({
      name,
      signedOut: [first.status, second.status],
      chat,
      delivered,
      brokenError: String(broken.body.error),
    });
  } finally {
    await host.stop();
  }
}

registerSecretValue(SECRET);
await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
await installFakeAgent(fakeOpenCode, "opencode-idle-wake", {
  FAKE_LOG: join(root, "opencode.jsonl"),
  FAKE_CONTROL: root,
});
try {
  await check("only-provider", false);
  await check("second-provider-ready", true);
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.exitCode = 1;
} finally {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"} ${join(OUT, "report.json")}\n`);
  if (report.error) process.stdout.write(`${report.error}\n`);
}
