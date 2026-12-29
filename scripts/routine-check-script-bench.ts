import assert from "node:assert/strict";
import { appendFile, chmod, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { performance } from "node:perf_hooks";
import { type AgentSummary, DEFAULT_AGENT_DEFAULTS, type Routine, type RoutineRun } from "@openbot/contracts/ipc";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { redactSecrets } from "@openbot/logging";
import { Effect } from "effect";
import { ConversationRuntime } from "../src/backend/agent/conversation-runtime";
import { deliveryPromptInput } from "../src/backend/agent/delivery-content";
import { developerInstructionParts } from "../src/backend/agent/developer-instructions";
import {
  boundCheckScriptOutput,
  parseCheckScriptStdout,
  ROUTINE_CHECK_SCRIPT_FOLDER,
  ROUTINE_CHECK_SCRIPT_PROMPT_CHARS,
  runRoutineCheckScript,
} from "../src/backend/agent/routine-check-script";
import { BUILTIN_TOOL_CATALOG } from "../src/backend/agent/tool-catalog";
import { AgentRoutineStore } from "../src/backend/agent-routine-store";
import { AgentStore } from "../src/backend/agent-store";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MailboxStore } from "../src/backend/mailbox-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { startTestScheduler } from "./routine-scheduler-fixture";
import { routineTestThreads } from "./routine-test-threads";

const ROOT = resolve(import.meta.dirname, "..");
const OUT = join(ROOT, ".openbot-build", "hill-climb", "routine-check-script-bench");
const BYTES_PER_TOKEN = 4;
const MODEL_STEP_LATENCY_MS = 1_800;

interface Stats {
  samples: number[];
  median: number;
  min: number;
  max: number;
}

function summarize(samples: number[]): Stats {
  const sorted = [...samples].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  const median = sorted.length % 2 === 1 ? (sorted[mid] ?? 0) : ((sorted[mid - 1] ?? 0) + (sorted[mid] ?? 0)) / 2;
  return {
    samples,
    median: round(median),
    min: round(sorted[0] ?? 0),
    max: round(sorted.at(-1) ?? 0),
  };
}

function round(value: number): number {
  return Math.round(value * 1000) / 1000;
}

function pctReduction(before: number, after: number): number {
  if (before === 0) return 0;
  return round(((before - after) / before) * 100);
}

function wakeAgentIsFalse(value: unknown): boolean {
  return isDynamicRecord(value) && value.wakeAgent === false;
}

function legacySaysSkip(stdout: string): boolean {
  const lastLine = stdout
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .at(-1);
  if (!lastLine) return false;
  try {
    return wakeAgentIsFalse(JSON.parse(lastLine));
  } catch {
    return false;
  }
}

function basePromptBytes(): number {
  const agent: AgentSummary = {
    id: "bench-agent",
    name: "Routine Bench",
    title: "",
    description: "",
    notifications: false,
    provider: "codex",
    model: "gpt-5.5",
    reasoningEffort: "medium",
    threadId: null,
    workspacePath: "/workspace",
    preview: "",
    updatedAt: null,
    avatarSeed: "bench",
    avatarHue: null,
    avatarUrl: null,
  };
  const instructions = developerInstructionParts(agent, "/shared", [], "/automation", DEFAULT_AGENT_DEFAULTS, {
    platform: "linux",
    agentCursorDrawn: true,
    sideThread: false,
    passwordVault: false,
    storedMemoryCount: 0,
    memoriesInTurns: true,
    teammatesInTurns: true,
    agentContextUpdates: true,
    sectionTeammates: null,
    homeSkills: [],
  }).instructions;
  const schemasBytes = BUILTIN_TOOL_CATALOG.reduce(
    (sum, entry) => sum + Buffer.byteLength(JSON.stringify(entry.inputSchema)) + Buffer.byteLength(entry.description),
    0,
  );
  return Buffer.byteLength(instructions) + schemasBytes;
}

