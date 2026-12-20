import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { SESSION_MODELS_RETRY_DELAYS_MS, withStartModels } from "../src/backend/acp-client";
import type { AgentClient } from "../src/backend/agent-client";
import { decodeModelListResponse } from "../src/backend/protocol";
import { NO_PROVIDER_CREDENTIALS, requireProviderDriver } from "../src/backend/provider-drivers";
import { installFakeAgent, readJsonl, startThread, stopClients } from "./provider-fakes/host";

const OUT = resolve(import.meta.dirname, "../.openbot-build/antigravity-cold-session-models-e2e");
const MODEL = "gemini-helium";

interface SessionLine {
  event: "session/new";
  pid: number;
  at: number;
  models: string[];
}

interface ColdStart {
  emptySessions: number;
  threadId: string | null;
  error: string | null;
  elapsedMs: number;
  sessionOpens: { pid: number; models: number; afterMs: number }[];
}

interface Report {
  passed: boolean;
  retryDelaysMs: readonly number[];
  recovers?: ColdStart;
  staysEmpty?: ColdStart;
}

const root = await mkdtemp(join(tmpdir(), "openbot-antigravity-cold-session-models-e2e-"));
process.env.GEMINI_HOME = join(root, "gemini");
const report: Report = { passed: false, retryDelaysMs: SESSION_MODELS_RETRY_DELAYS_MS };
const clients: AgentClient[] = [];

async function coldStart(name: string, emptySessions: number): Promise<ColdStart> {
  const executable = join(root, name, "bin", "antigravity");
  const logPath = join(root, name, "sessions.jsonl");
  const controlPath = join(root, name, "control.json");
  await installFakeAgent(executable, "antigravity-cold-session-models", {
    FAKE_LOG: logPath,
    FAKE_CONTROL: controlPath,
  });
  await writeFile(controlPath, JSON.stringify({ emptySessions: 0 }));
  const client = requireProviderDriver("antigravity").createClient(
    { executable, version: "1.6.1", source: "managed" },
    10_000,
    NO_PROVIDER_CREDENTIALS,
  );
  clients.push(client);
  client.start();
  await Effect.runPromise(client.request("model/list", withStartModels({}), decodeModelListResponse));
  const probeSessions = (await readJsonl<SessionLine>(logPath)).length;
  await writeFile(controlPath, JSON.stringify({ emptySessions }));
  const startedAt = Date.now();
  let threadId: string | null = null;
  let error: string | null = null;
  try {
    threadId = await startThread(client, { cwd: root, model: MODEL });
  } catch (failure) {
    error = failure instanceof Error ? failure.message : String(failure);
  }
  const elapsedMs = Date.now() - startedAt;
  const sessionOpens = (await readJsonl<SessionLine>(logPath))
    .slice(probeSessions)
    .map((line) => ({ pid: line.pid, models: line.models.length, afterMs: line.at - startedAt }));
  return { emptySessions, threadId, error, elapsedMs, sessionOpens };
}

try {
  const opens = SESSION_MODELS_RETRY_DELAYS_MS.length + 1;
  const totalDelayMs = SESSION_MODELS_RETRY_DELAYS_MS.reduce((sum, delay) => sum + delay, 0);

  report.recovers = await coldStart("recovers", opens - 1);
  assert.equal(report.recovers.error, null, "The session opens when a later session process lists its models.");
  assert.ok(report.recovers.threadId, "The session has an id.");
  assert.equal(report.recovers.sessionOpens.length, opens, "OpenBot opens the session once for each wait.");
  assert.equal(new Set(report.recovers.sessionOpens.map((open) => open.pid)).size, opens, "Each try is a new process.");
  assert.ok(report.recovers.elapsedMs >= totalDelayMs, "OpenBot waits between the tries.");
  assert.equal(report.recovers.sessionOpens.at(-1)?.models, 2, "The last session lists the models.");

  report.staysEmpty = await coldStart("stays-empty", Number.MAX_SAFE_INTEGER);
  assert.equal(report.staysEmpty.threadId, null, "No session opens without a model list.");
  assert.equal(report.staysEmpty.sessionOpens.length, opens, "OpenBot stops after the last wait.");
  assert.ok(
    report.staysEmpty.error?.includes(sourceText("error.provider.acpModelsNotLoaded", { provider: "Gemini" })),
    "The error tells the user what to do in plain words.",
  );

  report.passed = true;
} finally {
  await stopClients(clients);
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await rm(root, { recursive: true, force: true });
}
process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
