import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect, Schema } from "effect";
import { ConversationRuntime } from "../src/backend/agent/conversation-runtime";
import { ProviderAccountStore } from "../src/backend/agent/provider-account-store";
import { ProviderRuntime } from "../src/backend/agent/provider-runtime";
import { AgentStore } from "../src/backend/agent-store";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { BUILT_IN_PROVIDER_DRIVERS, NO_PROVIDER_CREDENTIALS } from "../src/backend/provider-drivers";
import { completeLines } from "./complete-lines";

const OUT = resolve(import.meta.dirname, "../.openbot-build/antigravity-variable-key-e2e");
const FAKE_VERSION = "1.5.30";
const SAVED_KEY = "saved-key-31617";
const VARIABLE_KEY = "variable-key-31617";
const SHELL_KEY = "shell-key-31617";
const decodeRateLimits = Schema.decodeUnknownSync(Schema.Struct({ rateLimits: Schema.Unknown }));
const decodeAccount = Schema.decodeUnknownSync(
  Schema.Struct({ account: Schema.NullOr(Schema.Struct({ email: Schema.NullOr(Schema.String) })) }),
);

const FAKE_AGY = `#!/usr/bin/env node
const fs = require("node:fs");
const NL = String.fromCharCode(10);
const log = (entry) => fs.appendFileSync(process.env.FAKE_AGY_LOG, JSON.stringify({ pid: process.pid, ...entry }) + NL);
if (process.argv[2] === "--version") {
  process.stdout.write("${FAKE_VERSION}" + NL);
  process.exit(0);
}
if (process.argv[2] !== "acp") {
  log({ usage: process.argv.slice(2) });
  process.stdout.write(JSON.stringify({ status: "SUCCESS", num_turns: 0, conversation_id: "", command: { name: "usage", data: {
    groups: [{ name: "Gemini Models", buckets: [
      { id: "gemini-weekly", window: "weekly", remaining_fraction: 0, reset_time: "2099-01-01T00:00:00Z" },
    ] }],
  } } }) + NL);
  process.exit(0);
}
log({ start: true, key: process.env.GEMINI_API_KEY ?? null });
const path = require("node:path");
const flag = (name) => process.argv.find((arg) => arg.startsWith("--" + name + "=")).slice(name.length + 3);
const appData = path.join(flag("gemini-dir"), flag("app-data-dir"));
const authState = path.join(appData, "cache", "acp-auth-state.json");
const signedIn = () => {
  if (!fs.existsSync(authState)) return true;
  const { methodId } = JSON.parse(fs.readFileSync(authState, "utf8"));
  return methodId === "gemini-api-key"
    ? Boolean(process.env.GEMINI_API_KEY)
    : fs.existsSync(path.join(appData, "antigravity-oauth-token"));
};
log({ appData });
const write = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + NL);
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf(NL)) >= 0) {
    const line = buffer.slice(0, index);
    buffer = buffer.slice(index + 1);
    if (!line.trim()) continue;
    const message = JSON.parse(line);
    if (message.id === undefined) continue;
    if (message.method === "authenticate") log({ authenticate: message.params.methodId });
    if (message.method === "logout") log({ logout: true });
    if (message.method === "authenticate" && message.params.methodId === "gemini-api-key") {
      fs.mkdirSync(path.dirname(authState), { recursive: true });
      fs.writeFileSync(authState, JSON.stringify({ methodId: "gemini-api-key" }));
    }
    if (message.method === "authenticate" && message.params.methodId === "oauth-personal") continue;
    if (message.method === "initialize") {
      write({ id: message.id, result: { protocolVersion: 1, agentCapabilities: { auth: { logout: {} } }, authMethods: [
        { id: "oauth-personal", name: "Google" },
        { id: "gemini-api-key", name: "Gemini API key" },
      ] } });
    } else if (message.method === "session/new" && !signedIn()) {
      write({ id: message.id, error: { code: -32000, message: "Authentication required" } });
    } else if (message.method === "session/new") {
      write({ id: message.id, result: {
        sessionId: "s-" + message.id,
        models: { availableModels: [{ modelId: "gemini-fake", name: "Gemini Fake" }], currentModelId: "gemini-fake" },
      } });
    } else write({ id: message.id, result: {} });
  }
});
setInterval(() => {}, 1000);
`;

interface LogEntry {
  pid: number;
  start?: boolean;
  key?: string | null;
  authenticate?: string;
  logout?: boolean;
  appData?: string;
  usage?: string[];
}

interface ReconnectResult {
  loggedOutOfGoogle: boolean;
  stateAfterCancel: string | undefined;
  stateAfterDisconnect: string | undefined;
}

