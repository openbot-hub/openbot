import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { OpenBotDesktopApi, Routine } from "@openbot/contracts/ipc";
import { AGENT_CHECK_IN_INSTRUCTION, AGENT_CHECK_IN_SCHEDULE } from "@openbot/team-client/follow-ups";
import { AgentRoutineStore } from "../src/backend/agent-routine-store";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { openFixture } from "./routine-scheduler-fixture";

type AgentRoutinesApi = Pick<
  OpenBotDesktopApi["agent"],
  | "listRoutines"
  | "listRoutineRuns"
  | "createRoutine"
  | "updateRoutine"
  | "deleteRoutine"
  | "testRoutine"
  | "onEvent"
  | "agentCheckIn"
  | "setAgentCheckIn"
>;

interface CheckInPort {
  list(): Promise<Routine[]>;
}

interface PortModule {
  agentRoutinesPort(agentId: string, options: { api: AgentRoutinesApi; checkIn: boolean }): CheckInPort;
}

interface SwitchModule {
  agentCheckInOn(port: CheckInPort, routines: readonly Routine[]): Promise<boolean>;
  setAgentCheckIn(port: CheckInPort, on: boolean, name: string): Promise<void>;
}

const CONVERSATION = resolve(import.meta.dirname, "../src/renderer/src/features/conversation");
const { agentRoutinesPort }: PortModule = await import(join(CONVERSATION, "routines-port.ts"));
const { agentCheckInOn, setAgentCheckIn }: SwitchModule = await import(join(CONVERSATION, "agent-check-in.ts"));
const OUT = join(resolve(import.meta.dirname, ".."), ".openbot-build", "routine-check-in-e2e");
const EDITED = `${AGENT_CHECK_IN_INSTRUCTION}\nOnly check the Acme project.`;
const root = await mkdtemp(join(tmpdir(), "openbot-routine-check-in-"));
const report: { passed: boolean; steps: { name: string; detail: unknown }[] } = { passed: false, steps: [] };
let fixture = await openFixture(root);

function client(checkIn: boolean) {
  const { scheduler, agentId } = fixture;
  const api: AgentRoutinesApi = {
    listRoutines: async (id) => scheduler.list(id),
    listRoutineRuns: async (input) => scheduler.listRuns(input),
    createRoutine: async (input) => scheduler.create(input),
    updateRoutine: async (input) => scheduler.update(input),
    deleteRoutine: (input) => runCauseEffect(scheduler.delete(input)),
    testRoutine: (input) => runCauseEffect(scheduler.test(input)),
    onEvent: () => () => {},
    agentCheckIn: async (id) => scheduler.checkInOn(id),
    setAgentCheckIn: (input) => runCauseEffect(scheduler.setCheckIn(input)),
  };
  const port = agentRoutinesPort(agentId, { api, checkIn });
  return {
    shown: async () => agentCheckInOn(port, await port.list()),
    set: (on: boolean) => setAgentCheckIn(port, on, "Check-in"),
  };
}

const list = () => fixture.scheduler.list(fixture.agentId);
const active = () => list().filter((routine) => routine.active);

function only() {
  const [routine, ...others] = list();
  assert.ok(routine);
  assert.equal(others.length, 0, "The agent has one routine.");
  return routine;
}

async function step(name: string, run: () => Promise<unknown>): Promise<void> {
  process.stdout.write(`- ${name}\n`);
  report.steps.push({ name, detail: await run() });
}

