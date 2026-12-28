import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { withStartModels } from "../src/backend/acp-client";
import { customAgentFlavor } from "../src/backend/acp-flavor";
import type { AgentClient } from "../src/backend/agent-client";
import type { CustomAgentConfig } from "../src/backend/custom-acp-agents-client";
import { decodeModelListResponse } from "../src/backend/protocol";
import { NO_PROVIDER_CREDENTIALS, requireProviderDriver } from "../src/backend/provider-drivers";
import {
  installFakeAgent,
  readJsonl,
  runTurn,
  startThread,
  stopClients,
  type TurnResult,
  writeProviderReport,
} from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/kiro-late-model-config-e2e");
const AGENT = "kiro";
const OPUS = `${AGENT}/claude-opus-5.5`;

interface LogEntry {
  event: "start" | "set" | "prompt";
  argv?: string[];
  configId?: string;
  value?: string;
  model?: string;
  effort?: string;
}

interface ListedModel {
  id: string;
  efforts: string[];
  configurable: boolean | null;
}

interface Report {
  passed: boolean;
  args: Record<string, readonly string[]>;
  models?: ListedModel[];
  starts?: string[][];
  turn?: TurnResult;
  prompt?: LogEntry | null;
  failure?: string;
}

const root = await mkdtemp(join(tmpdir(), "openbot-kiro-late-model-config-e2e-"));
const log = join(root, "agent.jsonl");
const clients: AgentClient[] = [];
const kiroArgs = (args: readonly string[]) => customAgentFlavor("kiro-cli").agentArgs?.(args) ?? args;
const report: Report = {
  passed: false,
  args: {
    acp: kiroArgs(["acp"]),
    chosenEngine: kiroArgs(["acp", "--agent-engine", "v2"]),
    chosenEngineEquals: kiroArgs(["acp", "--agent-engine=v2"]),
    otherCommand: kiroArgs(["chat"]),
  },
};

try {
  const executable = join(root, "bin", "kiro-cli");
  await installFakeAgent(executable, "kiro-late-model-config", { FAKE_LOG: log });
  const folder = join(root, "Agents", "Kiro");
  await mkdir(folder, { recursive: true });
  const config: CustomAgentConfig = {
    id: AGENT,
    name: "Kiro CLI",
    command: executable,
    args: ["acp"],
    env: [],
    usagePrompt: null,
  };
  const driver = requireProviderDriver("acp");
  const cli = await Effect.runPromise(driver.resolveCli());
  const client = driver.createClient(cli, 10_000, { ...NO_PROVIDER_CREDENTIALS, customAgents: () => [config] });
  clients.push(client);
  client.start();

  const listed = await Effect.runPromise(client.request("model/list", withStartModels({}), decodeModelListResponse));
  report.models = listed.data.map((model) => ({
    id: model.model ?? "",
    efforts: (model.supportedReasoningEfforts ?? []).flatMap((effort) =>
      effort.reasoningEffort ? [effort.reasoningEffort] : [],
    ),
    configurable: model.reasoningEffortConfigurable ?? null,
  }));
  const thread = await startThread(client, { cwd: folder, model: OPUS });
  report.turn = await runTurn(client, thread, { model: OPUS, effort: "high", text: "ping", timeoutMs: 30_000 });
  const entries = await readJsonl<LogEntry>(log);
  report.starts = entries.flatMap((entry) => (entry.event === "start" && entry.argv ? [entry.argv] : []));
  report.prompt = entries.findLast((entry) => entry.event === "prompt") ?? null;

  assert.deepEqual(report.args.acp, ["acp", "--agent-engine", "v3"], "OpenBot asks Kiro for its v3 engine.");
  assert.deepEqual(report.args.chosenEngine, ["acp", "--agent-engine", "v2"], "A chosen Kiro engine stays.");
  assert.deepEqual(report.args.chosenEngineEquals, ["acp", "--agent-engine=v2"], "A chosen Kiro engine stays.");
  assert.deepEqual(report.args.otherCommand, ["chat"], "Other Kiro commands stay as they are.");
  assert.ok(report.starts.length > 0, "Kiro started.");
  for (const argv of report.starts) assert.deepEqual(argv, ["acp", "--agent-engine", "v3"], "Kiro runs its v3 engine.");
  const opus = report.models.find((model) => model.id === OPUS);
  assert.deepEqual(
    opus?.efforts,
    ["low", "medium", "high", "xhigh", "max"],
    "OpenBot lists the efforts of a model that Kiro sends after the session opens.",
  );
  assert.notEqual(opus?.configurable, false, "The effort of a Kiro model can be chosen.");
  assert.deepEqual(
    report.models.find((model) => model.id === `${AGENT}/gpt-6-luna`)?.efforts,
    ["none", "low", "medium", "high", "xhigh", "max"],
    "Each Kiro model keeps its own efforts.",
  );
  assert.equal(report.turn.status, "completed", "A Kiro turn completes.");
  assert.equal(report.prompt?.model, "claude-opus-5.5", "Kiro runs the chosen model.");
  assert.equal(report.prompt?.effort, "high", "Kiro runs the chosen effort.");
  report.passed = true;
} catch (error) {
  report.failure = error instanceof Error ? error.message : String(error);
} finally {
  await stopClients(clients);
  await rm(root, { recursive: true, force: true });
}

process.stdout.write(await writeProviderReport(OUT, report));
if (!report.passed) process.exit(1);