interface PlanUsage {
  onGooglePlan: number | null;
  onVariableKey: number | null;
  windowsOnVariableKey: number;
}

interface KeyRemoval {
  state: string | undefined;
  method: unknown;
}

interface CaseResult {
  state: string | undefined;
  startKey: string | null | undefined;
  authenticate: string[];
  usageRuns: number;
  rateLimits?: unknown;
  email?: unknown;
  reconnect?: ReconnectResult;
}

const root = await mkdtemp(join(tmpdir(), "openbot-antigravity-variable-key-e2e-"));
const report: {
  passed: boolean;
  cases: Record<string, CaseResult>;
  afterKeyRemoval: Record<string, KeyRemoval>;
  planUsage?: PlanUsage;
} = {
  passed: false,
  cases: {},
  afterKeyRemoval: {},
};
const pids = new Set<number>();

async function readLog(path: string): Promise<LogEntry[]> {
  const text = await readFile(path, "utf8").catch(() => "");
  return completeLines(text)
    .filter(Boolean)
    .map((line) => JSON.parse(line));
}

function runtime(name: string, savedKey: string | null, variables: Record<string, string>, executable: string) {
  const store = new AgentStore(
    join(root, name, "profile"),
    join(root, name, "home"),
    new OpenBotDatabase(join(root, name, "profile")),
  );
  return new ProviderRuntime({
    offProviders: BUILT_IN_PROVIDER_DRIVERS.map((driver) => driver.id).filter((id) => id !== "antigravity"),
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
      isProviderAssigned: () => true,
      onAgentClientLost: () => Effect.void,
      sharedRoot: () => join(root, name, "shared"),
      onProviderResumed: () => undefined,
      onProviderActivated: () => Effect.void,
      captureConfigRevision: () => 0,
    },
    emit: () => undefined,
    emitError: () => undefined,
    requestTimeoutMs: 5_000,
    preferredProvider: "antigravity",
    clientFactory: null,
    bundledExecutables: { antigravity: executable },
    credentials: {
      ...NO_PROVIDER_CREDENTIALS,
      apiKey: (provider) => (provider === "antigravity" ? savedKey : null),
      providerEnvironment: (provider) => (provider === "antigravity" ? variables : {}),
      providerTempDirectory: join(root, name, "temp"),
    },
    accounts: new ProviderAccountStore(join(root, name, "accounts.json"), join(root, name, "accounts")),
    redactMcp: (text) => text,
  });
}

function geminiState(providers: ProviderRuntime): string | undefined {
  return providers.status().providers?.find((row) => row.id === "antigravity")?.state;
}

async function reconnectThenDisconnect(providers: ProviderRuntime, log: string): Promise<ReconnectResult> {
  await runCauseEffect(providers.connectProvider("antigravity", async () => undefined));
  const deadline = Date.now() + 15_000;
  while (!(await readLog(log)).some((entry) => entry.authenticate === "oauth-personal")) {
    assert.ok(Date.now() < deadline, "the Google sign-in starts");
    await new Promise((resume) => setTimeout(resume, 20));
  }
  await runCauseEffect(providers.cancelProviderSignIn("antigravity"));
  const loggedOutOfGoogle = (await readLog(log)).some((entry) => entry.logout === true);
  const stateAfterCancel = geminiState(providers);
  await runCauseEffect(providers.signOutProvider("antigravity").pipe(Effect.ignore));
  assert.ok(
    (await readLog(log)).some((entry) => entry.logout === true),
    "Disconnect signs out of Google",
  );
  return { loggedOutOfGoogle, stateAfterCancel, stateAfterDisconnect: geminiState(providers) };
}

async function runCase(
  name: string,
  savedKey: string | null,
  variables: Record<string, string>,
  executable: string,
  readUsage: boolean,
  reconnect = false,
  home = name,
): Promise<CaseResult> {
  const log = join(root, `${name}.jsonl`);
  process.env.FAKE_AGY_LOG = log;
  process.env.GEMINI_HOME = join(root, home, "gemini");
  const providers = runtime(name, savedKey, variables, executable);
  try {
    await runCauseEffect(providers.ensureProvider("antigravity").pipe(Effect.ignore));
    const result: CaseResult = {
      state: geminiState(providers),
      startKey: undefined,
      authenticate: [],
      usageRuns: 0,
    };
    if (readUsage) {
      const client = providers.clientFor("antigravity");
      assert.ok(client, `${name}: the started provider has a client`);
      result.rateLimits = (
        await Effect.runPromise(client.request("account/rateLimits/read", {}, decodeRateLimits))
      ).rateLimits;
      result.email =
        (await Effect.runPromise(client.request("account/read", {}, decodeAccount))).account?.email ?? null;
    }
    const entries = await readLog(log);
    for (const entry of entries) pids.add(entry.pid);
    result.startKey = entries.find((entry) => entry.start)?.key;
    result.authenticate = entries.flatMap((entry) => (entry.authenticate ? [entry.authenticate] : []));
    result.usageRuns = entries.filter((entry) => entry.usage).length;
    if (reconnect) {
      result.reconnect = await reconnectThenDisconnect(providers, log);
      for (const entry of await readLog(log)) pids.add(entry.pid);
    }
    report.cases[name] = result;
    return result;
  } finally {
    for (const client of await runCauseEffect(providers.dispose())) await runCauseEffect(client.stop());
  }
}