interface ModeMetrics {
  occurrences: number;
  wokenRuns: number;
  skippedRuns: number;
  llmRoundTrips: number;
  totalBilledInputBytes: number;
  estimatedInputTokens: number;
  hostAndScriptMs: number;
  estimatedEndToEndMs: number;
}

function billedInputBytesForTurn(
  prefixBytes: number,
  userPromptBytes: number,
  toolResultPayloadBytes: readonly number[],
): number {
  let context = prefixBytes + userPromptBytes;
  let total = context;
  for (const toolBytes of toolResultPayloadBytes) {
    context += 180 + toolBytes;
    total += context;
  }
  return total;
}

async function openBenchFixture() {
  const root = await mkdtemp(join(tmpdir(), "openbot-routine-bench-"));
  const database = new OpenBotDatabase(join(root, "state"));
  const store = new AgentStore(join(root, "state"), join(root, "home"), database);
  const mailbox = new MailboxStore(join(root, "state"), store.sharedRoot, database);
  await runCauseEffect(store.initialize());
  await runCauseEffect(mailbox.initialize());
  const agent = await runCauseEffect(
    store.createAgent({
      name: "Bench Agent",
      description: "Routine benchmark fixture",
      avatarSeed: "routine-bench",
      avatarHue: null,
    }),
  );
  const conversation = new ConversationRuntime(
    store,
    () => {},
    () => store.list(),
  );
  const forked: Promise<void>[] = [];
  const { timer, scheduler } = startTestScheduler(
    { store, mailbox, conversation },
    {
      routineThread: routineTestThreads(store, mailbox, conversation),
      runCheckScript: (run, checkScript) => {
        const owner = store.list().find((candidate) => candidate.id === run.agentId);
        if (!owner) return Effect.succeed({ kind: "wake", scriptName: checkScript });
        return runRoutineCheckScript({
          agent: owner,
          sharedRoot: store.sharedRoot,
          checkScript,
          routineId: run.routineId,
          scheduledFor: run.scheduledFor,
          redact: redactSecrets,
        });
      },
      forkRun: (work) => {
        forked.push(Effect.runPromise(work));
      },
    },
  );
  return {
    root,
    database,
    store,
    mailbox,
    conversation,
    scheduler,
    runs: new AgentRoutineStore(database),
    agentId: agent.id,
    workspacePath: agent.workspacePath,
    async settle() {
      await Promise.all(forked.splice(0));
    },
    async close() {
      timer.dispose();
      conversation.dispose();
      database.close();
      await rm(root, { recursive: true, force: true });
    },
  };
}

async function writeExecutable(workspacePath: string, name: string, body: string): Promise<void> {
  const folder = join(workspacePath, ROUTINE_CHECK_SCRIPT_FOLDER);
  await mkdir(folder, { recursive: true });
  const path = join(folder, name);
  await writeFile(path, `#!/bin/sh\n${body}\n`);
  await chmod(path, 0o755);
}

async function runScheduled(
  fixture: Awaited<ReturnType<typeof openBenchFixture>>,
  routine: Routine,
): Promise<{ run: RoutineRun; elapsedMs: number }> {
  const current = fixture.scheduler.list(fixture.agentId).find((candidate) => candidate.id === routine.id);
  assert.ok(current);
  const start = performance.now();
  await runCauseEffect(fixture.scheduler.processDue(new Date(current.trigger.nextRunAt)));
  await fixture.settle();
  const elapsedMs = performance.now() - start;
  const [run] = fixture.runs.listRuns(fixture.agentId, routine.id, 1, false);
  assert.ok(run);
  return { run, elapsedMs };
}

