import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type {
  WorkflowBranch,
  WorkflowEdge,
  WorkflowFields,
  WorkflowGraph,
  WorkflowNode,
  WorkflowStep,
} from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { WorkflowGitHubStore } from "../src/backend/workflows/workflow-github-store";
import { WorkflowRunStore } from "../src/backend/workflows/workflow-run-store";
import { WorkflowStore } from "../src/backend/workflows/workflow-store";
import { handleWorkflowTool } from "../src/backend/workflows/workflow-tools";
import { workflowScheduleDueAt } from "../src/backend/workflows/workflow-triggers";
import { createWorkflows, type WorkflowsHandle } from "../src/backend/workflows/workflows";

const OUT = resolve(import.meta.dirname, "../.openbot-build/workflow-run-from-branch-e2e");
const WAIT_MS = 5_000;
const REFUSAL = sourceText("error.workflow.branchNotTaken");

interface Report {
  checks: string[];
  passed: boolean;
  failure?: string;
}

const report: Report = { checks: [], passed: false };
const check = (name: string, ok: boolean, detail?: unknown) => {
  assert.ok(ok, `${name}${detail === undefined ? "" : `: ${JSON.stringify(detail)}`}`);
  report.checks.push(name);
};

const node = (id: string, kind: WorkflowNode["kind"], x: number, y: number, fields: WorkflowFields): WorkflowNode => ({
  id,
  kind,
  at: { x, y },
  fields,
});
const edge = (from: string, to: string, branch?: WorkflowBranch): WorkflowEdge => ({
  id: `${from}>${to}`,
  from,
  to,
  type: "text",
  ...(branch ? { branch } : {}),
});

const REPAIR_LOOP: WorkflowGraph = {
  nodes: [
    node("start", "trigger", 0, 0, { trigger: "manual" }),
    node("qa", "approval", 300, 0, { question: "QA?" }),
    node("build", "approval", 600, 0, { question: "Build?" }),
    node("audit", "approval", 900, 0, { question: "Audit?" }),
    node("gate", "condition", 1200, 0, { rule: "The audit found a problem." }),
    node("done", "output", 1500, 0, { target: "notify" }),
    node("repair", "approval", 1500, 300, { question: "Repair?" }),
  ],
  edges: [
    edge("start", "qa"),
    edge("qa", "build"),
    edge("build", "audit"),
    edge("audit", "gate"),
    edge("gate", "done", "no"),
    edge("gate", "repair", "yes"),
    edge("repair", "qa"),
  ],
  strokes: [],
};

const TWO_STEP_BRANCH: WorkflowGraph = {
  nodes: [
    node("start", "trigger", 0, 0, { trigger: "manual" }),
    node("gate", "condition", 300, 0, { rule: "The draft needs a fix." }),
    node("done", "output", 600, 0, { target: "notify" }),
    node("fix", "approval", 600, 300, { question: "Fix?" }),
    node("check", "approval", 900, 300, { question: "Check?" }),
  ],
  edges: [edge("start", "gate"), edge("gate", "done", "no"), edge("gate", "fix", "yes"), edge("fix", "check")],
  strokes: [],
};

const SKIP_WITH_LATER_STEP: WorkflowGraph = {
  nodes: [
    node("start", "trigger", 0, 0, { trigger: "manual" }),
    node("draft", "approval", 300, 0, { question: "Draft?" }),
    node("gate", "condition", 600, 0, { rule: "The draft needs a fix." }),
    node("fix", "approval", 900, 300, { question: "Fix?" }),
    node("publish", "approval", 1200, 0, { question: "Publish?" }),
  ],
  edges: [
    edge("start", "draft"),
    edge("draft", "gate"),
    edge("gate", "fix", "yes"),
    edge("fix", "publish"),
    edge("draft", "publish"),
  ],
  strokes: [],
};

