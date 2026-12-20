import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { getString, isRecord } from "../src/backend/protocol";

const OUT = resolve(import.meta.dirname, "../.openbot-build/ended-turn-running-delivery-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-ended-turn-delivery-"));
const userData = join(root, "user-data");
const home = join(root, "home");
const fakeCodex = join(root, "codex");
const SETTLE_MS = 5_000;

process.env.HOME = home;
process.env.CODEX_HOME = join(home, ".codex");
process.env.OPENBOT_CODEX_PATH = fakeCodex;
mkdirSync(home, { recursive: true });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const FAKE_CODEX = `#!/usr/bin/env node
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 0.178.0\\n");
  process.exit(0);
}
const config = { config: { mcp_servers: {} }, layers: [{ name: { type: "user", file: "/fake/.codex/config.toml", profile: null }, version: "1", config: { mcp_servers: {} } }] };
const prefix = "p" + process.pid + "-";
const running = new Map();
let buffer = "";
let threads = 0;
let turns = 0;
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const answer = (message) => {
  const params = message.params || {};
  switch (message.method) {
    case "initialize": return write({ id: message.id, result: {} });
    case "account/read": return write({ id: message.id, result: { account: { type: "chatgpt", email: "codex@example.com" } } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: "gpt-5.5", displayName: "GPT-5.5" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": return write({ id: message.id, result: config });
    case "config/batchWrite": return write({ id: message.id, result: {} });
    case "thread/start": return write({ id: message.id, result: { thread: { id: prefix + "thread-" + (++threads), turns: [] } } });
    case "thread/resume": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "thread/unsubscribe": return write({ id: message.id, result: { status: "Unsubscribed" } });
    case "thread/backgroundTerminals/list": return write({ id: message.id, result: { data: [] } });
    case "thread/turns/list":
    case "thread/items/list": return write({ id: message.id, result: { data: [], nextCursor: null } });
    case "thread/read": return write({ id: message.id, result: { thread: { id: params.threadId, turns: [] } } });
    case "turn/start": {
      const turnId = prefix + "turn-" + (++turns);
      write({ id: message.id, result: { turn: { id: turnId, status: "inProgress", items: [] } } });
      write({ method: "turn/started", params: { threadId: params.threadId, turn: { id: turnId } } });
      running.set(turnId, params.threadId);
      return;
    }
    case "turn/interrupt": {
      const threadId = running.get(params.turnId);
      if (!threadId) return write({ id: message.id, error: { code: -32600, message: "no active turn to interrupt" } });
      running.delete(params.turnId);
      write({ id: message.id, result: {} });
      return write({ method: "turn/completed", params: { threadId, turn: { id: params.turnId, status: "interrupted" } } });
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

type Details = Record<string, string | number | boolean | null>;
interface CaseReport {
  name: string;
  passed: boolean;
  failure: string | null;
  details: Details;
}
const report: { cases: CaseReport[]; passed: boolean; error?: string } = { cases: [], passed: false };

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unused,
  endTakeover: () => {},
  userControlTabFor: () => null,
  awaitUserControlRelease: unused,
  resolveUploadTarget: unused,
  handleDynamicTool: unused,
  onChanged: () => () => {},
  onControlChanged: () => () => {},
  onDocumentChanged: () => () => {},
  clearControls: () => {},
  endControl: () => {},
  close: () => Effect.void,
  clearAgentSession: () => Effect.void,
  shareTab: () => undefined,
  unshareThread: () => undefined,
  agentTab: () => null,
};

async function waitFor<T>(read: () => T | null | undefined | false, timeoutMs = SETTLE_MS): Promise<T | null> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) return null;
    await new Promise((done) => setTimeout(done, 25));
  }
}

async function need<T>(label: string, read: () => T | null | undefined | false): Promise<T> {
  const value = await waitFor(read, 20_000);
  if (!value) throw new Error(`Timed out waiting for ${label}.`);
  return value;
}

await writeFile(fakeCodex, FAKE_CODEX, { mode: 0o755 });
const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, store.database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "codex",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "codex"),
  busyMessageMode: () => "queue",
});
const status = (deliveryId: string) => mailbox.getDelivery(deliveryId)?.delivery.status ?? "missing";
const turnEnded = (turnId: string) => {
  const row = database.connection
    .prepare("SELECT status, completed_at FROM projection_turns WHERE turn_id = ?")
    .get(turnId);
  return isRecord(row) && getString(row, "completed_at") ? (getString(row, "status") ?? "unknown") : null;
};
const working = (agentId: string) => agents.workingAgents().some((agent) => agent.id === agentId);

const markTerminal = mailbox.markTerminal;
const dropped = new Map<string, number>();
const dropLimits = new Map<string, number>();
mailbox.markTerminal = (deliveryId, terminal, error = null) => {
  const count = dropped.get(deliveryId) ?? 0;
  if (count < (dropLimits.get(deliveryId) ?? 0)) {
    dropped.set(deliveryId, count + 1);
    return Effect.void;
  }
  return markTerminal(deliveryId, terminal, error);
};

async function stuckDelivery(name: string, drops: number) {
  const agent = await runCauseEffect(
    agents.createAgent({
      name,
      description: "Checks a message that stays running after its turn ended.",
      avatarSeed: name.toLowerCase().replaceAll(" ", "-"),
      avatarHue: null,
      initialMessage: "First message.",
    }),
  );
  const deliveryId = await need(`the delivery of ${name}`, () => agents.listQueue(agent.id).deliveries[0]?.id);
  const turnId = await need(`the turn of ${name}`, () => {
    const delivery = mailbox.getDelivery(deliveryId)?.delivery;
    return delivery?.status === "running" && delivery.turnId;
  });
  dropLimits.set(deliveryId, drops);
  await runCauseEffect(agents.interrupt(agent.id, turnId));
  const ended = await need(`the end of the turn of ${name}`, () => turnEnded(turnId));
  return { agentId: agent.id, deliveryId, turnId, ended };
}

async function runCase(name: string, body: (details: Details) => Promise<string | null>) {
  const details: Details = {};
  let failure: string | null;
  try {
    failure = await body(details);
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  }
  report.cases.push({ name, passed: failure === null, failure, details });
}

try {
  await runCauseEffect(agents.initialize());

  await runCase(
    "a thread message that stays running after Stop ends with its turn, with no user action",
    async (details) => {
      const agent = await runCauseEffect(
        agents.createAgent({
          name: "Thread self heal",
          description: "Checks a thread message that stays running after its turn ended.",
          avatarSeed: "thread-self-heal",
          avatarHue: null,
          initialMessage: "First message.",
        }),
      );
      const mainTurn = await need("the main chat turn", () => {
        const delivery = mailbox.getDelivery(agents.listQueue(agent.id).deliveries[0]?.id ?? "")?.delivery;
        return delivery?.status === "running" && delivery.turnId;
      });
      await runCauseEffect(agents.interrupt(agent.id, mainTurn));
      await need("the end of the main chat turn", () => turnEnded(mainTurn));
      const task = await runCauseEffect(agents.startTask({ agentId: agent.id, text: "Thread message." }));
      const running = await need("the running thread message", () =>
        mailbox
          .unresolvedDeliveries()
          .find(
            ({ delivery }) =>
              delivery.recipientAgentId === agent.id && delivery.status === "running" && delivery.turnId !== null,
          ),
      );
      const deliveryId = running.delivery.id;
      const turnId = running.delivery.turnId ?? "";
      dropLimits.set(deliveryId, 1);
      await runCauseEffect(agents.stopTask({ agentId: agent.id, taskId: task.id }));
      details.turnStatus = await need("the end of the thread turn", () => turnEnded(turnId));
      const settled = await waitFor(() => status(deliveryId) !== "running" && status(deliveryId));
      details.droppedWrites = dropped.get(deliveryId) ?? 0;
      details.delivery = status(deliveryId);
      details.working = working(agent.id);
      if (details.droppedWrites !== 1) return "The turn end did not try to close the message.";
      if (!settled) return "The thread message stayed running after its turn ended.";
      if (details.working) return "The agent still shows as working.";
      return null;
    },
  );

  await runCase("delete closes a message that stayed running after its turn ended", async (details) => {
    const stuck = await stuckDelivery("Delete check", Number.MAX_SAFE_INTEGER);
    details.turnStatus = stuck.ended;
    await waitFor(() => (dropped.get(stuck.deliveryId) ?? 0) >= 2, 2_000);
    details.droppedWrites = dropped.get(stuck.deliveryId) ?? 0;
    details.deliveryBefore = status(stuck.deliveryId);
    details.workingBefore = working(stuck.agentId);
    dropLimits.set(stuck.deliveryId, 0);
    await runCauseEffect(agents.ensureAgentDeletable(stuck.agentId));
    details.deliveryAfterCheck = status(stuck.deliveryId);
    await runCauseEffect(agents.deleteAgent(stuck.agentId));
    details.deleted = !agents.listAgents().some((agent) => agent.id === stuck.agentId);
    if (details.deliveryBefore !== "running") return "The check did not reach the stuck state.";
    if (!details.workingBefore) return "The stuck agent did not show as working.";
    if (details.deliveryAfterCheck === "running") return "The delete check left the message running.";
    if (!details.deleted) return "The agent was not deleted.";
    return null;
  });

  report.passed = report.cases.every((entry) => entry.passed);
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
} finally {
  mailbox.markTerminal = markTerminal;
  await runCauseEffect(agents.stop()).catch(() => {});
  database.close();
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
}

process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
process.exit(report.passed ? 0 : 1);