function deliveryPromptBytes(
  fixture: Awaited<ReturnType<typeof openBenchFixture>>,
  run: RoutineRun,
  includeCheckScriptOutput: boolean,
): number {
  assert.ok(run.deliveryId);
  const context = fixture.mailbox.getDelivery(run.deliveryId);
  assert.ok(context);
  const snapshot = fixture.conversation.ensureSnapshot(
    fixture.agentId,
    fixture.mailbox.taskIdForDelivery(run.deliveryId),
  );
  const input = deliveryPromptInput(context, {
    agentNames: new Map([[fixture.agentId, "Bench Agent"]]),
    snapshot,
    routineRun: run,
    routineTimezone: fixture.scheduler.timezoneForDelivery(run.deliveryId),
    routineEndsAt: fixture.scheduler.endTimeForDelivery(run.deliveryId),
    checkScriptResult: includeCheckScriptOutput ? fixture.scheduler.checkScriptResultForDelivery(run.deliveryId) : null,
  });
  return input.reduce((sum, item) => sum + (item.type === "text" ? Buffer.byteLength(item.text) : 0), 0);
}

async function benchMonitorWorkload(prefixBytes: number) {
  const occurrences = 20;
  const changedIndices = new Set([3, 8, 14, 19]);
  const rawFeed = Array.from(
    { length: 120 },
    (_, index) =>
      `{"id":${1000 + index},"tag":"v0.97.${index}","status":"stable","notes":"Routine changelog entry ${index} with details."}`,
  ).join("\n");
  const rawFeedBytes = Buffer.byteLength(rawFeed);

  async function runMode(mode: "no-script" | "skip-only" | "script-with-output"): Promise<ModeMetrics> {
    const fixture = await openBenchFixture();
    try {
      const feedPath = join(fixture.workspacePath, "feed.jsonl");
      const statePath = join(fixture.workspacePath, "feed.state");
      await writeFile(feedPath, `${rawFeed}\n`);
      await writeFile(statePath, "0");
      if (mode !== "no-script") {
        await writeExecutable(
          fixture.workspacePath,
          "watch-feed.sh",
          [
            `LAST=$(cat "${statePath}" 2>/dev/null || echo 0)`,
            `COUNT=$(wc -l < "${feedPath}" | tr -d ' ')`,
            'if [ "$COUNT" = "$LAST" ]; then echo \'{"wakeAgent": false}\'; exit 0; fi',
            `DIFF=$((COUNT - LAST))`,
            `echo "$COUNT" > "${statePath}"`,
            `echo "New feed entries: $DIFF"`,
            `tail -n "$DIFF" "${feedPath}"`,
          ].join("\n"),
        );
      }
      const routine = fixture.scheduler.create(
        {
          agentId: fixture.agentId,
          name: "Monitor release feed",
          instruction: "Check feed.jsonl for entries newer than feed.state and summarize new releases.",
          active: true,
          timezone: "UTC",
          schedule: { kind: "custom", expression: "*/5 * * * *" },
          ...(mode === "no-script" ? {} : { checkScript: "watch-feed.sh" }),
        },
        { recordConversationEvent: false },
      );
      let wokenRuns = 0;
      let skippedRuns = 0;
      let llmRoundTrips = 0;
      let totalBilledInputBytes = 0;
      let hostAndScriptMs = 0;
      await writeFile(statePath, String(rawFeed.split("\n").length));
      for (let i = 0; i < occurrences; i += 1) {
        if (changedIndices.has(i)) {
          const added = `{"id":${2000 + i},"tag":"v0.98.${i}","status":"released","notes":"Shipped patch ${i}."}\n`;
          await appendFile(feedPath, added);
        }
        const { run, elapsedMs } = await runScheduled(fixture, routine);
        hostAndScriptMs += elapsedMs;
        if (run.deliveryId === null) {
          skippedRuns += 1;
          continue;
        }
        wokenRuns += 1;
        const promptBytes = deliveryPromptBytes(fixture, run, mode === "script-with-output");
        const toolPayloads = mode === "script-with-output" ? [] : [rawFeedBytes, 128];
        llmRoundTrips += 1 + toolPayloads.length;
        totalBilledInputBytes += billedInputBytesForTurn(prefixBytes, promptBytes, toolPayloads);
        await runCauseEffect(fixture.mailbox.markStarting(run.deliveryId));
        await runCauseEffect(fixture.mailbox.markRunning(run.deliveryId, `turn-${run.id}`));
        await runCauseEffect(fixture.mailbox.markTerminal(run.deliveryId, "completed", null));
        const terminal = fixture.mailbox.getDelivery(run.deliveryId)?.delivery;
        if (terminal) fixture.scheduler.reconcileDeliveries(fixture.agentId, [terminal]);
      }
      return {
        occurrences,
        wokenRuns,
        skippedRuns,
        llmRoundTrips,
        totalBilledInputBytes,
        estimatedInputTokens: Math.round(totalBilledInputBytes / BYTES_PER_TOKEN),
        hostAndScriptMs: round(hostAndScriptMs),
        estimatedEndToEndMs: round(hostAndScriptMs + llmRoundTrips * MODEL_STEP_LATENCY_MS),
      };
    } finally {
      await fixture.close();
    }
  }

  const noScript = await runMode("no-script");
  const skipOnly = await runMode("skip-only");
  const scriptWithOutput = await runMode("script-with-output");
  return {
    name: "Workload 1: Release feed monitor (20 runs, 80% quiet / 20% changed)",
    noScript,
    skipOnly,
    scriptWithOutput,
    gains: {
      tokensVsNoScriptPct: pctReduction(noScript.estimatedInputTokens, scriptWithOutput.estimatedInputTokens),
      tokensVsSkipOnlyPct: pctReduction(skipOnly.estimatedInputTokens, scriptWithOutput.estimatedInputTokens),
      latencyVsNoScriptPct: pctReduction(noScript.estimatedEndToEndMs, scriptWithOutput.estimatedEndToEndMs),
      latencyVsSkipOnlyPct: pctReduction(skipOnly.estimatedEndToEndMs, scriptWithOutput.estimatedEndToEndMs),
      roundTripsVsNoScriptPct: pctReduction(noScript.llmRoundTrips, scriptWithOutput.llmRoundTrips),
      roundTripsVsSkipOnlyPct: pctReduction(skipOnly.llmRoundTrips, scriptWithOutput.llmRoundTrips),
    },
  };
}

