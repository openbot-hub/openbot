import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { agentProviderDescriptor } from "@openbot/contracts/agent-providers";
import type { AgentProviderState } from "@openbot/contracts/ipc";
import { Effect, Result } from "effect";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/codex-sign-in-watch-e2e");
const WAIT_MS = 15_000;
const root = await mkdtemp(join(tmpdir(), "openbot-codex-sign-in-watch-"));
const home = join(root, "home");
const codexHome = join(home, ".codex");
const authPath = join(codexHome, "auth.json");
const logPath = join(root, "protocol.jsonl");
const holdPath = join(root, "hold-checks");
const rewritePath = join(root, "rewrite-sign-in-file");
const REWRITING_CHECK_MS = 800;

process.env.HOME = home;
process.env.CODEX_HOME = codexHome;
process.env.OPENBOT_FAKE_CODEX_LOG = logPath;
process.env.OPENBOT_FAKE_CODEX_HOLD = holdPath;
process.env.OPENBOT_FAKE_CODEX_REWRITE = rewritePath;
delete process.env.OPENBOT_CODEX_PATH;
mkdirSync(codexHome, { recursive: true });

const { ConversationRuntime } = await import("../src/backend/agent/conversation-runtime");
const { ProviderRuntime } = await import("../src/backend/agent/provider-runtime");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { BUILT_IN_PROVIDER_DRIVERS, NO_PROVIDER_CREDENTIALS } = await import("../src/backend/provider-drivers");

const FAKE_CODEX = `#!/usr/bin/env node
const fs = require("node:fs");
const path = require("node:path");
if (process.argv.includes("--version")) {
  process.stdout.write("codex-cli 99.0.0\\n");
  process.exit(0);
}
fs.appendFileSync(process.env.OPENBOT_FAKE_CODEX_LOG, JSON.stringify({ pid: process.pid, executable: __filename, at: Date.now() }) + "\\n");
process.stdout.on("error", (error) => {
  if (error.code === "EPIPE") process.exit(0);
  throw error;
});
const write = (message) => process.stdout.write(JSON.stringify(message) + "\\n");
const authFile = path.join(process.env.CODEX_HOME, "auth.json");
const held = fs.existsSync(process.env.OPENBOT_FAKE_CODEX_HOLD);
const rewrites = fs.existsSync(process.env.OPENBOT_FAKE_CODEX_REWRITE);
const signedIn = () => fs.existsSync(authFile) && fs.readFileSync(authFile, "utf8").includes("refresh_token");
const answer = (message) => {
  switch (message.method) {
    case "initialize":
      if (held) return;
      if (!rewrites) return write({ id: message.id, result: {} });
      fs.writeFileSync(authFile, JSON.stringify({ checked: process.pid + ":" + Date.now() }));
      return setTimeout(() => write({ id: message.id, result: {} }), ${REWRITING_CHECK_MS});
    case "account/read":
      return write({ id: message.id, result: { account: signedIn() ? { type: "chatgpt", email: "codex@example.com" } : null, requiresOpenaiAuth: true } });
    case "account/rateLimits/read": return write({ id: message.id, result: { rateLimits: { limitId: "codex", primary: null, secondary: null }, rateLimitsByLimitId: null } });
    case "model/list": return write({ id: message.id, result: { data: [{ model: "gpt-5.5", displayName: "GPT-5.5" }] } });
    case "plugin/list": return write({ id: message.id, result: { marketplaces: [] } });
    case "config/read": return write({ id: message.id, result: { config: { mcp_servers: {} }, layers: [] } });
    case "config/batchWrite": return write({ id: message.id, result: {} });
    default: return write({ id: message.id, error: { code: -32601, message: "Method not found: " + message.method } });
  }
};
let buffer = "";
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
setInterval(() => {}, 1000);
`;

