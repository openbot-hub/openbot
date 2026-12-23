import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import type { AgentClient } from "../src/backend/agent-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { getString, isRecord } from "../src/backend/protocol";
import { NO_PROVIDER_CREDENTIALS, requireProviderDriver } from "../src/backend/provider-drivers";
import {
  installFakeAgent,
  readJsonl,
  startThread,
  stopClients,
  waitForProvider,
  writeProviderReport,
} from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/opencode-replaced-mcp-relay-e2e");

interface SessionEntry {
  session: string;
  urls: string[];
}

interface Report {
  passed: boolean;
  running: Record<string, boolean[]>;
}

const root = await mkdtemp(join(tmpdir(), "openbot-opencode-replaced-mcp-relay-e2e-"));
const report: Report = { passed: false, running: {} };
const clients: AgentClient[] = [];

function server(version: string): McpServerConfig {
  return {
    id: "fake",
    name: "fake",
    transport: "stdio",
    enabled: true,
    command: process.execPath,
    args: [resolve(import.meta.dirname, "provider-fakes/stdio-mcp-server.ts")],
    env: [{ key: "FAKE_VERSION", value: version }],
    envPassthrough: [],
    workingDirectory: "",
    url: "",
    headers: [],
  };
}

async function answers(url: string): Promise<boolean> {
  try {
    await (await fetch(url, { signal: AbortSignal.timeout(5_000) })).body?.cancel();
    return true;
  } catch (error) {
    const cause = isRecord(error) && isRecord(error.cause) ? error.cause : error;
    const code = getString(cause, "code");
    assert.ok(code === "ConnectionRefused" || code === "ECONNREFUSED", `The relay fails in another way: ${error}`);
    return false;
  }
}

try {
  const executable = join(root, "bin", "opencode");
  const log = join(root, "fake.jsonl");
  await installFakeAgent(executable, "opencode-mcp-urls", { FAKE_LOG: log });
  let config = server("0");
  const client = requireProviderDriver("opencode").createClient(
    { executable, version: "2.2.0", source: "managed" },
    20_000,
    { ...NO_PROVIDER_CREDENTIALS, mcpServers: () => [config] },
  );
  clients.push(client);
  client.start();

  const open = async (workspace: string, version: string) => {
    config = server(version);
    const thread = await startThread(client, { cwd: workspace });
    const entry = (await readJsonl<SessionEntry>(log)).find(({ session }) => session === thread);
    const url = entry?.urls[0];
    assert.ok(url, "The session gets the address of its relay.");
    const release = () => {
      assert.ok(client.releaseThread, "The OpenCode client releases threads.");
      return runCauseEffect(client.releaseThread(thread));
    };
    return { url, release };
  };
  const expectRunning = async (name: string, urls: readonly string[], expected: readonly boolean[]) => {
    await waitForProvider(
      name,
      async () => {
        report.running[name] = await Promise.all(urls.map(answers));
        return report.running[name].every((running, index) => running === expected[index]);
      },
      10_000,
    );
  };
  const folder = async (name: string) => {
    const path = join(root, name);
    await mkdir(path);
    return path;
  };

  const oldestLeaves = await folder("oldest-leaves");
  const first = await open(oldestLeaves, "1");
  const second = await open(oldestLeaves, "2");
  const same = await open(oldestLeaves, "2");
  assert.notEqual(second.url, first.url, "A changed server gets a new relay.");
  assert.equal(same.url, second.url, "Sessions of one folder share the relay of the same server.");
  const pair = [first.url, second.url];
  await expectRunning("both sessions are open", pair, [true, true]);
  await first.release();
  await expectRunning("the replaced relay stops with its last session", pair, [false, true]);
  await second.release();
  await expectRunning("a shared relay stays for its other session", pair, [false, true]);
  await same.release();
  await expectRunning("the last session stops the last relay", pair, [false, false]);

  const newestLeaves = await folder("newest-leaves");
  const older = await open(newestLeaves, "1");
  const newer = await open(newestLeaves, "2");
  const reversed = [older.url, newer.url];
  await newer.release();
  await expectRunning("the newest relay stays while an older session is open", reversed, [true, true]);
  await older.release();
  await expectRunning("no relay stays without a session", reversed, [false, false]);
  report.passed = true;
} finally {
  await stopClients(clients);
  await rm(root, { recursive: true, force: true });
  process.stdout.write(await writeProviderReport(OUT, report));
}