async function benchDigestWorkload(prefixBytes: number) {
  const occurrences = 10;
  const sourcePayload = Array.from(
    { length: 80 },
    (_, index) =>
      `service-${index % 5} build=${500 + index} status=${index % 17 === 0 ? "FAIL" : "OK"} ms=${120 + index}`,
  ).join("\n");
  const fileBytes = Buffer.byteLength(sourcePayload);

  async function runMode(mode: "no-script" | "skip-only" | "script-with-output"): Promise<ModeMetrics> {
    const fixture = await openBenchFixture();
    try {
      const dataDir = join(fixture.workspacePath, "metrics");
      await mkdir(dataDir, { recursive: true });
      for (let f = 1; f <= 5; f += 1) {
        await writeFile(join(dataDir, `source-${f}.log`), `${sourcePayload}\n`);
      }
      if (mode !== "no-script") {
        await writeExecutable(
          fixture.workspacePath,
          "daily-digest.sh",
          [
            `TOTAL=$(cat "${dataDir}"/source-*.log | wc -l | tr -d ' ')`,
            `FAILS=$(grep -h "status=FAIL" "${dataDir}"/source-*.log | head -n 5)`,
            `FAIL_COUNT=$(grep -h "status=FAIL" "${dataDir}"/source-*.log | wc -l | tr -d ' ')`,
            `echo "Digest: $TOTAL events across 5 sources, $FAIL_COUNT failures."`,
            'echo "$FAILS"',
          ].join("\n"),
        );
      }
      const routine = fixture.scheduler.create(
        {
          agentId: fixture.agentId,
          name: "Daily service digest",
          instruction: "Read all 5 logs in metrics/, count totals and failures, and summarize issues.",
          active: true,
          timezone: "UTC",
          schedule: { kind: "custom", expression: "*/5 * * * *" },
          ...(mode === "no-script" ? {} : { checkScript: "daily-digest.sh" }),
        },
        { recordConversationEvent: false },
      );
      let wokenRuns = 0;
      const skippedRuns = 0;
      let llmRoundTrips = 0;
      let totalBilledInputBytes = 0;
      let hostAndScriptMs = 0;
      for (let i = 0; i < occurrences; i += 1) {
        const { run, elapsedMs } = await runScheduled(fixture, routine);
        hostAndScriptMs += elapsedMs;
        assert.ok(run.deliveryId, "Digest runs always wake.");
        wokenRuns += 1;
        const promptBytes = deliveryPromptBytes(fixture, run, mode === "script-with-output");
        const toolPayloads = mode === "script-with-output" ? [] : [256, fileBytes * 2, fileBytes * 3, 256];
        llmRoundTrips += 1 + toolPayloads.length;
        totalBilledInputBytes += billedInputBytesForTurn(prefixBytes, promptBytes, toolPayloads);
        await runCauseEffect(fixture.mailbox.markStarting(run.deliveryId));
        await runCauseEffect(fixture.mailbox.markRunning(run.deliveryId, `turn-${run.id}`));
        await runCauseEffect(fixture.mailbox.markTerminal(run.deliveryId, "completed", null));
        const terminal = fixture.mailbox.getDelivery(run.deliveryId)?.delivery;
        if (terminal) fixture.scheduler.reconcileDeliveries(fixture.agentId, [terminal]);
      }
      return {
        occurrences,
        wokenRuns,
        skippedRuns,
        llmRoundTrips,
        totalBilledInputBytes,
        estimatedInputTokens: Math.round(totalBilledInputBytes / BYTES_PER_TOKEN),
        hostAndScriptMs: round(hostAndScriptMs),
        estimatedEndToEndMs: round(hostAndScriptMs + llmRoundTrips * MODEL_STEP_LATENCY_MS),
      };
    } finally {
      await fixture.close();
    }
  }

  const noScript = await runMode("no-script");
  const skipOnly = await runMode("skip-only");
  const scriptWithOutput = await runMode("script-with-output");
  return {
    name: "Workload 2: Daily multi-source digest (10 runs, 100% active)",
    noScript,
    skipOnly,
    scriptWithOutput,
    gains: {
      tokensVsNoScriptPct: pctReduction(noScript.estimatedInputTokens, scriptWithOutput.estimatedInputTokens),
      tokensVsSkipOnlyPct: pctReduction(skipOnly.estimatedInputTokens, scriptWithOutput.estimatedInputTokens),
      latencyVsNoScriptPct: pctReduction(noScript.estimatedEndToEndMs, scriptWithOutput.estimatedEndToEndMs),
      latencyVsSkipOnlyPct: pctReduction(skipOnly.estimatedEndToEndMs, scriptWithOutput.estimatedEndToEndMs),
      roundTripsVsNoScriptPct: pctReduction(noScript.llmRoundTrips, scriptWithOutput.llmRoundTrips),
      roundTripsVsSkipOnlyPct: pctReduction(skipOnly.llmRoundTrips, scriptWithOutput.llmRoundTrips),
    },
  };
}