interface Report {
  passed: boolean;
  connected?: { state: AgentProviderState | null; email: string | null };
  update?: { succeeded: boolean; error: string | null; state: AgentProviderState | null; message: string | null };
  signInFileBack?: { states: (AgentProviderState | undefined)[]; email: string | null; onNewCopy: boolean };
  repeatedChecks?: { gapsMs: number[]; signedInAfter: string | null };
  offDuringCheck?: {
    refused: string | null;
    tookMs: number;
    off: boolean;
    saved: string[];
    phase: string;
    processEnded: boolean;
    statesAfter: (AgentProviderState | undefined)[];
    onAgain: AgentProviderState | null;
  };
  error?: string;
}

const report: Report = { passed: false };

interface Start {
  pid: number;
  executable: string;
  at: number;
}

function starts(): Start[] {
  try {
    return completeLines(readFileSync(logPath, "utf8"))
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}

function isRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

async function waitForStarts(count: number): Promise<Start[]> {
  const deadline = Date.now() + WAIT_MS;
  while (starts().length < count) {
    if (Date.now() > deadline) throw new Error(`Timed out waiting for ${count} Codex starts.`);
    await new Promise((resolveWait) => setTimeout(resolveWait, 50));
  }
  return starts();
}

async function installFakeCodex(directory: string): Promise<string> {
  const path = join(directory, "bin", "codex");
  await mkdir(join(directory, "bin"), { recursive: true });
  await writeFile(path, FAKE_CODEX);
  await chmod(path, 0o755);
  return path;
}

const executable = await installFakeCodex(join(root, "codex", "1"));
const updatedExecutable = await installFakeCodex(join(root, "codex", "2"));
const store = new AgentStore(join(root, "profile"), home, new OpenBotDatabase(join(root, "profile")));
const codexStates: (AgentProviderState | undefined)[] = [];
let onStatus = () => {};
const saved: string[] = [];
const providers = new ProviderRuntime({
  offProviders: BUILT_IN_PROVIDER_DRIVERS.map((driver) => driver.id).filter((id) => id !== "codex"),
  saveProviderUse: (provider, on) => Effect.sync(() => void saved.push(`${provider}:${on}`)),
  conversation: new ConversationRuntime(
    store,
    () => undefined,
    () => store.list(),
  ),
  hooks: {
    bindClient: () => undefined,
    onProvidersReady: () => Effect.void,
    onProviderLost: () => undefined,
    onClientStopped: () => Effect.void,
    isStopping: () => false,
    isProviderBusy: () => false,
    isAgentBusy: () => false,
    isProviderAssigned: () => false,
    onAgentClientLost: () => Effect.void,
    sharedRoot: () => join(root, "shared"),
    onProviderResumed: () => undefined,
    onProviderActivated: () => Effect.void,
    captureConfigRevision: () => 0,
  },
  emit: (event) => {
    if (event.type !== "status") return;
    const state = event.status.providers?.find((row) => row.id === "codex")?.state;
    if (codexStates.at(-1) !== state) codexStates.push(state);
    onStatus();
  },
  emitError: () => undefined,
  requestTimeoutMs: 5_000,
  preferredProvider: "codex",
  clientFactory: null,
  bundledExecutables: { codex: executable },
  credentials: NO_PROVIDER_CREDENTIALS,
  redactMcp: (text) => text,
});

const codexRow = () => providers.status().providers?.find((row) => row.id === "codex");

function waitForCodexStates(from: number, states: readonly AgentProviderState[]): Promise<void> {
  const reached = () => {
    let next = 0;
    for (const state of codexStates.slice(from)) if (state === states[next]) next += 1;
    return next >= states.length;
  };
  return new Promise((resolveWait, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timed out waiting for Codex to go through ${states.join(", ")}.`)),
      WAIT_MS,
    );
    onStatus = () => {
      if (!reached()) return;
      clearTimeout(timer);
      resolveWait();
    };
    onStatus();
  });
}

try {
  writeFileSync(authPath, JSON.stringify({ tokens: { refresh_token: "rt-1" } }));
  await runCauseEffect(providers.start());
  report.connected = { state: codexRow()?.state ?? null, email: codexRow()?.email ?? null };

  await rm(authPath);
  const update = await Effect.runPromise(
    Effect.result(
      providers.updateProviderCli(
        "codex",
        () => Effect.succeed(updatedExecutable),
        new AbortController().signal,
        () => undefined,
      ),
    ),
  );
  report.update = {
    succeeded: Result.isSuccess(update),
    error: Result.isFailure(update)
      ? update.failure.cause instanceof Error
        ? update.failure.cause.message
        : String(update.failure.cause)
      : null,
    state: codexRow()?.state ?? null,
    message: codexRow()?.message ?? null,
  };

  const from = codexStates.length;
  writeFileSync(authPath, JSON.stringify({ tokens: { refresh_token: "rt-2" } }));
  await waitForCodexStates(from, ["available"]);
  report.signInFileBack = {
    states: codexStates.slice(from),
    email: codexRow()?.email ?? null,
    onNewCopy: starts().at(-1)?.executable === updatedExecutable,
  };

  await runCauseEffect(providers.waitForProviderStart("codex"));
  writeFileSync(rewritePath, "");
  await rm(authPath);
  const firstRepeat = starts().length;
  await runCauseEffect(providers.refreshProviders({ automatic: false }));
  const repeated = (await waitForStarts(firstRepeat + 4)).slice(firstRepeat);
  await rm(rewritePath);
  await waitForCodexStates(codexStates.length - 1, ["checking", "sign-in-required"]);
  const signInFrom = codexStates.length;
  writeFileSync(authPath, JSON.stringify({ tokens: { refresh_token: "rt-3" } }));
  await waitForCodexStates(signInFrom, ["available"]);
  report.repeatedChecks = {
    gapsMs: repeated.slice(1).map((start, index) => start.at - (repeated[index]?.at ?? 0)),
    signedInAfter: codexRow()?.email ?? null,
  };

  await rm(authPath);
  await runCauseEffect(providers.refreshProviders({ automatic: false }));
  writeFileSync(holdPath, "");
  const beforeHeld = starts().length;
  const heldCheck = runCauseEffect(providers.refreshProvider("codex"));
  const heldPid = (await waitForStarts(beforeHeld + 1)).at(-1)?.pid ?? 0;
  const switchedAt = performance.now();
  const off = await Effect.runPromise(Effect.result(providers.setProviderOn("codex", false)));
  const tookMs = Math.round(performance.now() - switchedAt);
  if (Result.isFailure(off)) process.kill(heldPid);
  const statesFrom = codexStates.length;
  await heldCheck;
  const offRow = codexRow();
  const phase = providers.status().phase;
  const processEnded = !isRunning(heldPid);
  const statesAfter = codexStates.slice(statesFrom);
  await rm(holdPath);
  writeFileSync(authPath, JSON.stringify({ tokens: { refresh_token: "rt-4" } }));
  await runCauseEffect(providers.setProviderOn("codex", true));
  report.offDuringCheck = {
    refused: Result.isFailure(off) ? String(off.failure.cause) : null,
    tookMs,
    off: offRow?.off === true,
    saved: [...saved],
    phase,
    processEnded,
    statesAfter,
    onAgain: codexRow()?.state ?? null,
  };

  const [, followUpGap = 0, waitedGap = 0] = report.repeatedChecks.gapsMs;
  report.passed =
    report.connected.state === "available" &&
    report.connected.email === "codex@example.com" &&
    report.update.succeeded &&
    report.update.state === "sign-in-required" &&
    report.update.message === agentProviderDescriptor("codex").signInMessage &&
    report.signInFileBack.email === "codex@example.com" &&
    report.signInFileBack.onNewCopy &&
    waitedGap > followUpGap + REWRITING_CHECK_MS &&
    report.repeatedChecks.signedInAfter === "codex@example.com" &&
    report.offDuringCheck.refused === null &&
    report.offDuringCheck.off &&
    report.offDuringCheck.saved.join() === "codex:false,codex:true" &&
    report.offDuringCheck.phase === "blocked" &&
    report.offDuringCheck.processEnded &&
    report.offDuringCheck.statesAfter.length === 0 &&
    report.offDuringCheck.onAgain === "available";
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  for (const client of await runCauseEffect(providers.dispose())) await runCauseEffect(client.stop());
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  if (!report.passed) process.exitCode = 1;
}
