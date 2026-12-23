import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { AGENT_PROVIDERS, latestTurnAnswer, type WorkflowStep } from "@openbot/contracts/ipc";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { WORK_STILL_RUNS_MARKER } from "../src/backend/agent/developer-instructions";
import type { AgentBrowserHost } from "../src/backend/agent/turn-lifecycle";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { WorkflowGitHubStore } from "../src/backend/workflows/workflow-github-store";
import { WorkflowRunStore } from "../src/backend/workflows/workflow-run-store";
import { WorkflowStore } from "../src/backend/workflows/workflow-store";
import { workflowScheduleDueAt } from "../src/backend/workflows/workflow-triggers";
import { createWorkflows, type WorkflowsHandle } from "../src/backend/workflows/workflows";
import { installFakeAgent, readJsonl } from "./provider-fakes/host";

const out = resolve(import.meta.dirname, "../.openbot-build/antigravity-workflow-e2e");
const root = await mkdtemp(join(tmpdir(), "openbot-workflow-"));
const home = join(root, "home");
const userData = join(root, "user-data");
const fake = join(root, "antigravity", "1.5.4", "bin", "antigravity");
const log = join(root, "events.jsonl");
await mkdir(home);
process.env.HOME = home;
process.env.GEMINI_HOME = join(home, ".gemini");
process.env.OPENBOT_ANTIGRAVITY_PATH = fake;
await installFakeAgent(fake, "antigravity-workflow", { FAKE_LOG: log, FAKE_FINISH_DIR: root });

const { AgentService } = await import("../src/backend/agent-service");
const { AgentStore } = await import("../src/backend/agent-store");
const { MailboxStore } = await import("../src/backend/mailbox-store");
const { OpenBotDatabase } = await import("../src/backend/openbot-database");

const unused = () => Effect.die(new Error("Not used by this check."));
const browser: AgentBrowserHost = {
  listTabs: () => [],
  toolCanUseTab: () => false,
  beginTakeover: unused,
  endTakeover: () => {},
  resolveUploadTarget: unused,
  handleDynamicTool: unused,
  userControlTabFor: () => null,
  awaitUserControlRelease: unused,
  onChanged: () => () => {},
  onControlChanged: () => () => {},
  onDocumentChanged: () => () => {},
  clearControls: () => {},
  endControl: () => {},
  close: () => Effect.void,
  clearAgentSession: () => Effect.void,
  shareTab: () => undefined,
  unshareThread: () => undefined,
  agentTab: () => null,
};

const database = new OpenBotDatabase(userData);
const store = new AgentStore(userData, home, database);
const mailbox = new MailboxStore(userData, store.sharedRoot, database);
const agents = new AgentService({
  store,
  mailbox,
  browser,
  preferredProvider: "antigravity",
  offProviders: AGENT_PROVIDERS.filter((provider) => provider !== "antigravity"),
});
const report: { passed: boolean; steps: Record<string, Pick<WorkflowStep, "status" | "output" | "error">> } = {
  passed: false,
  steps: {},
};
const wakesTwice = new Set(["early", "again", "parts", "after"]);
const events = () => readJsonl<{ event: string; task: string; ready?: boolean }>(log);
let service: WorkflowsHandle | undefined;