async function removeKey(name: string, variables: Record<string, string>, googleSignIn: boolean, executable: string) {
  const withKey = await runCase(`${name}-with-key`, null, variables, executable, false, false, name);
  assert.equal(withKey.state, "available", `${name}: the key works before it is removed`);
  const appData = (await readLog(join(root, `${name}-with-key.jsonl`))).find((entry) => entry.appData)?.appData;
  assert.ok(appData, `${name}: the process has its folder`);
  if (googleSignIn) await writeFile(join(appData, "antigravity-oauth-token"), "{}", { mode: 0o600 });
  const removed = await runCase(`${name}-removed`, null, {}, executable, false, false, name);
  assert.deepEqual(removed.authenticate, [], `${name}: a start with no key opens no sign-in`);
  const cache = join(appData, "cache");
  const { methodId } = JSON.parse(await readFile(join(cache, "acp-auth-state.json"), "utf8"));
  assert.deepEqual(await readdir(cache), ["acp-auth-state.json"], `${name}: no temporary file is left`);
  assert.ok(!(await readdir(appData)).includes("openbot-key-sign-in"), `${name}: the record of the key is gone`);
  report.afterKeyRemoval[name] = { state: removed.state, method: methodId };
}

async function ownKeySetup(executable: string): Promise<KeyRemoval> {
  const appData = join(root, "own-setup", "gemini", "antigravity-acp");
  await mkdir(join(appData, "cache"), { recursive: true });
  await writeFile(join(appData, "antigravity-oauth-token"), "{}", { mode: 0o600 });
  await writeFile(join(appData, "cache", "acp-auth-state.json"), JSON.stringify({ methodId: "gemini-api-key" }));
  const result = await runCase("own-setup", null, {}, executable, false);
  const used = (await readLog(join(root, "own-setup.jsonl"))).find((entry) => entry.appData)?.appData;
  assert.ok(used);
  const { methodId } = JSON.parse(await readFile(join(used, "cache", "acp-auth-state.json"), "utf8"));
  return { state: result.state, method: methodId };
}

async function planUsageAfterKey(executable: string): Promise<PlanUsage> {
  const name = "plan-usage";
  process.env.FAKE_AGY_LOG = join(root, `${name}.jsonl`);
  process.env.GEMINI_HOME = join(root, name, "gemini");
  const appData = join(process.env.GEMINI_HOME, "antigravity-acp");
  await mkdir(appData, { recursive: true });
  await writeFile(
    join(appData, "antigravity-oauth-token"),
    JSON.stringify({
      token: { access_token: "fake", refresh_token: "fake", expiry: "2099-01-01T00:00:00Z" },
      auth_method: "consumer",
      id_token_email: "",
    }),
    { mode: 0o600 },
  );
  const variables: Record<string, string> = {};
  const providers = runtime(name, null, variables, executable);
  const remaining = () => providers.remainingForBackground("antigravity", undefined, "gemini-fake");
  try {
    await runCauseEffect(providers.ensureProvider("antigravity"));
    await runCauseEffect(providers.readUsageNow("antigravity"));
    const onGooglePlan = remaining();
    const googleClient = providers.clientFor("antigravity");
    variables.GEMINI_API_KEY = VARIABLE_KEY;
    await runCauseEffect(providers.spawnSettingsChanged("antigravity"));
    const deadline = Date.now() + 15_000;
    while (!providers.clientFor("antigravity") || providers.clientFor("antigravity") === googleClient) {
      assert.ok(Date.now() < deadline, "Gemini starts again on the variable key");
      await new Promise((resume) => setTimeout(resume, 20));
    }
    return {
      onGooglePlan,
      onVariableKey: remaining(),
      windowsOnVariableKey: providers.keptUsageWindows("antigravity", undefined, "gemini-fake")?.length ?? 0,
    };
  } finally {
    for (const entry of await readLog(process.env.FAKE_AGY_LOG)) pids.add(entry.pid);
    for (const client of await runCauseEffect(providers.dispose())) await runCauseEffect(client.stop());
  }
}