const FORK_AND_JOIN: WorkflowGraph = {
  nodes: [
    node("start", "trigger", 0, 0, { trigger: "manual" }),
    node("gate", "condition", 300, 0, { rule: "The text needs a fix." }),
    node("fix", "approval", 600, 300, { question: "Fix?" }),
    node("publish", "approval", 900, 0, { question: "Publish?" }),
  ],
  edges: [edge("start", "gate"), edge("gate", "fix", "yes"), edge("gate", "publish", "no"), edge("fix", "publish")],
  strokes: [],
};

const PARALLEL_CHANGE: WorkflowGraph = {
  nodes: [
    node("start", "trigger", 0, 0, { trigger: "manual" }),
    node("gate", "condition", 300, 0, { rule: "The text needs a fix." }),
    node("fix", "approval", 600, 300, { question: "Fix?" }),
    node("notes", "prompt", 300, 600, { text: "Old notes" }),
    node("publish", "approval", 900, 0, { question: "Publish?" }),
  ],
  edges: [edge("start", "gate"), edge("gate", "fix", "yes"), edge("fix", "publish"), edge("notes", "publish")],
  strokes: [],
};

const TWO_TRIGGERS: WorkflowGraph = {
  nodes: [
    node("first", "trigger", 0, 0, { trigger: "manual" }),
    node("second", "trigger", 0, 300, { trigger: "manual" }),
    node("draft", "approval", 300, 0, { question: "Draft?" }),
    node("gate", "condition", 600, 0, { rule: "The draft needs a fix." }),
    node("fix", "approval", 900, 300, { question: "Fix?" }),
    node("publish", "approval", 1200, 0, { question: "Publish?" }),
  ],
  edges: [
    edge("first", "draft"),
    edge("second", "draft"),
    edge("draft", "gate"),
    edge("gate", "fix", "yes"),
    edge("fix", "publish"),
    edge("second", "publish"),
  ],
  strokes: [],
};

const OPTIONAL_RESEARCH: WorkflowGraph = {
  nodes: [
    node("start", "trigger", 0, 0, { trigger: "manual" }),
    node("brief", "approval", 300, 0, { question: "Brief?" }),
    node("gate", "condition", 600, 0, { rule: "The brief needs research." }),
    node("research", "approval", 900, 300, { question: "Research?" }),
    node("draft", "approval", 1200, 0, { question: "Draft?" }),
    node("publish", "approval", 1500, 0, { question: "Publish?" }),
  ],
  edges: [
    edge("start", "brief"),
    edge("brief", "gate"),
    edge("gate", "research", "yes"),
    edge("research", "draft"),
    edge("brief", "draft"),
    edge("draft", "publish"),
    edge("research", "publish"),
  ],
  strokes: [],
};

let conditionAnswer = "no";
const directory = await mkdtemp(join(tmpdir(), "openbot-workflow-run-from-branch-"));
const database = new OpenBotDatabase(directory);
let service: WorkflowsHandle | null = null;

async function open() {
  await Effect.runPromise(database.initialize());
  const workflows = await Effect.runPromise(
    createWorkflows({
      store: new WorkflowStore({ database, nextDueAt: workflowScheduleDueAt(() => "UTC") }),
      runs: new WorkflowRunStore({ database }),
      github: new WorkflowGitHubStore({ database }),
      githubApp: () => null,
      delivery: () => null,
      turnAnswer: () => null,
      sendHandoff: () => Effect.fail({ cause: new Error("No agent step runs in this test.") }),
      stopDelivery: () => Effect.void,
      generateText: () => Effect.succeed(conditionAnswer),
      notify: () => {},
      connectionOn: () => false,
      post: () => Effect.die(new Error("No post runs in this test.")),
      changed: () => {},
      rearm: () => {},
      timezone: () => "UTC",
    }),
  );
  service = workflows;
  return workflows;
}

async function close() {
  if (service) await Effect.runPromise(service.close()).catch(() => {});
  service = null;
  database.close();
}

async function waitingOrEnded(workflows: WorkflowsHandle, runId: string): Promise<WorkflowStep | null> {
  const deadline = Date.now() + WAIT_MS;
  for (;;) {
    const detail = await runCauseEffect(workflows.run(runId));
    const step = detail.steps.find((each) => each.status === "approval");
    if (step) return step;
    if (detail.run.status !== "running") return null;
    if (Date.now() > deadline) throw new Error("The run neither waits for a decision nor ends.");
    await new Promise((done) => setImmediate(done));
  }
}

