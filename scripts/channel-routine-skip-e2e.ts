import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { IncomingMessage, ServerResponse } from "node:http";
import { Socket } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import {
  type AgentSummary,
  CHANNEL_CHATS_CAPABILITY,
  type ChannelTask,
  decodeChannelPage,
} from "@openbot/contracts/ipc";
import { CHANNEL_ROUTES, channelResponse } from "@openbot/contracts/team-protocol/channels-v1";
import { Effect } from "effect";
import { ChannelImages } from "../src/backend/channel-images";
import { ChannelRoutineScheduler } from "../src/backend/channel-routine-scheduler";
import { ChannelService } from "../src/backend/channel-service";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { MailboxStore } from "../src/backend/mailbox-store";
import { OpenBotDatabase } from "../src/backend/openbot-database";
import { routeChannels, visiblePeerChannels } from "../src/main/team-api/route-channels";

const output = resolve(import.meta.dirname, "../.openbot-build/channel-routine-skip-e2e");
const directory = await mkdtemp(join(tmpdir(), "openbot-skip-"));
const database = new OpenBotDatabase(directory);
const agents = ["lead", "limited", "other", "worker", "helper"].map(
  (id): AgentSummary => ({
    id,
    name: id,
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
    avatarSeed: id,
    avatarHue: null,
    avatarUrl: null,
  }),
);
const channelId = randomUUID();
const errors: unknown[] = [];
const checks: string[] = [];
let limited = true;
let leadLimited = false;
const channels = new ChannelService(
  database,
  new MailboxStore(directory, join(directory, "shared"), database),
  new ChannelImages(join(directory, "images")),
  {
    agents: () => agents,
    generate: () => Effect.succeed(JSON.stringify({ agentId: "m1" })),
    schedule: () => {},
    interrupt: () => Effect.void,
    busy: (id) => id === "limited" && !limited,
    usageLimited: (id) => (id === "limited" && limited) || (id === "lead" && leadLimited),
    skipAtLimit: (task) => routines.skipAtLimit(task.channelId, task.requestMessageId),
    cancelledRoutine: (task) => routines.cancelledRun(task.channelId, task.requestMessageId),
    changed: (id) => routines.reconcile(id),
    error: (error) => errors.push(error),
  },
);
const routines: ChannelRoutineScheduler = new ChannelRoutineScheduler({
  channels,
  hooks: {
    changed: () => {},
    emitError: (_, error) => errors.push(error),
    excludedChannels: () => new Set(),
    usageLimited: () => false,
    forkRun: () => {
      throw new Error("Unexpected background run");
    },
  },
});