delete process.env.GEMINI_API_KEY;
try {
  const executable = join(root, "agy", FAKE_VERSION, "bin", "antigravity");
  await mkdir(join(root, "agy", FAKE_VERSION, "bin"), { recursive: true });
  await writeFile(executable, FAKE_AGY);
  await chmod(executable, 0o755);

  const variable = await runCase("variable", SAVED_KEY, { GEMINI_API_KEY: VARIABLE_KEY }, executable, true);
  assert.equal(variable.state, "available");
  assert.equal(variable.startKey, VARIABLE_KEY, "the process gets the key of the variable");
  assert.deepEqual(variable.authenticate, ["gemini-api-key"], "the variable key starts the API key sign-in");
  assert.equal(variable.rateLimits, null, "a key shows no Google plan usage");
  assert.equal(variable.usageRuns, 0, "a key reads no Google plan usage");
  assert.equal(variable.email, null, "a key shows no Google account");

  const saved = await runCase("saved", SAVED_KEY, {}, executable, false, true);
  assert.equal(saved.startKey, SAVED_KEY);
  assert.deepEqual(saved.authenticate, ["gemini-api-key"], "a saved key still starts the API key sign-in");

  const gateway = await runCase(
    "gateway",
    SAVED_KEY,
    { GEMINI_API_KEY: VARIABLE_KEY, AGY_LLM_GATEWAY_URL: "http://127.0.0.1:9" },
    executable,
    false,
  );
  assert.deepEqual(gateway.authenticate, [], "a gateway keeps its own sign-in");

  const padded = await runCase("padded", null, { GEMINI_API_KEY: ` ${VARIABLE_KEY} ` }, executable, false, true);
  assert.equal(padded.startKey, VARIABLE_KEY, "the process gets the key without the spaces around it");
  assert.deepEqual(padded.authenticate, ["gemini-api-key"]);
  assert.deepEqual(
    padded.reconnect,
    { loggedOutOfGoogle: false, stateAfterCancel: "available", stateAfterDisconnect: "available" },
    "a cancelled Reconnect keeps the Google sign-in, and Disconnect keeps the working key",
  );
  assert.deepEqual(saved.reconnect, padded.reconnect, "a saved key and a variable key reconnect in the same way");

  const empty = await runCase("empty", SAVED_KEY, { GEMINI_API_KEY: " " }, executable, false);
  assert.deepEqual(empty.authenticate, [], "an empty variable is no key");

  const none = await runCase("none", null, {}, executable, false, true);
  assert.equal(none.startKey, null);
  assert.deepEqual(none.authenticate, [], "with no key, Gemini keeps the Google sign-in");
  assert.equal(none.reconnect?.loggedOutOfGoogle, true, "with no key, Reconnect signs out of Google first");

  await removeKey("google", { GEMINI_API_KEY: VARIABLE_KEY }, true, executable);
  assert.deepEqual(
    report.afterKeyRemoval.google,
    { state: "available", method: "oauth-personal" },
    "after the variable is removed, Gemini uses the Google sign-in again",
  );
  await removeKey("no-google", { GEMINI_API_KEY: VARIABLE_KEY }, false, executable);
  assert.deepEqual(
    report.afterKeyRemoval["no-google"],
    { state: "sign-in-required", method: "oauth-personal" },
    "with no Google sign-in, Gemini asks for one",
  );

  process.env.GEMINI_API_KEY = SHELL_KEY;
  await removeKey("shell-key", { GEMINI_API_KEY: VARIABLE_KEY }, true, executable);
  await removeKey("shell-key-no-google", { GEMINI_API_KEY: VARIABLE_KEY }, false, executable);
  report.afterKeyRemoval["own-setup"] = await ownKeySetup(executable);
  delete process.env.GEMINI_API_KEY;
  assert.deepEqual(
    report.afterKeyRemoval["shell-key"],
    { state: "available", method: "oauth-personal" },
    "a key of the shell does not take the place of the removed variable",
  );
  assert.deepEqual(report.afterKeyRemoval["shell-key-no-google"], {
    state: "sign-in-required",
    method: "oauth-personal",
  });
  assert.deepEqual(
    report.afterKeyRemoval["own-setup"],
    { state: "available", method: "gemini-api-key" },
    "a key sign-in that OpenBot did not choose stays",
  );

  report.planUsage = await planUsageAfterKey(executable);
  assert.deepEqual(
    report.planUsage,
    { onGooglePlan: 0, onVariableKey: null, windowsOnVariableKey: 0 },
    "the used-up Google plan does not count for the variable key",
  );

  report.passed = true;
} finally {
  for (const pid of pids) {
    try {
      process.kill(pid);
    } catch {}
  }
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
}
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