async function approveUntilEnd(workflows: WorkflowsHandle, runId: string): Promise<string[]> {
  const approved: string[] = [];
  for (let step = await waitingOrEnded(workflows, runId); step; step = await waitingOrEnded(workflows, runId)) {
    approved.push(step.nodeId);
    await runCauseEffect(workflows.decide({ stepId: step.id, approved: true }));
  }
  return approved;
}

const stepsOf = async (workflows: WorkflowsHandle, runId: string) =>
  (await runCauseEffect(workflows.run(runId))).steps.map((each) => `${each.nodeId}:${each.status}`);
const runCount = async (workflows: WorkflowsHandle, workflowId: string) =>
  (await runCauseEffect(workflows.runs({ workflowId, limit: 50 }))).runs.length;
const failureText = (error: unknown) => (error instanceof Error ? error.message : JSON.stringify(error));

async function runTool(workflows: WorkflowsHandle, args: unknown, callKey: string) {
  const response = await runCauseEffect(
    handleWorkflowTool("run_workflow", args, workflows, "agent-builder", callKey, new Set<string>(), "UTC", () =>
      Effect.succeed(false),
    ),
  );
  assert.ok(response);
  const item = response.contentItems[0];
  assert.ok(item && item.type === "inputText");
  return { ok: response.success, text: item.text };
}