function benchParsingMicro() {
  const lines = Array.from({ length: 1_200 }, (_, i) => `log line ${i}: status=ok latency=${i % 50}ms`).join("\n");
  const skipPayload = `${lines}\n{"wakeAgent": false}\n`;
  const wakePayload = `${lines}\n{"wakeAgent": true}\n`;
  const iterations = 2_000;
  const rounds = 5;
  const legacySkipSamples: number[] = [];
  const newSkipSamples: number[] = [];
  const newWakeTruncateSamples: number[] = [];

  for (let r = 0; r < rounds; r += 1) {
    let start = performance.now();
    for (let i = 0; i < iterations; i += 1) assert.equal(legacySaysSkip(skipPayload), true);
    legacySkipSamples.push(performance.now() - start);

    start = performance.now();
    for (let i = 0; i < iterations; i += 1) assert.equal(parseCheckScriptStdout("bench.sh", skipPayload).kind, "skip");
    newSkipSamples.push(performance.now() - start);

    start = performance.now();
    for (let i = 0; i < 200; i += 1) {
      const parsed = parseCheckScriptStdout("bench.sh", wakePayload, redactSecrets, ROUTINE_CHECK_SCRIPT_PROMPT_CHARS);
      assert.equal(parsed.kind, "wake");
      assert.equal(parsed.truncated, true);
    }
    newWakeTruncateSamples.push(performance.now() - start);
  }

  const legacySkip = summarize(legacySkipSamples);
  const newSkip = summarize(newSkipSamples);
  const newWakeTruncate = summarize(newWakeTruncateSamples);
  return {
    payloadBytes: Buffer.byteLength(skipPayload),
    skipIterationsPerSample: iterations,
    legacySkipMs: legacySkip,
    newSkipMs: newSkip,
    skipSpeedupX: round(legacySkip.median / Math.max(0.001, newSkip.median)),
    wakeRedactAndTruncate200RunsMs: newWakeTruncate,
    boundCheckOutputLimitChars:
      boundCheckScriptOutput(wakePayload, ROUTINE_CHECK_SCRIPT_PROMPT_CHARS)?.output.length ?? 0,
  };
}