const tasks = () => channels.store.tasks(channelId);
const assignments = () => channels.store.assignments(channelId);
async function readChannel() {
  const request = new IncomingMessage(new Socket());
  request.method = "POST";
  request.url = CHANNEL_ROUTES.read;
  request.push(Buffer.from(JSON.stringify({ channelId })));
  request.push(null);
  const unused = (): never => {
    throw new Error("Unexpected channel operation");
  };
  let page: unknown;
  await routeChannels(
    {
      request,
      response: new ServerResponse(request),
      method: request.method,
      url: new URL(request.url, "https://host.test"),
      protocol: 9,
      capabilities: new Set([CHANNEL_CHATS_CAPABILITY]),
      member: {
        id: "member",
        username: "owner",
        email: null,
        name: "Owner",
        role: "owner",
        createdAt: new Date().toISOString(),
        disabled: false,
      },
      token: "test",
      sessionId: "session",
      sessionExpiresAt: new Date(Date.now() + 60_000).toISOString(),
      fromChrome: false,
      sentMessage: unused,
      agentLevel: () => "manage",
      empty: unused,
      json(status, body) {
        assert.equal(status, 200);
        page = channelResponse(CHANNEL_ROUTES.read, status, body);
        return "handled";
      },
    },
    channels,
    {
      listChannelMemories: unused,
      createChannelMemory: unused,
      updateChannelMemory: unused,
      deleteChannelMemory: unused,
      clearChannelMemories: unused,
      listChannelRoutines: unused,
      createChannelRoutine: unused,
      updateChannelRoutine: unused,
      deleteChannelRoutine: unused,
      testChannelRoutine: unused,
      listChannelRoutineRuns: unused,
    },
  );
  return decodeChannelPage(page);
}
async function until<T>(read: () => T | undefined) {
  const end = Date.now() + 5000;
  for (;;) {
    if (errors.length) throw errors[0];
    const value = read();
    if (value !== undefined) return value;
    assert(Date.now() < end, JSON.stringify(tasks().map((t) => [t.ownerAgentId, t.state])));
    await new Promise((done) => setImmediate(done));
  }
}
async function start(agentId: string) {
  const assignment = await until(() =>
    assignments().find((item) => item.agentId === agentId && item.state === "starting" && item.deliveryId),
  );
  assert(assignment.deliveryId);
  const turnId = randomUUID();
  await runCauseEffect(channels.accepted(assignment.deliveryId, randomUUID(), turnId));
  const threadId = channels.store.context(channelId, agentId).threadId;
  return {
    turnId,
    deliveryId: assignment.deliveryId,
    async finish(status: "completed" | "failed" = "completed", state = status) {
      assert(channels.event({ type: "turn-completed", agentId, threadId, turnId, status }));
      await until(() => assignments().find((item) => item.id === assignment.id && item.state === state));
    },
  };
}
try {
  await Effect.runPromise(database.initialize());
  channels.store.update(
    channels.store.create(channelId, {
      name: "Team",
      title: "",
      instructions: "",
      members: agents.map((agent) => ({ agentId: agent.id })),
      leadAgentId: "lead",
    }),
  );
  const createRoutine = () =>
    routines.create({
      channelId,
      name: "Daily",
      instruction: "Collect results",
      active: true,
      timezone: "UTC",
      schedule: { kind: "daily", time: "09:00" },
      limitPolicy: "skip",
    });
  const routine = createRoutine();
  async function begin() {
    const next = routines.nextDueAt();
    assert(next);
    await runCauseEffect(routines.processDue(new Date(next)));
    const lead = await start("lead");
    const parent = tasks().find((t) => t.state === "running" && t.ownerAgentId === "lead");
    assert(parent);
    const assign = async (
      recipientAgentId: string,
      agentId = "lead",
      turnId = lead.turnId,
      dependencies: string[] = [],
    ) => {
      const result = await runCauseEffect(
        channels.tool(channelId, agentId, turnId, randomUUID(), "channel_assign", {
          recipientAgentId,
          task: "Check status",
          expectedResult: "Status",
          sourceMessageIds: [parent.requestMessageId],
          dependencies,
        }),
      );
      assert(result && typeof result === "object" && "accepted" in result && result.accepted, JSON.stringify(result));
    };
    return { parent, lead, assign };
  }
  const first = await begin();
  await first.assign("limited");
  const child = await until(() => tasks().find((t) => t.parentTaskId === first.parent.id && t.state === "cancelled"));
  assert.equal(assignments().length, 1);
  assert.equal(routines.listRuns({ channelId, routineId: routine.id }, true)[0]?.status, "cancelled");
  await first.lead.finish();
  const page = await readChannel();
  assert.deepEqual(
    page.tasks.map((t) => t.state),
    ["cancelled", "cancelled"],
  );
  assert.equal(visiblePeerChannels(channels, { id: "member", role: "owner" }, new Set())[0]?.openTasks, 0);
  assert.equal(assignments().length, 1);
  checks.push("Team API shows a cancelled run without a second turn");

  const stale = { ...first.parent, dependencies: [child.id], state: "waiting" as const };
  const save = (...changes: ChannelTask[]) => channels.store.update(channels.store.get(channelId), { tasks: changes });
  save(stale);
  await runCauseEffect(channels.recover());
  const repaired = tasks()[0];
  assert.equal(repaired?.state, "cancelled");
  await runCauseEffect(channels.recover());
  assert.deepEqual(tasks()[0], repaired);
  save({ ...stale, revision: stale.revision + 1 });
  await runCauseEffect(channels.recover());
  assert.equal(tasks()[0]?.state, "waiting");
  assert(repaired);
  const retry = { attempt: 1, limit: 3, at: Date.now() + 60_000 };
  save({ ...stale, retry });
  await runCauseEffect(channels.recover());
  assert.deepEqual(tasks()[0]?.retry, retry);
  for (const state of ["paused", "failed"] as const) {
    save(stale, { ...child, state });
    await runCauseEffect(channels.recover());
    assert.equal(tasks()[0]?.state, "waiting");
  }
  save(repaired, child);
  checks.push("Recovery is repeatable and preserves a newer revision, scheduled retries and stopped work");

  const mixed = await begin();
  await mixed.assign("other");
  const other = await start("other");
  await mixed.assign("limited");
  await until(() => tasks().find((t) => t.parentTaskId === mixed.parent.id && t.state === "cancelled"));
  await mixed.lead.finish();
  assert.equal(channels.store.task(channelId, mixed.parent.id)?.state, "waiting");
  await other.finish();
  const final = await start("lead");
  await final.finish();
  assert.equal(channels.store.task(channelId, mixed.parent.id)?.state, "completed");
  assert.equal(assignments().length, 4);
  checks.push("A live sibling returns its result once");

  const nested = await begin();
  await nested.assign("other");
  const branch = await start("other");
  await nested.lead.finish();
  await nested.assign("limited", "other", branch.turnId);
  const branchTasks = () => tasks().filter((t) => t.rootTaskId === nested.parent.id);
  await until(() => branchTasks().find((t) => t.state === "cancelled"));
  await branch.finish();
  assert.deepEqual(
    branchTasks().map((t) => t.state),
    ["cancelled", "cancelled", "cancelled"],
  );
  assert.equal(assignments().length, 6);
  checks.push("Cancellation reaches the waiting root without restarting it");

  limited = false;
  const delayed = await begin();
  await delayed.assign("limited");
  await delayed.lead.finish();
  const rootState = () => channels.store.task(channelId, delayed.parent.id)?.state;
  assert.equal(rootState(), "waiting");
  limited = true;
  await runCauseEffect(channels.wake(channelId));
  await until(() => (rootState() === "cancelled" ? true : undefined));
  assert.equal(assignments().length, 7);
  checks.push("A skip after the lead finishes clears the wait");

  const acted = await begin();
  await acted.assign("other");
  const actedChild = await start("other");
  await acted.lead.finish();
  assert.equal(await runCauseEffect(channels.requeueForLimit(actedChild.deliveryId, true)), false);
  await actedChild.finish("failed");
  assert.deepEqual(
    tasks()
      .filter((task) => task.rootTaskId === acted.parent.id)
      .map((task) => task.state),
    ["cancelled", "cancelled"],
  );
  checks.push("A skip after the subtask acted clears the wait");

  const answered = await begin();
  await answered.assign("other");
  const answeredChild = await start("other");
  await answered.lead.finish();
  await runCauseEffect(
    channels.tool(channelId, "other", answeredChild.turnId, randomUUID(), "channel_result", {
      text: "The status is good.",
    }),
  );
  assert.equal(await runCauseEffect(channels.requeueForLimit(answeredChild.deliveryId, true)), false);
  await answeredChild.finish("failed", "completed");
  assert.equal(
    tasks().find((task) => task.parentTaskId === answered.parent.id)?.state,
    "completed",
    "A skip discarded a posted result.",
  );
  await (await start("lead")).finish();
  assert.equal(channels.store.task(channelId, answered.parent.id)?.state, "completed");
  checks.push("A skip keeps a result that the subtask already posted");

  const treeOf = (parent: ChannelTask) => tasks().filter((task) => task.rootTaskId === parent.id);
  const statesOf = (parent: ChannelTask) => treeOf(parent).map((task) => [task.ownerAgentId, task.state]);
  const skippedChild = (parent: ChannelTask) =>
    until(() => treeOf(parent).find((task) => task.ownerAgentId === "limited" && task.state === "cancelled"));
  const wake = async () => {
    await runCauseEffect(channels.wake(channelId));
    for (let turn = 0; turn < 50; turn++) await new Promise((done) => setImmediate(done));
  };

  const oldParents: ChannelTask[] = [];
  for (const order of ["before", "after"] as const) {
    limited = order === "before";
    const late = await begin();
    await late.assign("other");
    const sibling = await start("other");
    await late.assign("limited");
    if (order === "after") {
      await late.lead.finish();
      limited = true;
      await wake();
    }
    await skippedChild(late.parent);
    if (order === "before") await late.lead.finish();
    const oldParent = channels.store.task(channelId, late.parent.id);
    assert.equal(oldParent?.state, "waiting");
    oldParents.push(oldParent);
    leadLimited = true;
    await sibling.finish();
    await until(() => (channels.store.task(channelId, late.parent.id)?.state === "cancelled" ? true : undefined));
    const before = assignments().length;
    leadLimited = false;
    await wake();
    assert.equal(assignments().length, before, "A skipped run started again after the limit reset.");
  }
  checks.push("A lead that is also at its limit does not run late");

  save(...oldParents);
  const turnsBefore = assignments().length;
  await runCauseEffect(channels.recover());
  await wake();
  assert.equal(assignments().length, turnsBefore, "Recovery started a turn for an old skipped run.");
  for (const { id } of oldParents) assert.equal(channels.store.task(channelId, id)?.state, "cancelled");
  checks.push("Recovery closes old skipped runs with a finished subtask and starts no turn");

  const both = await begin();
  await both.assign("limited");
  const skipped = await skippedChild(both.parent);
  await both.assign("limited");
  await both.assign("other", "lead", both.lead.turnId, [skipped.id]);
  await both.lead.finish();
  await wake();
  limited = false;
  await wake();
  await runCauseEffect(channels.recover());
  assert.deepEqual(statesOf(both.parent), [
    ["lead", "cancelled"],
    ["limited", "cancelled"],
    ["limited", "cancelled"],
    ["other", "cancelled"],
  ]);
  limited = true;
  checks.push("A second limited subtask and a subtask that depends on the skipped one are also skipped");

  const dependent = await begin();
  await dependent.assign("limited");
  const blocker = await skippedChild(dependent.parent);
  await dependent.assign("other", "lead", dependent.lead.turnId, [blocker.id]);
  await dependent.lead.finish();
  assert.deepEqual(statesOf(dependent.parent), [
    ["lead", "cancelled"],
    ["limited", "cancelled"],
    ["other", "cancelled"],
  ]);
  checks.push("A subtask that depends only on skipped work does not wait forever");

  const overlap = await begin();
  await overlap.assign("other");
  const ending = await start("other");
  await overlap.assign("worker");
  await overlap.lead.finish();
  const quick = await start("worker");
  assert.equal(await runCauseEffect(channels.requeueForLimit(ending.deliveryId, true)), false);
  await quick.finish();
  const summary = await start("lead");
  await ending.finish("failed");
  await summary.finish();
  assert.deepEqual(statesOf(overlap.parent), [
    ["lead", "completed"],
    ["other", "cancelled"],
    ["worker", "completed"],
  ]);
  checks.push("A sibling that ends while the skipped turn ends still returns its result");

  const resumed = await begin();
  await resumed.assign("limited");
  await skippedChild(resumed.parent);
  await resumed.lead.finish("failed");
  assert.equal(channels.store.task(channelId, resumed.parent.id)?.state, "failed");
  await runCauseEffect(
    channels.command(
      { type: "resume", operationId: randomUUID(), channelId, taskId: resumed.parent.id, recipientAgentId: null },
      { id: "member", name: "Owner" },
    ),
  );
  const again = await start("lead");
  await runCauseEffect(
    channels.tool(channelId, "lead", again.turnId, randomUUID(), "channel_result", { text: "The status is good." }),
  );
  await again.finish();
  assert.equal(channels.store.task(channelId, resumed.parent.id)?.state, "completed");
  checks.push("A person can continue a failed lead whose subtask was skipped");

  channels.store.update({ ...channels.store.get(channelId), parallelLimit: 3 });
  for (const ending of ["finish", "limit", "continue", "wait", "backup", "recover"] as const) {
    channels.store.update({
      ...channels.store.get(channelId),
      retryRule: ending === "backup" ? "backup" : "wait",
    });
    const tree = await begin();
    await tree.assign("other");
    const middle = await start("other");
    await tree.lead.finish();
    await tree.assign("worker", "other", middle.turnId);
    const worker = await start("worker");
    await tree.assign("helper", "worker", worker.turnId);
    const helper = await start("helper");
    const treeTasks = () => tasks().filter((task) => task.rootTaskId === tree.parent.id);
    const owned = (agentId: string) => treeTasks().find((task) => task.ownerAgentId === agentId);
    assert(await runCauseEffect(channels.requeueForLimit(middle.deliveryId)));
    assert.equal(owned("lead")?.state, "cancelled");
    assert.equal(owned("worker")?.state, "running", "A live turn must continue after its root is cancelled.");
    if (ending === "limit") await runCauseEffect(channels.requeueForLimit(worker.deliveryId));
    else if (ending === "continue") {
      assert.equal(await runCauseEffect(channels.requeueForLimit(worker.deliveryId, true)), false);
      await worker.finish("failed");
    } else if (ending === "wait" || ending === "backup") {
      assert.equal(await runCauseEffect(channels.keepForRetry(worker.deliveryId, null)), "stop");
      await worker.finish("failed");
    } else await worker.finish();
    assert.equal(owned("worker")?.state, "cancelled", `${ending} left a task under a cancelled root.`);
    assert.equal(owned("helper")?.state, "running");
    await helper.finish();
    const ended = owned("worker");
    assert(ended);
    if (ending === "recover") {
      for (const state of ["queued", "waiting"] as const) {
        save({ ...ended, state });
        await runCauseEffect(channels.recover());
        assert.equal(owned("worker")?.state, "cancelled", `Recovery left a ${state} task under a cancelled root.`);
      }
    }
    assert.deepEqual(
      treeTasks()
        .map((task) => task.state)
        .sort(),
      ["cancelled", "cancelled", "cancelled", "completed"],
    );
    assert.equal(visiblePeerChannels(channels, { id: "member", role: "owner" }, new Set())[0]?.openTasks, 0);
  }
  checks.push("Work that ends after its root was cancelled does not wait or start again");

  limited = true;
  const working = await begin();
  await working.assign("limited");
  await skippedChild(working.parent);
  routines.delete({ channelId, routineId: routine.id });
  await working.lead.finish();
  assert.deepEqual(statesOf(working.parent), [
    ["lead", "cancelled"],
    ["limited", "cancelled"],
  ]);
  save(stale);
  await runCauseEffect(channels.recover());
  assert.equal(channels.store.task(channelId, stale.id)?.state, "cancelled");

  const next = createRoutine();
  const live = await begin();
  await live.assign("limited");
  await skippedChild(live.parent);
  await live.assign("other");
  const survivor = await start("other");
  await live.lead.finish();
  routines.delete({ channelId, routineId: next.id });
  await survivor.finish();
  await (await start("lead")).finish();
  assert.equal(channels.store.task(channelId, live.parent.id)?.state, "completed");
  checks.push("Deleting the routine does not leave a skipped run waiting");
  assert.deepEqual(errors, []);
  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, "report.json"), JSON.stringify({ checks }, null, 2));
  process.stdout.write(`${JSON.stringify({ checks })}\n`);
} finally {
  await Effect.runPromise(channels.stop());
  database.close();
  await rm(directory, { recursive: true, force: true });
}
