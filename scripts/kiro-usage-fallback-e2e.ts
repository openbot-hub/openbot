import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ClientSideConnection } from "@agentclientprotocol/sdk";
import { Deferred, Effect } from "effect";
import {
  KiroLegacyUsageReader,
  kiroLegacyUsageEnvironment,
  kiroUsageIdentity,
  kiroV2UsageHelp,
  readKiroV2Plan,
} from "../src/backend/kiro-usage-fallback";

const help =
  "Usage: kiro-cli acp [OPTIONS]\n      --agent-engine <ENGINE>\n          [possible values: v1, v2, v3]\n      --agent <NAME>\n";
assert.equal(kiroV2UsageHelp(help), true);
assert.equal(kiroV2UsageHelp(help.replace("v1, v2, v3", "v1, v3")), false);
assert.equal(kiroV2UsageHelp(help.replace("      --agent <NAME>\n", "")), false);
assert.equal(kiroV2UsageHelp("Usage: kiro-cli acp\n"), false);
assert.equal(kiroV2UsageHelp(help.replace("v1, v2, v3", "v2-preview")), false);
const cli = { executable: "/fixture/kiro-cli", version: "3.14.0" };
assert(kiroLegacyUsageEnvironment(cli, {}, "darwin"));
assert(!kiroLegacyUsageEnvironment(cli, {}, "linux"));
assert(!kiroLegacyUsageEnvironment({ ...cli, version: "3.14.0-beta" }, {}, "darwin"));
for (const name of [
  "KIRO_HOME",
  "KIRO_API_KEY",
  "KIRO_AUTH_PORTAL_URL",
  "KIRO_AGENT_CONFIG_DIR",
  "ASBX_KIRO_MANDATORY_MCPS",
  "LD_PRELOAD",
]) {
  assert(!kiroLegacyUsageEnvironment(cli, { [name]: "fixture" }, "darwin"));
}

const identity = (kind: string, email = "fixture@example.test") =>
  JSON.stringify({ accountType: kind, email, ...(kind === "ExternalIdP" ? { userId: "fixture-user" } : {}) });
assert(kiroUsageIdentity(identity("ExternalIdP")));
assert.equal(kiroUsageIdentity(identity("ApiKey")), null);
assert.equal(kiroUsageIdentity('{"account":null}'), null);
assert.equal(kiroUsageIdentity('{"accountType":"ExternalIdP"}'), null);
assert.equal(kiroUsageIdentity('{"accountType":"ExternalIdP","email":"fixture@example.test"}'), null);
assert.equal(kiroUsageIdentity("not JSON"), null);
assert.notEqual(
  kiroUsageIdentity(identity("ExternalIdP")),
  kiroUsageIdentity(identity("ExternalIdP", "other@example.test")),
);
assert.notEqual(kiroUsageIdentity(identity("ExternalIdP")), kiroUsageIdentity(identity("BuilderId")));