async function benchScriptRuntimeMicro() {
  const fixture = await openBenchFixture();
  try {
    const owner = fixture.store.list()[0];
    assert.ok(owner);
    await writeExecutable(fixture.workspacePath, "fast-skip.sh", "echo '{\"wakeAgent\": false}'");
    await writeExecutable(fixture.workspacePath, "fast-wake.sh", 'echo "3 new items ready"');
    await writeExecutable(
      fixture.workspacePath,
      "big-wake.sh",
      'i=0; while [ "$i" -lt 400 ]; do echo "row-$i: 0123456789abcdef0123456789abcdef"; i=$((i+1)); done',
    );
    const measure = async (checkScript: string, warmCount = 5) => {
      const runOnce = async () => {
        const start = performance.now();
        await runCauseEffect(
          runRoutineCheckScript({
            agent: owner,
            sharedRoot: fixture.store.sharedRoot,
            checkScript,
            routineId: "bench-routine",
            scheduledFor: "2026-12-29T16:00:00.000Z",
            redact: redactSecrets,
          }),
        );
        return performance.now() - start;
      };
      const coldMs = round(await runOnce());
      const samples: number[] = [];
      for (let i = 0; i < warmCount; i += 1) samples.push(await runOnce());
      return { coldMs, warmMs: summarize(samples) };
    };
    return {
      skipScriptMs: await measure("fast-skip.sh"),
      smallWakeScriptMs: await measure("fast-wake.sh"),
      largeWakeTruncatedScriptMs: await measure("big-wake.sh"),
    };
  } finally {
    await fixture.close();
  }
}

const prefixBytes = basePromptBytes();
const monitor = await benchMonitorWorkload(prefixBytes);
const digest = await benchDigestWorkload(prefixBytes);
const parsing = benchParsingMicro();
const runtime = await benchScriptRuntimeMicro();

const report = {
  generatedAt: new Date().toISOString(),
  platform: process.platform,
  assumptions: {
    realPrefixBytes: prefixBytes,
    bytesPerToken: BYTES_PER_TOKEN,
    modelStepLatencyMs: MODEL_STEP_LATENCY_MS,
  },
  workloads: { monitor, digest },
  micro: { parsing, runtime },
};

await mkdir(OUT, { recursive: true });
const reportPath = join(OUT, "report.json");
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(
  `${JSON.stringify({ report: reportPath, workloads: report.workloads, micro: report.micro }, null, 2)}\n`,
);