try {
  await step("An edited check-in stays on, and on adds no second one", async () => {
    await client(true).set(true);
    const { id } = only();
    fixture.scheduler.update({ agentId: fixture.agentId, routineId: id, instruction: EDITED });
    assert.equal(await client(true).shown(), true);
    await client(true).set(true);
    assert.equal(only().id, id);
    assert.equal(only().instruction, EDITED);
    return { shown: await client(true).shown(), active: active().length };
  });

  await step("A restart keeps the link", async () => {
    fixture.close();
    fixture = await openFixture(root);
    assert.equal(await client(true).shown(), true);
    return { shown: true };
  });

  await step("A paused edited check-in shows off, and on resumes it with its text", async () => {
    const { id } = only();
    fixture.scheduler.update({ agentId: fixture.agentId, routineId: id, active: false });
    assert.equal(await client(true).shown(), false);
    await client(true).set(true);
    assert.equal(only().id, id);
    assert.equal(only().active, true);
    assert.equal(only().instruction, EDITED);
    return { active: active().length };
  });

  await step("On resumes a check-in whose end time or one-time run has passed", async () => {
    const { agentId, scheduler, database } = fixture;
    const { id } = only();
    const soon = new Date(Date.now() + 60_000).toISOString();
    scheduler.update({ agentId, routineId: id, active: false, endsAt: soon });
    database.connection
      .prepare("UPDATE projection_agent_routines SET ends_at = ? WHERE routine_id = ?")
      .run("2026-01-01T10:00:00.000Z", id);
    await client(true).set(true);
    assert.equal(only().id, id);
    assert.equal(only().active, true);
    assert.equal(only().endsAt, undefined);
    scheduler.update({
      agentId,
      routineId: id,
      active: false,
      schedule: { kind: "once", date: "2026-01-01", time: "10:00" },
    });
    await client(true).set(true);
    assert.equal(only().id, id);
    assert.equal(only().active, true);
    assert.deepEqual(only().trigger.schedule, AGENT_CHECK_IN_SCHEDULE);
    assert.equal(only().instruction, EDITED);
    return { active: active().length };
  });

  await step("On resumes a paused webhook check-in with its secret and filters", async () => {
    const { agentId, scheduler, database } = fixture;
    const { id, timezone } = only();
    const filters = [{ pointer: "/project", value: "acme" }];
    scheduler.saveRecord(agentId, id, {
      name: "Check-in",
      instruction: EDITED,
      active: false,
      timezone,
      trigger: { kind: "webhook", eventType: "issue.opened", filters, secretCiphertext: "sealed" },
    });
    await client(true).set(true);
    const [record, ...others] = scheduler.listRecords(agentId);
    assert.equal(others.length, 0);
    assert.equal(record?.id, id);
    assert.equal(record?.active, true);
    assert.ok(record?.trigger.kind === "webhook");
    assert.deepEqual(record.trigger.filters, filters);
    const stored = database.connection
      .prepare("SELECT secret_ciphertext FROM projection_routine_webhooks WHERE routine_id = ?")
      .get(id);
    assert.equal(stored?.secret_ciphertext, "sealed");
    scheduler.saveRecord(agentId, id, {
      name: "Check-in",
      instruction: EDITED,
      active: true,
      timezone,
      trigger: { kind: "schedule", schedule: AGENT_CHECK_IN_SCHEDULE },
    });
    return { active: active().length };
  });

  await step("A copy of the agent keeps the mark of an edited check-in", async () => {
    const routines = new AgentRoutineStore(fixture.database);
    routines.duplicate(fixture.agentId, "copied-agent");
    const copies = routines.list("copied-agent");
    assert.deepEqual(
      copies.map((routine) => [routine.instruction, routine.checkIn]),
      [[EDITED, true]],
    );
    return { copies: copies.length };
  });

  await step("Off removes the edited check-in and keeps every other routine", async () => {
    const other = fixture.scheduler.create({
      agentId: fixture.agentId,
      name: "Invoices",
      instruction: "Look for new invoices.",
      active: true,
      timezone: "UTC",
      schedule: { kind: "daily", time: "09:00" },
    });
    await client(true).set(false);
    assert.equal(await client(true).shown(), false);
    assert.equal(only().id, other.id);
    await client(true).set(false);
    await runCauseEffect(fixture.scheduler.delete({ agentId: fixture.agentId, routineId: other.id }));
    return { left: list().length };
  });

  await step("Two clients that turn it on together make one check-in", async () => {
    await Promise.all([client(true).set(true), client(true).set(true)]);
    assert.equal(active().length, 1);
    await Promise.all([client(true).set(false), client(true).set(false)].map((change) => change.catch(() => {})));
    assert.equal(list().length, 0);
    return { active: 1 };
  });

  await step("A client of an older host still uses the default text, and the new host marks its check-in", async () => {
    await client(false).set(true);
    assert.equal(await client(false).shown(), true);
    assert.equal(only().checkIn, true);
    fixture.scheduler.update({ agentId: fixture.agentId, routineId: only().id, instruction: EDITED });
    assert.equal(await client(false).shown(), false, "The older path matches by text.");
    assert.equal(await client(true).shown(), true);
    return { olderPath: false, newPath: true };
  });

  report.passed = true;
} finally {
  fixture.close();
  await rm(root, { recursive: true, force: true });
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${report.passed ? "PASS" : "FAIL"}: ${join(OUT, "report.json")}\n`);
}
