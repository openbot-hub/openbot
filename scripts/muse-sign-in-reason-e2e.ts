import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { type AgentProviderStatus, DEFAULT_PROVIDER_ACCOUNT_ID } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { ConversationRuntime } from "../src/backend/agent/conversation-runtime";
import { ProviderRuntime } from "../src/backend/agent/provider-runtime";
import { AgentStore } from "../src/backend/agent-store";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MuseAgentClient } from "../src/backend/muse-client";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { BUILT_IN_PROVIDER_DRIVERS, NO_PROVIDER_CREDENTIALS } from "../src/backend/provider-drivers";
import { idleProviderHooks } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/muse-sign-in-reason-e2e");
const WAIT_MS = 20_000;
const PAYMENT = "Muse Code requires a payment method — finish onboarding at https://dev.meta.ai, then log in again.";
const SECRET = "abcdef1234567890";

const FAKE_MUSE = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
const readline = require("node:readline");
if (process.argv.includes("--version")) {
  process.stdout.write("muse 1.4.14-R7309.1\\n");
  process.exit(0);
}
if (process.argv[2] !== "serve") process.exit(0);
const dir = process.env.FAKE_MUSE_DIR;
const answer = JSON.parse(fs.readFileSync(path.join(dir, "case.json"), "utf8"));
const signedIn = path.join(dir, "signed-in");
const send = (frame) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...frame }) + "\\n");
const lines = readline.createInterface({ input: process.stdin });
lines.on("close", () => process.exit(0));
lines.on("line", (line) => {
  const message = JSON.parse(line);
  if (message.id === undefined) return;
  const reply = (result) => send({ id: message.id, result });
  switch (message.method) {
    case "initialize":
      return reply({ schema: { version: 1, fingerprint: "fake" }, sessionDurability: "durable", serverInfo: { name: "muse", version: "1.4.14" } });
    case "account/loginStart":
      reply({ verificationUrl: "https://example.invalid/device", userCode: "ABCD-EFGH" });
      if (answer.outcome === "granted") fs.writeFileSync(signedIn, "");
      if (answer.outcome === "open") return;
      return send({ method: "account/loginCompleted", params: answer });
    case "account/read":
      fs.appendFileSync(path.join(dir, "account-reads"), "x");
      if (fs.existsSync(path.join(dir, "no-account-answer"))) return;
      return reply(fs.existsSync(signedIn)
        ? { state: "accountLogin", credentialRequired: true, label: "user@example.com" }
        : { state: "loggedOut", credentialRequired: true });
    case "model/list":
      return reply({ providerId: "meta", models: [{ modelId: "muse-1", displayLabel: "Muse 1", providerId: "meta" }] });
    default:
      return reply({});
  }
});
`;

interface Case {
  name: string;
  answer: { outcome: string; message?: string };
  check: (row: AgentProviderStatus) => void;
}

interface MuseReadiness {
  state: string | undefined;
  message: string | null;
  accountReady: boolean;
}

interface LateCheckCase {
  name: string;
  withholdsGitHub: boolean;
  accountReads: number;
  meetSignOut: (runtime: ProviderRuntime) => Promise<void>;
}

const LATE_CHECK_CASES: LateCheckCase[] = [
  {
    name: "two-failed-turns-at-once",
    withholdsGitHub: false,
    accountReads: 1,
    meetSignOut: async (runtime) => {
      failTurns(runtime, ["first", "second"]);
    },
  },
  {
    name: "own-process-of-an-agent-finds-no-account",
    withholdsGitHub: true,
    accountReads: 2,
    meetSignOut: async (runtime) => {
      const agent = await runCauseEffect(
        store.createAgent({ name: "Writer", description: "", avatarSeed: "writer", avatarHue: null }),
      );
      await assert.rejects(runCauseEffect(runtime.ensureAgentClient({ ...agent, provider: "muse" })));
    },
  },
];

const CASES: Case[] = [
  {
    name: "payment-method",
    answer: { outcome: "failed", message: PAYMENT },
    check: (row) => assert.equal(row.message, `The sign-in did not complete: ${PAYMENT}`),
  },
  {
    name: "secret-in-reason",
    answer: { outcome: "failed", message: `exchange failed with Bearer ${SECRET}` },
    check: (row) => {
      assert.ok(row.message?.startsWith("The sign-in did not complete: "), row.message ?? "no message");
      assert.ok(!row.message?.includes(SECRET), "The row does not show the secret.");
    },
  },
  {
    name: "no-reason",
    answer: { outcome: "denied" },
    check: (row) => assert.equal(row.message, "The sign-in did not complete."),
  },
  {
    name: "granted",
    answer: { outcome: "granted" },
    check: (row) => assert.equal(row.state, "available"),
  },
];

const root = await mkdtemp(join(tmpdir(), "openbot-muse-sign-in-reason-e2e-"));
const executable = join(root, "bin", "muse");
const saved = { OPENBOT_MUSE_PATH: process.env.OPENBOT_MUSE_PATH, FAKE_MUSE_DIR: process.env.FAKE_MUSE_DIR };
process.env.OPENBOT_MUSE_PATH = executable;
const database = new OpenBotDatabase(join(root, "profile"));
const store = new AgentStore(join(root, "profile"), join(root, "home"), database);
const report: {
  passed: boolean;
  cases: { name: string; state?: string; message?: string | null; opened: string[]; error?: string }[];
  failedTurnDuringSignIn: { accountReads?: number; error?: string };
  lateAccountChecks: {
    name: string;
    afterStart?: MuseReadiness;
    afterSignOut?: MuseReadiness;
    accountReads?: number;
    error?: string;
  }[];
} = { passed: false, cases: [], failedTurnDuringSignIn: {}, lateAccountChecks: [] };

function createRuntime(onMuse: (row: AgentProviderStatus) => void, withholdsGitHub = false): ProviderRuntime {
  return new ProviderRuntime({
    offProviders: BUILT_IN_PROVIDER_DRIVERS.map((driver) => driver.id).filter((id) => id !== "muse"),
    conversation: new ConversationRuntime(
      store,
      () => undefined,
      () => store.list(),
    ),
    hooks: { ...idleProviderHooks(root), withholdsGitHub: () => withholdsGitHub },
    emit: (event) => {
      if (event.type !== "status") return;
      const row = event.status.providers?.find((candidate) => candidate.id === "muse");
      if (row) onMuse(row);
    },
    emitError: () => undefined,
    requestTimeoutMs: 5_000,
    preferredProvider: "muse",
    clientFactory: null,
    bundledExecutables: {},
    credentials: NO_PROVIDER_CREDENTIALS,
    redactMcp: (text) => text,
  });
}

async function disposeRuntime(runtime: ProviderRuntime): Promise<void> {
  for (const client of await runCauseEffect(runtime.dispose())) await runCauseEffect(client.stop());
}

function museReadiness(runtime: ProviderRuntime): MuseReadiness {
  const row = runtime.status().providers?.find((candidate) => candidate.id === "muse");
  return {
    state: row?.state,
    message: row?.message ?? null,
    accountReady: runtime.accountReady("muse", DEFAULT_PROVIDER_ACCOUNT_ID),
  };
}

async function connect(item: Case): Promise<void> {
  const dir = join(root, item.name);
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "case.json"), JSON.stringify(item.answer));
  process.env.FAKE_MUSE_DIR = dir;
  const result: (typeof report.cases)[number] = { name: item.name, opened: [] };
  report.cases.push(result);
  let connecting = false;
  let settle: (row: AgentProviderStatus) => void = () => {};
  const ended = new Promise<AgentProviderStatus>((done) => {
    settle = done;
  });
  const runtime = createRuntime((row) => {
    if (row.connectionState === "connecting") connecting = true;
    else if (connecting) settle(row);
  });
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Effect.runPromiseExit(runtime.ensureProvider("muse"));
    await Effect.runPromise(
      runtime.connectProvider("muse", async (url) => {
        result.opened.push(url);
      }),
    );
    const row = await Promise.race([
      ended,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("The Muse sign-in did not end.")), WAIT_MS);
      }),
    ]);
    result.state = row.state;
    result.message = row.message ?? null;
    item.check(row);
  } catch (error) {
    result.error = error instanceof Error ? error.message || String(error) : String(error);
  } finally {
    clearTimeout(timer);
    await disposeRuntime(runtime);
  }
}

function failTurns(runtime: ProviderRuntime, turnIds: string[]): void {
  const client = runtime.currentClient("muse");
  assert.ok(client instanceof MuseAgentClient, "The Muse client runs.");
  for (const turnId of turnIds)
    client.emit("notification", {
      method: "error",
      params: { threadId: "thread", turnId, error: { message: "401 Unauthorized" }, willRetry: false },
    });
}

async function checkFailedTurnDuringSignIn(): Promise<void> {
  const dir = join(root, "failed-turn-during-sign-in");
  const reads = async () => (await readFile(join(dir, "account-reads"), "utf8")).length;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "case.json"), JSON.stringify({ outcome: "open" }));
  await writeFile(join(dir, "no-account-answer"), "");
  process.env.FAKE_MUSE_DIR = dir;
  const result = report.failedTurnDuringSignIn;
  const runtime = createRuntime(() => {});
  const connect = () => Effect.runPromise(runtime.connectProvider("muse", async () => {}));
  try {
    await Effect.runPromise(runtime.ensureProvider("muse"));
    await connect();
    const readsBefore = await reads();
    failTurns(runtime, ["first"]);
    await new Promise((queued) => setImmediate(queued));
    await connect();
    result.accountReads = (await reads()) - readsBefore;
    assert.equal(result.accountReads, 0, "A failed turn does not check the account during a sign-in.");
  } catch (error) {
    result.error = error instanceof Error ? error.message || String(error) : String(error);
  } finally {
    await disposeRuntime(runtime);
  }
}

async function checkLateAccount(item: LateCheckCase): Promise<void> {
  const dir = join(root, item.name);
  const reads = async () => (await readFile(join(dir, "account-reads"), "utf8")).length;
  await mkdir(dir, { recursive: true });
  await writeFile(join(dir, "case.json"), "{}");
  await writeFile(join(dir, "no-account-answer"), "");
  process.env.FAKE_MUSE_DIR = dir;
  const result: (typeof report.lateAccountChecks)[number] = { name: item.name };
  report.lateAccountChecks.push(result);
  let signedOut: () => void = () => {};
  const asksForSignIn = new Promise<void>((done) => {
    signedOut = done;
  });
  const runtime = createRuntime((row) => {
    if (result.afterStart && row.state === "sign-in-required") signedOut();
  }, item.withholdsGitHub);
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Effect.runPromise(runtime.ensureProvider("muse"));
    result.afterStart = museReadiness(runtime);
    assert.equal(result.afterStart.state, "available", "A late account check keeps Muse available.");
    assert.equal(result.afterStart.accountReady, true, "A late account check keeps the Muse account ready.");

    await rm(join(dir, "no-account-answer"));
    const readsBefore = await reads();
    await item.meetSignOut(runtime);
    await Promise.race([
      asksForSignIn,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("A signed-out Muse did not ask for sign-in.")), WAIT_MS);
      }),
    ]);
    result.afterSignOut = museReadiness(runtime);
    result.accountReads = (await reads()) - readsBefore;
    assert.equal(result.afterSignOut.accountReady, false, "A signed-out Muse is not ready.");
    assert.equal(result.accountReads, item.accountReads, "One recheck reads the shared account.");
  } catch (error) {
    result.error = error instanceof Error ? error.message || String(error) : String(error);
  } finally {
    clearTimeout(timer);
    await disposeRuntime(runtime);
  }
}

try {
  await mkdir(join(root, "bin"), { recursive: true });
  await writeFile(executable, FAKE_MUSE);
  await chmod(executable, 0o755);
  for (const item of CASES) await connect(item);
  await runCauseEffect(store.initialize());
  await checkFailedTurnDuringSignIn();
  for (const item of LATE_CHECK_CASES) await checkLateAccount(item);
  report.passed =
    report.cases.length === CASES.length &&
    report.cases.every((item) => item.error === undefined) &&
    report.failedTurnDuringSignIn.error === undefined &&
    report.lateAccountChecks.length === LATE_CHECK_CASES.length &&
    report.lateAccountChecks.every((item) => item.error === undefined);
} finally {
  database.close();
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  await rm(root, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  process.exitCode = report.passed ? 0 : 1;
}
