import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { McpServerConfig } from "@openbot/contracts/ipc";
import type { AgentClient } from "../src/backend/agent-client";
import { runCauseEffect } from "../src/backend/effect-boundary";
import type { McpServerDrop } from "../src/backend/mcp-provider-shapes";
import { requireProviderDriver } from "../src/backend/provider-drivers";
import { CustomAgentStore } from "../src/main/custom-agent-store";
import { installFakeAgent, readJsonl, runTurn, startThread, stopClients, xorCipher } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/acp-mcp-startup-refusal-e2e");

interface SessionRequest {
  method: string;
  names: string[];
}

interface Report {
  passed: boolean;
  requests?: SessionRequest[];
  drops?: McpServerDrop[];
  reply?: string;
}

const root = await mkdtemp(join(tmpdir(), "openbot-acp-mcp-startup-refusal-e2e-"));
const report: Report = { passed: false };
const clients: AgentClient[] = [];

function server(id: string, name: string): McpServerConfig {
  return {
    id,
    name,
    transport: "stdio",
    enabled: true,
    command: "/bin/sh",
    args: ["-c", "sleep 120"],
    env: [],
    envPassthrough: [],
    workingDirectory: "",
    url: "",
    headers: [],
  };
}

const LONG_NAME = "Lenovo_workstation_in_the_back_office";

try {
  const executable = join(root, "bin", "dsh");
  const workspace = join(root, "workspace");
  const log = join(root, "requests.jsonl");
  await mkdir(workspace);
  await installFakeAgent(executable, "mcp-startup-refusal", {
    FAKE_OFFLINE: JSON.stringify(["notion", LONG_NAME]),
  });

  const store = new CustomAgentStore({ path: join(root, "custom-agents.json"), cipher: xorCipher });
  await runCauseEffect(store.load());
  await runCauseEffect(
    store.save({
      id: "harness",
      name: "harness",
      command: executable,
      args: [],
      env: [{ name: "FAKE_LOG", value: log }],
      usagePrompt: null,
    }),
  );

  const drops: McpServerDrop[] = [];
  const servers = [server("notion", "notion"), server("files", "files"), server("computer", LONG_NAME)];
  const driver = requireProviderDriver("acp");
  const context = {
    apiKey: () => null,
    customProviders: () => [],
    mcpServers: () => servers,
    reportMcpDrops: (_provider: string, dropped: readonly McpServerDrop[]) => drops.push(...dropped),
    customAgents: () => store.configs(),
  };
  const cli = await runCauseEffect(driver.resolveCli());
  const client = driver.createClient(cli, 20_000, context, undefined);
  clients.push(client);
  client.start();

  const model = "harness/default";
  const thread = await startThread(client, { model, cwd: workspace });
  const turn = await runTurn(client, thread, { model, text: "Reply with OK only." });
  report.reply = turn.reply;
  report.drops = drops;
  report.requests = await readJsonl<SessionRequest>(log);
  assert.equal(turn.error, null, "The turn runs although two apps are offline.");
  assert.equal(turn.reply, "OK", "The turn answers.");

  const opened = report.requests.filter((request) => request.method === "session/new" && request.names.length > 0);
  assert.deepEqual(
    opened.map((request) => request.names),
    [["notion", "files", LONG_NAME], ["files", LONG_NAME], ["files"]],
    "Each refused app is left out, one at a time, and the online app stays.",
  );
  assert.deepEqual(
    drops.map((drop) => [drop.name, drop.reason]),
    [
      ["notion", "failed_to_start"],
      [LONG_NAME, "failed_to_start"],
    ],
    "Each app that is left out is reported once with its saved name.",
  );
  assert.ok(
    drops.every((drop) => drop.detail.includes("initial connection or tool synchronization failed")),
    "The notice gives the agent's reason.",
  );

  report.passed = true;
} finally {
  await stopClients(clients);
  await rm(root, { recursive: true, force: true });
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
}