const plan = {
  success: true,
  data: {
    planName: "Fixture plan",
    billingCycleReset: "2027-02-01",
    usageBreakdowns: [{ resourceType: "CREDIT", used: 25, limit: 100, hasLimit: true }],
    overagesEnabled: false,
  },
};
const sessionId = "12345678-1234-4abc-9876-123456789abc";
const agent = "usage-readonly-fixture";
type Options = {
  engine?: string;
  version?: string;
  mode?: string;
  commandSession?: string;
  commands?: object[];
  tools?: object[];
  servers?: object[];
  reply?: unknown;
  unsafe?: boolean;
};
function fixture(options: Options = {}) {
  const calls: string[] = [];
  const owned: string[] = [];
  const available = Deferred.makeUnsafe<unknown>();
  Deferred.doneUnsafe(
    available,
    Effect.succeed({
      sessionId: options.commandSession ?? sessionId,
      commands: options.commands ?? [{ name: "usage", description: "Show billing and credits" }],
      tools: options.tools ?? [],
      mcpServers: options.servers ?? [],
    }),
  );
  const connection: Pick<ClientSideConnection, "initialize" | "newSession" | "extMethod"> = {
    initialize: async (params) => {
      calls.push("initialize");
      assert.deepEqual(params.clientCapabilities, {});
      return {
        protocolVersion: 1,
        agentCapabilities: {},
        authMethods: [],
        agentInfo: { name: options.engine ?? "Kiro CLI Agent", version: options.version ?? "3.14.0" },
      };
    },
    newSession: async (params) => {
      calls.push("session/new");
      assert.deepEqual(params, { cwd: "/fixture", mcpServers: [] });
      return { sessionId, modes: { currentModeId: options.mode ?? agent, availableModes: [] } };
    },
    extMethod: async (name, params) => {
      calls.push(name);
      assert.deepEqual(params, { sessionId, command: { command: "usage", args: {} } });
      const reply = options.reply ?? plan;
      if (typeof reply !== "object" || reply === null || Array.isArray(reply)) return {};
      return plan.success && reply === plan ? plan : { success: false };
    },
  };
  const result = readKiroV2Plan(
    connection,
    "/fixture",
    agent,
    "3.14.0",
    available,
    (id) => owned.push(id),
    () => options.unsafe ?? false,
  );
  return { result, calls, owned };
}
const slash = fixture({ commands: [{ name: "/usage" }] });
assert.equal((await Effect.runPromise(slash.result)).planCredits?.limit, 100);
assert.equal(slash.calls.includes("session/prompt"), false);
const ok = fixture();
const result = await Effect.runPromise(ok.result);
assert.deepEqual(ok.calls, ["initialize", "session/new", "_kiro.dev/commands/execute"]);
assert.deepEqual(ok.owned, [sessionId]);
assert.equal(result.rateLimits?.primary?.usedPercent, 25);
assert.equal(result.planCredits?.used, 25);
assert.equal(result.planCredits?.limit, 100);
assert.equal(result.planCredits?.overageUsed, undefined);
assert.equal(result.planCredits?.extraRemaining, null);
for (const options of [
  { engine: "Kiro Agent Server" },
  { version: "3.14.1" },
  { mode: "kiro_default" },
  { commandSession: "another-session" },
  { commands: [{ name: "help" }] },
  { commands: [{ name: "/usage anything" }] },
  { tools: [{ name: "shell" }] },
  { servers: [{ name: "external" }] },
  { unsafe: true },
]) {
  const attempt = fixture(options);
  await assert.rejects(Effect.runPromise(attempt.result));
  assert(!attempt.calls.includes("_kiro.dev/commands/execute"));
  assert(!attempt.calls.includes("session/prompt"));
}
const refusal = fixture({ reply: { success: false } });
await assert.rejects(Effect.runPromise(refusal.result));
assert.equal(refusal.calls.filter((name) => name === "_kiro.dev/commands/execute").length, 1);
assert(!refusal.calls.includes("session/prompt"));
const processFixture = async () => {
  const directory = await mkdtemp(join(tmpdir(), "openbot-kiro-usage-test-"));
  const executable = join(directory, "kiro-cli");
  const log = join(directory, "calls.jsonl");
  const identityFile = join(directory, "identity.json");
  const identityA = identity("ExternalIdP");
  const expected = kiroUsageIdentity(identityA);
  assert(expected);
  try {
    await writeFile(identityFile, identityA);
    await writeFile(
      executable,
      `#!${process.execPath}
` +
        String.raw`
import { appendFileSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
const args = process.argv.slice(2);
const type = process.env.FAKE_CASE;
const log = (value) => appendFileSync(process.env.FAKE_LOG, JSON.stringify(value) + "\n");
log({ args, cwd: process.cwd(), agentDir: process.env.KIRO_AGENT_CONFIG_DIR ? realpathSync(process.env.KIRO_AGENT_CONFIG_DIR) : null });
const help = "      --agent-engine <ENGINE>\n          [possible values: v1, v2, v3]\n      --agent <NAME>\n";
if (args[0] === "whoami") {
  process.stdout.write(readFileSync(process.env.FAKE_IDENTITY, "utf8"));
  process.exit(0);
}
if (args.includes("--help")) {
  process.stdout.write(help + (type === "missing-delete" ? "" : "      --delete-session <ID>\n"));
  process.exit(0);
}
if (args[0] === "agent" && args[1] === "validate") {
  const path = args[args.indexOf("--path") + 1];
  const config = JSON.parse(readFileSync(path, "utf8"));
  if (JSON.stringify(config.hooks) !== "{}" || config.tools.length || config.allowedTools.length ||
      Object.keys(config.mcpServers).length || config.includeMcpJson !== false ||
      readdirSync(process.env.KIRO_AGENT_CONFIG_DIR).length !== 1) process.exit(4);
  process.exit(0);
}
if (args[0] === "chat" && args.includes("--delete-session")) {
  process.exit(type === "delete-fails" ? 3 : 0);
}
if (args[0] !== "acp" || args[2] !== "v2") process.exit(3);
const send = (value) => process.stdout.write(JSON.stringify({ jsonrpc: "2.0", ...value }) + "\n");
const sessionId = "12345678-1234-4abc-9876-123456789abc";
const mode = args[args.indexOf("--agent") + 1];
const input = createInterface({ input: process.stdin });
input.on("line", (line) => {
  const request = JSON.parse(line);
  log({ method: request.method ?? "response", id: request.id });
  if (request.method === "initialize") send({ id: request.id, result: { protocolVersion: 1,
    agentCapabilities: {}, authMethods: [], agentInfo: { name: "Kiro CLI Agent", version: "3.14.0" } } });
  else if (request.method === "session/new") {
    if (type === "timeout") return;
    send({ id: request.id, result: { sessionId, modes: { currentModeId: mode, availableModes: [] } } });
    send({ method: "_kiro.dev/commands/available", params: { sessionId, commands: [{ name: "usage" }],
      tools: type === "unsafe" ? [{ name: "shell" }] : [], mcpServers: [] } });
  } else if (request.method === "_kiro.dev/commands/execute") {
    if (type === "flip") {
      const { writeFileSync } = require("node:fs");
      writeFileSync(process.env.FAKE_IDENTITY, JSON.stringify({ accountType: "ExternalIdP", userId: "another-user", email: "other@example.test" }));
    }
    send({ id: request.id, result: { data: { usageBreakdowns: [{ resourceType: "CREDIT", used: 25, limit: 100 }] } } });
  } else if (request.id !== undefined) send({ id: request.id, error: { code: -32601, message: "unsupported" } });
});
`,
      { mode: 0o700 },
    );
    const fake = { executable, version: "3.14.0", source: "system" as const };
    const lines = async () =>
      (await readFile(log, "utf8").catch(() => ""))
        .trim()
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line));
    const newReader = (type: string) =>
      new KiroLegacyUsageReader(fake, undefined, expected, () => ({
        FAKE_CASE: type,
        FAKE_LOG: log,
        FAKE_IDENTITY: identityFile,
      }));
    const normal = newReader("normal");
    const values = await Effect.runPromise(Effect.all([normal.read(), normal.read()], { concurrency: "unbounded" }));
    assert(values.every((value) => value.planCredits?.used === 25));
    assert.equal((await Effect.runPromise(normal.read())).planCredits?.used, 25);
    const first = await lines();
    assert.equal(
      first.filter((row) => row.method === "session/new").length,
      1,
      "concurrent and cached reads share one session",
    );
    assert.equal(first.filter((row) => row.method === "_kiro.dev/commands/execute").length, 1);
    assert.equal(first.filter((row) => row.args?.includes("--delete-session")).length, 1);
    assert(!first.some((row) => row.method === "session/prompt"));
    const owned = first.find((row) => row.args?.[0] === "acp" && row.args?.includes("--agent"));
    assert(owned?.agentDir?.startsWith(owned.cwd));
    await assert.rejects(stat(owned.agentDir), { code: "ENOENT" });
    const rejected = async (type: string, calls: number) => {
      const before = (await lines()).length;
      const reader = newReader(type);
      await assert.rejects(Effect.runPromise(reader.read()));
      await assert.rejects(Effect.runPromise(reader.read()));
      const after = (await lines()).slice(before);
      assert.equal(after.filter((row) => row.method === "session/new").length, calls);
      assert(!after.some((row) => row.method === "session/prompt"));
      return after;
    };
    const missing = await rejected("missing-delete", 0);
    assert(!missing.some((row) => row.method === "_kiro.dev/commands/execute"));
    const unsafe = await rejected("unsafe", 1);
    assert(!unsafe.some((row) => row.method === "_kiro.dev/commands/execute"));
    assert(unsafe.some((row) => row.args?.includes("--delete-session")));
    const cleanup = await rejected("delete-fails", 1);
    assert(cleanup.some((row) => row.args?.includes("--delete-session")));
    const changed = await rejected("flip", 1);
    assert(!changed.some((row) => row.args?.includes("--delete-session")), "do not delete with a different identity");
    await assert.rejects(
      Effect.runPromise(normal.read()),
      "an earlier cached account reading must not survive sign-in change",
    );
    await writeFile(identityFile, identityA);
    const timeout = await rejected("timeout", 1);
    assert(!timeout.some((row) => row.method === "_kiro.dev/commands/execute"));
    assert(!timeout.some((row) => row.args?.includes("--delete-session")), "no new ID: no guessed deletion");
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
};
if (process.platform === "darwin" && kiroLegacyUsageEnvironment(cli, process.env)) {
  await processFixture();
  process.stdout.write("Kiro compatibility process fixture passed.\n");
}
process.stdout.write("Kiro V2 account usage command fixture passed; no accounts, credentials or models used.\n");