try {
  const workflows = await open();
  const created = await runCauseEffect(workflows.create({ title: "Repair loop" }));
  const workflowId = created.summary.id;
  const saved = await runCauseEffect(
    workflows.saveGraph({ workflowId, baseRevision: created.revision, graph: REPAIR_LOOP }),
  );
  check("the repair loop saves", saved.ok, saved);

  const full = (await runCauseEffect(workflows.startRun({ workflowId, requestId: "full-1" }))).run;
  const fullApproved = await approveUntilEnd(workflows, full.id);
  const fullSteps = await stepsOf(workflows, full.id);
  check(
    "a full run ends with the repair step skipped when the condition says no",
    fullApproved.join() === "qa,build,audit" && fullSteps.includes("repair:skipped"),
    { fullApproved, fullSteps },
  );

  const before = await runCount(workflows, workflowId);
  const refused = await runCauseEffect(
    workflows.startRun({ workflowId, requestId: "from-repair-1", fromNodeId: "repair" }),
  ).then(
    () => null,
    (error: unknown) => failureText(error),
  );
  check(
    "a run from the skipped repair step is refused with the reason and what to do",
    refused?.includes(REFUSAL) === true,
    refused,
  );
  check("the refused run is not stored", (await runCount(workflows, workflowId)) === before);

  const tool = await runTool(workflows, { workflowId, fromNodeId: "repair" }, "tool-from-repair");
  check(
    "run_workflow with fromNodeId of the skipped step gives the same refusal",
    !tool.ok && tool.text.includes(REFUSAL),
    tool,
  );
  check("the refused tool call stores no run", (await runCount(workflows, workflowId)) === before);

  const soloGate = await runCauseEffect(workflows.runStep({ workflowId, nodeId: "gate", requestId: "gate-alone-1" }));
  const soloDeadline = Date.now() + WAIT_MS;
  const soloDone = async () =>
    (await runCauseEffect(workflows.runs({ workflowId, limit: 50 }))).soloSteps.some(
      (step) => step.id === soloGate.id && step.status === "done",
    );
  while (!(await soloDone())) {
    if (Date.now() > soloDeadline) throw new Error("The condition did not answer alone.");
    await new Promise((done) => setImmediate(done));
  }
  const afterSolo = await runCauseEffect(
    workflows.startRun({ workflowId, requestId: "from-repair-after-solo", fromNodeId: "repair" }),
  ).then(
    () => null,
    (error: unknown) => failureText(error),
  );
  check(
    "after the condition ran alone with the same answer, a run from the repair step is still refused",
    afterSolo?.includes(REFUSAL) === true && (await runCount(workflows, workflowId)) === before,
    afterSolo,
  );

  conditionAnswer = "yes";
  const fromGate = (
    await runCauseEffect(workflows.startRun({ workflowId, requestId: "from-gate-1", fromNodeId: "gate" }))
  ).run;
  const repairWaits = await waitingOrEnded(workflows, fromGate.id);
  check(
    "a run from the condition asks the condition again and starts the repair step on its new answer",
    repairWaits?.nodeId === "repair",
    { step: repairWaits, steps: await stepsOf(workflows, fromGate.id) },
  );
  await runCauseEffect(workflows.stopRun(fromGate.id));

  const fromRepair = (
    await runCauseEffect(workflows.startRun({ workflowId, requestId: "from-repair-2", fromNodeId: "repair" }))
  ).run;
  const repairAgain = await waitingOrEnded(workflows, fromRepair.id);
  check(
    "a run from the repair step starts it at once when the last condition answer chose its branch",
    repairAgain?.nodeId === "repair" && !(await stepsOf(workflows, fromRepair.id)).includes("qa:approval"),
    { step: repairAgain, steps: await stepsOf(workflows, fromRepair.id) },
  );
  await runCauseEffect(workflows.stopRun(fromRepair.id));

  conditionAnswer = "no";
  const chain = await runCauseEffect(workflows.create({ title: "Two steps on a branch" }));
  const chainId = chain.summary.id;
  const chainSaved = await runCauseEffect(
    workflows.saveGraph({ workflowId: chainId, baseRevision: chain.revision, graph: TWO_STEP_BRANCH }),
  );
  check("the two-step branch saves", chainSaved.ok, chainSaved);
  const chainFull = (await runCauseEffect(workflows.startRun({ workflowId: chainId, requestId: "chain-1" }))).run;
  await approveUntilEnd(workflows, chainFull.id);
  const chainSteps = await stepsOf(workflows, chainFull.id);
  check(
    "a full run skips both steps on the branch that the condition did not take",
    chainSteps.includes("fix:skipped") && chainSteps.includes("check:skipped"),
    chainSteps,
  );
  const chainBefore = await runCount(workflows, chainId);
  const secondStep = await runCauseEffect(
    workflows.startRun({ workflowId: chainId, requestId: "from-check-1", fromNodeId: "check" }),
  ).then(
    () => null,
    (error: unknown) => failureText(error),
  );
  check(
    "a run from the second step on that branch is refused with the same reason, and no run is stored",
    secondStep?.includes(REFUSAL) === true && (await runCount(workflows, chainId)) === chainBefore,
    secondStep,
  );

  const later = await runCauseEffect(workflows.create({ title: "Skip with a later step" }));
  const laterId = later.summary.id;
  const laterSaved = await runCauseEffect(
    workflows.saveGraph({ workflowId: laterId, baseRevision: later.revision, graph: SKIP_WITH_LATER_STEP }),
  );
  check("the graph with a later step saves", laterSaved.ok, laterSaved);
  const laterFull = (await runCauseEffect(workflows.startRun({ workflowId: laterId, requestId: "later-1" }))).run;
  const laterApproved = await approveUntilEnd(workflows, laterFull.id);
  check(
    "a full run skips the fix step and still runs the later step that also reads the draft",
    laterApproved.join() === "draft,publish" && (await stepsOf(workflows, laterFull.id)).includes("fix:skipped"),
    { laterApproved, steps: await stepsOf(workflows, laterFull.id) },
  );
  const laterBefore = await runCount(workflows, laterId);
  const fromFix = await runCauseEffect(
    workflows.startRun({ workflowId: laterId, requestId: "from-fix-1", fromNodeId: "fix" }),
  ).then(
    () => null,
    (error: unknown) => failureText(error),
  );
  check(
    "a run from the skipped fix step is refused also when a later step would run again, and no run is stored",
    fromFix?.includes(REFUSAL) === true && (await runCount(workflows, laterId)) === laterBefore,
    fromFix,
  );

  const fork = await runCauseEffect(workflows.create({ title: "Fork and join" }));
  const forkId = fork.summary.id;
  const forkSaved = await runCauseEffect(
    workflows.saveGraph({ workflowId: forkId, baseRevision: fork.revision, graph: FORK_AND_JOIN }),
  );
  check("the fork-and-join graph saves", forkSaved.ok, forkSaved);
  const forkFull = (await runCauseEffect(workflows.startRun({ workflowId: forkId, requestId: "fork-1" }))).run;
  const forkApproved = await approveUntilEnd(workflows, forkFull.id);
  check(
    "a full run of the fork takes the no branch to publish and skips the fix step",
    forkApproved.join() === "publish" && (await stepsOf(workflows, forkFull.id)).includes("fix:skipped"),
    { forkApproved, steps: await stepsOf(workflows, forkFull.id) },
  );
  const forkBefore = await runCount(workflows, forkId);
  const fromForkFix = await runCauseEffect(
    workflows.startRun({ workflowId: forkId, requestId: "fork-from-fix-1", fromNodeId: "fix" }),
  ).then(
    () => null,
    (error: unknown) => failureText(error),
  );
  check(
    "a run from the skipped fix step of the fork is refused, so publish does not run again",
    fromForkFix?.includes(REFUSAL) === true && (await runCount(workflows, forkId)) === forkBefore,
    fromForkFix,
  );

  const forkDetail = await runCauseEffect(workflows.get(forkId));
  const changedRule = await runCauseEffect(
    workflows.saveGraph({
      workflowId: forkId,
      baseRevision: forkDetail.revision,
      graph: {
        ...forkDetail.graph,
        nodes: forkDetail.graph.nodes.map((each) =>
          each.id === "gate" ? { ...each, fields: { ...each.fields, rule: "The text has a typo." } } : each,
        ),
      },
    }),
  );
  check("the changed condition rule saves", changedRule.ok, changedRule);
  conditionAnswer = "yes";
  const askedAgain = (
    await runCauseEffect(workflows.startRun({ workflowId: forkId, requestId: "fork-from-fix-2", fromNodeId: "fix" }))
  ).run;
  const fixWaits = await waitingOrEnded(workflows, askedAgain.id);
  check(
    "after the condition rule changed, a run from the fix step starts, asks the condition again and runs the fix step",
    fixWaits?.nodeId === "fix",
    { step: fixWaits, steps: await stepsOf(workflows, askedAgain.id) },
  );
  await runCauseEffect(workflows.stopRun(askedAgain.id));

  conditionAnswer = "no";
  const parallel = await runCauseEffect(workflows.create({ title: "Change on another branch" }));
  const parallelId = parallel.summary.id;
  const parallelSaved = await runCauseEffect(
    workflows.saveGraph({ workflowId: parallelId, baseRevision: parallel.revision, graph: PARALLEL_CHANGE }),
  );
  check("the graph with a second input to publish saves", parallelSaved.ok, parallelSaved);
  const parallelFull = (await runCauseEffect(workflows.startRun({ workflowId: parallelId, requestId: "parallel-1" })))
    .run;
  const parallelApproved = await approveUntilEnd(workflows, parallelFull.id);
  check(
    "a full run skips the fix step and runs publish on the notes",
    parallelApproved.join() === "publish" && (await stepsOf(workflows, parallelFull.id)).includes("fix:skipped"),
    { parallelApproved, steps: await stepsOf(workflows, parallelFull.id) },
  );
  const parallelDetail = await runCauseEffect(workflows.get(parallelId));
  const changedNotes = await runCauseEffect(
    workflows.saveGraph({
      workflowId: parallelId,
      baseRevision: parallelDetail.revision,
      graph: {
        ...parallelDetail.graph,
        nodes: parallelDetail.graph.nodes.map((each) =>
          each.id === "notes" ? { ...each, fields: { ...each.fields, text: "New notes" } } : each,
        ),
      },
    }),
  );
  check("the changed notes save", changedNotes.ok, changedNotes);
  const parallelBefore = await runCount(workflows, parallelId);
  const fromParallelFix = await runCauseEffect(
    workflows.startRun({ workflowId: parallelId, requestId: "parallel-from-fix-1", fromNodeId: "fix" }),
  ).then(
    () => null,
    (error: unknown) => failureText(error),
  );
  check(
    "a run from the skipped fix step is refused also when changed notes on another branch would run first",
    fromParallelFix?.includes(REFUSAL) === true && (await runCount(workflows, parallelId)) === parallelBefore,
    fromParallelFix,
  );

  const triggers = await runCauseEffect(workflows.create({ title: "Two triggers" }));
  const triggersId = triggers.summary.id;
  const triggersSaved = await runCauseEffect(
    workflows.saveGraph({ workflowId: triggersId, baseRevision: triggers.revision, graph: TWO_TRIGGERS }),
  );
  check("the graph with two triggers saves", triggersSaved.ok, triggersSaved);
  const fromFirst = (
    await runCauseEffect(workflows.startRun({ workflowId: triggersId, requestId: "triggers-1", fromNodeId: "first" }))
  ).run;
  await approveUntilEnd(workflows, fromFirst.id);
  check(
    "a run from the first trigger skips the fix step when the condition says no",
    (await stepsOf(workflows, fromFirst.id)).includes("fix:skipped"),
    await stepsOf(workflows, fromFirst.id),
  );
  const triggersBefore = await runCount(workflows, triggersId);
  const fromTriggersFix = await runCauseEffect(
    workflows.startRun({ workflowId: triggersId, requestId: "triggers-from-fix-1", fromNodeId: "fix" }),
  ).then(
    () => null,
    (error: unknown) => failureText(error),
  );
  check(
    "a run from the skipped fix step is refused when the unused second trigger reaches it only through a reused step",
    fromTriggersFix?.includes(REFUSAL) === true && (await runCount(workflows, triggersId)) === triggersBefore,
    fromTriggersFix,
  );

  const optional = await runCauseEffect(workflows.create({ title: "Optional research" }));
  const optionalId = optional.summary.id;
  const optionalSaved = await runCauseEffect(
    workflows.saveGraph({ workflowId: optionalId, baseRevision: optional.revision, graph: OPTIONAL_RESEARCH }),
  );
  check("the graph with optional research saves", optionalSaved.ok, optionalSaved);
  const optionalFull = (await runCauseEffect(workflows.startRun({ workflowId: optionalId, requestId: "optional-1" })))
    .run;
  const optionalApproved = await approveUntilEnd(workflows, optionalFull.id);
  check(
    "a full run skips the optional research and runs draft and publish",
    optionalApproved.join() === "brief,draft,publish" &&
      (await stepsOf(workflows, optionalFull.id)).includes("research:skipped"),
    { optionalApproved, steps: await stepsOf(workflows, optionalFull.id) },
  );
  const fromPublish = await runCauseEffect(
    workflows.startRun({ workflowId: optionalId, requestId: "optional-from-publish-1", fromNodeId: "publish" }),
  ).then(
    (detail) => ({ refused: null, runId: detail.run.id }),
    (error: unknown) => ({ refused: failureText(error), runId: null }),
  );
  const publishApproved = fromPublish.runId ? await approveUntilEnd(workflows, fromPublish.runId) : [];
  check(
    "a run from publish, which ran in the last run, is not refused and runs publish again",
    fromPublish.refused === null && publishApproved.includes("publish"),
    { fromPublish, publishApproved },
  );

  report.passed = true;
} catch (error) {
  report.failure = error instanceof Error ? (error.stack ?? error.message) : String(error);
} finally {
  await close();
  await rm(directory, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${report.passed ? "passed" : "FAILED"}: ${report.checks.length} checks; ${OUT}/report.json\n`);
  if (report.failure) process.stderr.write(`${report.failure}\n`);
  process.exitCode = report.passed ? 0 : 1;
}