async function waitFor(label: string, ready: () => Promise<boolean>) {
  const end = Date.now() + 20_000;
  while (!(await ready())) {
    if (Date.now() > end) throw new Error(`Timed out waiting for ${label}`);
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

try {
  await runCauseEffect(agents.initialize());
  const agent = await runCauseEffect(
    agents.createAgent({
      name: "Workflow check",
      description: "Check delayed text",
      avatarSeed: "workflow",
      avatarHue: null,
      provider: "antigravity",
      model: "gemini-flash",
      initialMessage: "Ready",
    }),
  );
  await waitFor("initial reply", async () =>
    agents.listQueue(agent.id).deliveries.every((d) => !["queued", "starting", "running"].includes(d.status)),
  );
  const runs = new WorkflowRunStore({ database });
  const workflows = await Effect.runPromise(
    createWorkflows({
      store: new WorkflowStore({ database, nextDueAt: workflowScheduleDueAt(() => "UTC") }),
      runs,
      github: new WorkflowGitHubStore({ database }),
      githubApp: () => null,
      delivery: (id) => mailbox.getDelivery(id)?.delivery ?? null,
      turnAnswer: (id, turn) => latestTurnAnswer(database.readTurnAssistantMessages(id, turn), turn)?.text ?? null,
      sendHandoff: (input) => agents.enqueueRoutineHandoff(input),
      stopDelivery: (id, key) => {
        const turn = mailbox.getDelivery(key)?.delivery.turnId;
        return turn ? agents.interrupt(id, turn) : agents.cancelQueuedMessage(id, key);
      },
      generateText: unused,
      notify: () => {},
      connectionOn: () => false,
      post: unused,
      changed: () => {},
      rearm: () => {},
      timezone: () => "UTC",
    }),
  );
  service = workflows;
  async function check(task: string, wait: boolean) {
    const created = await runCauseEffect(workflows.create({ title: task }));
    const workflowId = created.summary.id;
    const saved = await runCauseEffect(
      workflows.saveGraph({
        workflowId,
        baseRevision: created.revision,
        graph: {
          nodes: [
            {
              id: "agent",
              kind: "agent",
              at: { x: 0, y: 0 },
              fields: { agentId: agent.id, task: `check-workflow-${task}` },
            },
          ],
          edges: [],
          strokes: [],
        },
      }),
    );
    assert.ok(saved.ok);
    const { run } = await runCauseEffect(workflows.startRun({ workflowId, requestId: crypto.randomUUID() }));
    const step = () => runs.steps(run.id).find((s) => s.nodeId === "agent");
    if (wait) {
      await waitFor(`${task} to wait`, async () => {
        await runCauseEffect(workflows.sweep());
        const current = step();
        if (current && current.status !== "running")
          throw new Error(JSON.stringify({ status: current.status, error: current.error, output: current.output }));
        return (await events()).some((e) => e.task === task && e.event === "list" && !e.ready);
      });
      const parent = step()?.turnId;
      assert.ok(parent);
      if (wakesTwice.has(task)) {
        await writeFile(join(root, `${task}-changed`), "changed");
        await waitFor("the first wake", async () =>
          (await events()).some((e) => e.task === task && e.event === "wake"),
        );
        await runCauseEffect(workflows.sweep());
        assert.equal(step()?.status, "running");
      }
      if (task === "marker") {
        await writeFile(join(root, "marker-changed"), "changed");
        await waitFor("the step to wait again", async () => {
          const calls = (await events()).filter((e) => e.task === task).map((e) => e.event);
          return calls.includes("reply") && calls.lastIndexOf("list") > calls.indexOf("reply");
        });
        await runCauseEffect(workflows.sweep());
        assert.equal(step()?.status, "running");
      }
      const now = Date.now;
      try {
        if (task === "stop") await runCauseEffect(workflows.stopRun(run.id));
        else if (task === "timeout") Date.now = () => now() + 31 * 60_000;
        else if (task === "inside") Date.now = () => now() + 3 * 60_000;
        else await writeFile(join(root, task), "ready");
        await waitFor(`${task} to end`, async () => {
          await runCauseEffect(workflows.sweep());
          return step()?.status !== "running";
        });
      } finally {
        Date.now = now;
      }
      assert.equal(step()?.turnId, parent);
      assert.ok(!JSON.stringify(database.readTurnAssistantMessages(agent.id, parent)).includes(WORK_STILL_RUNS_MARKER));
    } else {
      await waitFor(`${task} to finish`, async () => {
        await runCauseEffect(workflows.sweep());
        return step()?.status === "done";
      });
    }
    const result = step();
    assert.ok(result);
    report.steps[task] = { status: result.status, output: result.output, error: result.error };
    const failed = ["silent", "pair", "inside", "timeout"].includes(task);
    assert.equal(result.status, task === "stop" ? "stopped" : failed ? "failed" : "done");
    if (failed) assert.equal(result.error, sourceText("error.workflow.backgroundNoText"));
    if (result.status === "done")
      assert.equal(result.output, wait ? "Image ready" : task === "answered" ? "Immediate" : "");
    const calls = (await events()).filter((e) => e.task === task);
    assert.equal(calls.filter((e) => e.event === "start").length, 1);
    const expectsPrompt = ["delayed", "echo", "silent", "pair", "inside", "blank", "whole", "marker"].includes(task);
    assert.equal(calls.filter((e) => e.event === "wake").length, wakesTwice.has(task) ? 2 : expectsPrompt ? 1 : 0);
  }
  await check("delayed", true);
  await check("echo", true);
  await check("direct", true);
  await check("early", true);
  await check("blank", true);
  await check("stop", true);
  await check("silent", true);
  await check("pair", true);
  await check("again", true);
  await check("parts", true);
  await check("after", true);
  await check("whole", true);
  await check("marker", true);
  await check("inside", true);
  await check("empty", false);
  await check("quiet", false);
  await check("answered", false);
  await check("timer", false);
  await check("timeout", true);
  report.passed = true;
} finally {
  await mkdir(out, { recursive: true });
  await writeFile(join(out, "report.json"), JSON.stringify(report, null, 2));
  if (service) await Effect.runPromise(service.close());
  await runCauseEffect(agents.stop());
  database.close();
  await rm(root, { recursive: true, force: true });
}
