import assert from "node:assert/strict";
import { chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const OUT = resolve(import.meta.dirname, "../.openbot-build/antigravity-signed-out-default-list-models-e2e");
const TOKEN_FILE = "antigravity-oauth-token";
const root = await mkdtemp(join(tmpdir(), "openbot-antigravity-signed-out-list-models-"));
const defaultHome = join(root, "default-gemini");
const defaultData = join(defaultHome, "antigravity-acp");
const approve = join(root, "approve");
process.env.GEMINI_HOME = defaultHome;
process.env.FAKE_AGY_APPROVE = approve;
process.env.FAKE_AGY_FREE_HOME = defaultHome;
delete process.env.OPENBOT_ANTIGRAVITY_PATH;

const { Effect } = await import("effect");
const { ConversationRuntime } = await import("../src/backend/agent/conversation-runtime");
const { listModelsPayload } = await import("../src/backend/agent/model-tools");
const { ProviderAccountStore } = await import("../src/backend/agent/provider-account-store");
const { ProviderRuntime } = await import("../src/backend/agent/provider-runtime");
const { AgentStore } = await import("../src/backend/agent-store");
const { runCauseEffect } = await import("../src/backend/effect-boundary");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");
const { BUILT_IN_PROVIDER_DRIVERS, NO_PROVIDER_CREDENTIALS } = await import("../src/backend/provider-drivers");

const fakeAntigravity = `#!/usr/bin/env node
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
if (process.argv[2] === "--version") {
  process.stdout.write("1.5.20\\n");
  process.exit(0);
}
if (process.argv[2] === "-p") {
  process.stdout.write(JSON.stringify({ status: "SUCCESS", num_turns: 0, conversation_id: "",
    command: { name: "usage", data: { groups: [] } } }) + "\\n");
  process.exit(0);
}
const flag = (name) => {
  const value = process.argv.find((arg) => arg.startsWith("--" + name + "="));
  return value === undefined ? null : value.slice(name.length + 3);
};
const geminiDir = flag("gemini-dir");
const appDataDir = flag("app-data-dir");
const home = geminiDir === null ? null : path.resolve(os.homedir(), geminiDir);
const token = home && appDataDir ? path.join(home, appDataDir, "${TOKEN_FILE}") : null;
const write = (message) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\\n");
function openPage(id) {
  const first = (process.env.PATH || "").split(path.delimiter)[0] || "";
  const program = path.join(first, process.platform === "darwin" ? "open" : "xdg-open");
  if (!path.basename(first).startsWith("openbot-sign-in-") || !fs.existsSync(program)) {
    write({ id, error: { code: -32603, message: "OpenBot's open command is not first on PATH." } });
    return false;
  }
  require("node:child_process").execFileSync(program, ["https://accounts.google.com/o/oauth2/auth?client_id=fake"]);
  return true;
}
function handle(message) {
  if (message.id === undefined) return;
  switch (message.method) {
    case "initialize":
      return write({ id: message.id, result: {
        protocolVersion: 1,
        agentCapabilities: { auth: { logout: {} } },
        authMethods: [{ id: "oauth-personal", name: "Google" }],
      } });
    case "logout":
      if (token) fs.rmSync(token, { force: true });
      return write({ id: message.id, result: {} });
    case "authenticate": {
      if (!token || !openPage(message.id)) return;
      const wait = setInterval(() => {
        if (!fs.existsSync(process.env.FAKE_AGY_APPROVE)) return;
        clearInterval(wait);
        fs.rmSync(process.env.FAKE_AGY_APPROVE);
        fs.mkdirSync(path.dirname(token), { recursive: true });
        fs.writeFileSync(token, JSON.stringify({
          token: { access_token: "a", token_type: "Bearer", refresh_token: "r",
            expiry: new Date(Date.now() + 3600000).toISOString() },
          auth_method: "consumer",
          id_token_email: "second@example.com",
        }), { mode: 0o600 });
        write({ id: message.id, result: {} });
      }, 20);
      return;
    }
    case "session/new":
      if (!(token && fs.existsSync(token)))
        return write({ id: message.id, error: { code: -32000, message: "Authentication required" } });
      return write({ id: message.id, result: {
        sessionId: "s-" + message.id,
        models: {
          availableModels: [
            { modelId: "gemini-fake", name: "Gemini Fake" },
            ...(home === process.env.FAKE_AGY_FREE_HOME ? [] : [{ modelId: "gemini-fake-pro", name: "Gemini Fake Pro" }]),
          ],
          currentModelId: "gemini-fake",
        },
      } });
    default:
      return write({ id: message.id, result: {} });
  }
}
let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let index;
  while ((index = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, index);
    buffer = buffer.slice(index + 1);
    if (line.trim()) handle(JSON.parse(line));
  }
});
process.stdin.on("end", () => process.exit(0));
`;

type Runtime = InstanceType<typeof ProviderRuntime>;

function payload(runtime: Runtime, provider?: "antigravity") {
  const statuses = runtime.status().providers ?? [];
  return listModelsPayload(
    runtime.listModels(),
    "antigravity",
    (id) => statuses.find((row) => row.id === id)?.accounts,
    statuses,
    provider ? { provider } : {},
  );
}

function antigravityRow(runtime: Runtime) {
  return runtime.status().providers?.find((row) => row.id === "antigravity");
}

async function waitFor(check: () => boolean): Promise<void> {
  const deadline = Date.now() + 15_000;
  while (!check()) {
    if (Date.now() > deadline) throw new Error("Timed out waiting for the account to connect.");
    await new Promise((done) => setTimeout(done, 50));
  }
}

type ListModels = ReturnType<typeof payload>;

interface Report {
  passed: boolean;
  signedOutDefault?: {
    state: string | undefined;
    accounts: { id: string; state: string }[] | undefined;
    catalog: number;
    filtered: ListModels;
    unfilteredLists: boolean;
  };
  noConnectedAccount?: ListModels;
}

const report: Report = { passed: false };
const accountKeys = new Map<string, string>();
let runtime: Runtime | undefined;
try {
  const executable = join(root, "antigravity", "1.5.20", "bin", "antigravity");
  await mkdir(join(root, "antigravity", "1.5.20", "bin"), { recursive: true });
  await writeFile(executable, fakeAntigravity);
  await chmod(executable, 0o755);
  await mkdir(defaultData, { recursive: true });
  await writeFile(
    join(defaultData, TOKEN_FILE),
    JSON.stringify({
      token: { access_token: "a", token_type: "Bearer", refresh_token: "r", expiry: "2099-01-01T00:00:00Z" },
      auth_method: "consumer",
      id_token_email: "default@example.com",
    }),
    { mode: 0o600 },
  );
  await writeFile(join(defaultData, "settings.json"), JSON.stringify({ auth: { type: "oauth-personal" } }));

  const database = new OpenBotDatabase(join(root, "profile"));
  const agents = new AgentStore(join(root, "profile"), join(root, "home"), database);
  const store = new ProviderAccountStore(join(root, "accounts.json"), join(root, "accounts"));
  await runCauseEffect(store.load());
  runtime = new ProviderRuntime({
    offProviders: BUILT_IN_PROVIDER_DRIVERS.map((driver) => driver.id).filter((id) => id !== "antigravity"),
    conversation: new ConversationRuntime(
      agents,
      () => undefined,
      () => agents.list(),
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
      sharedRoot: () => join(root, "shared"),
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
      apiKey: () => null,
      accountKeys: {
        get: (provider, accountId) => accountKeys.get(`${provider}:${accountId}`) ?? null,
        set: (provider, accountId, key) =>
          Effect.sync(() => {
            if (key) accountKeys.set(`${provider}:${accountId}`, key);
            else accountKeys.delete(`${provider}:${accountId}`);
          }),
      },
    },
    accounts: store,
    redactMcp: (text) => text,
  });
  const live = runtime;

  await runCauseEffect(live.ensureProvider("antigravity"));
  await runCauseEffect(
    live.signInProviderAccountOnHost("antigravity", null, async () => {
      await writeFile(approve, "");
    }),
  );
  await waitFor(() => antigravityRow(live)?.accounts?.[1]?.state === "connected");
  const [account] = store.list("antigravity");
  assert.ok(account);

  await runCauseEffect(live.signOutProvider("antigravity"));
  const row = antigravityRow(live);
  const filtered = payload(live, "antigravity");
  const all = payload(live);
  const listed = filtered.providers.find((entry) => entry.provider === "antigravity");
  report.signedOutDefault = {
    state: row?.state,
    accounts: row?.accounts?.map((entry) => ({ id: entry.id, state: entry.state })),
    catalog: live.listModels().filter((model) => model.provider === "antigravity").length,
    filtered,
    unfilteredLists: all.providers.some((entry) => entry.provider === "antigravity"),
  };
  assert.equal(row?.state, "available");
  assert.equal(row?.accounts?.find((entry) => entry.id === "default")?.state, "signed-out");
  assert.ok(listed, "list_models keeps the provider while an added account is connected");
  const accountRow = listed.accounts?.find((entry) => entry.id === account.id);
  assert.equal(accountRow?.state, "connected");
  assert.ok(
    accountRow?.models?.some((model) => model.id === listed.defaultModel),
    "the default model is the account's",
  );
  assert.equal(listed.accounts?.find((entry) => entry.id === "default")?.state, "signed-out");
  assert.equal(filtered.unavailableProviders, undefined);
  assert.ok(report.signedOutDefault.unfilteredLists, "a list_models call without a provider also keeps it");

  await runCauseEffect(live.removeProviderAccount("antigravity", account.id));
  const withoutAccount = payload(live, "antigravity");
  report.noConnectedAccount = withoutAccount;
  assert.equal(withoutAccount.providers.length, 0, "no connected account with models leaves the provider out");

  report.passed = true;
} finally {
  if (runtime) for (const client of await runCauseEffect(runtime.dispose())) await runCauseEffect(client.stop());
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(`Report: ${join(OUT, "report.json")}\n`);
}
process.exit(report.passed ? 0 : 1);
