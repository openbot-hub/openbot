import { setSystemTime } from "bun:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { AgentAutomationLevel } from "@openbot/contracts/ipc";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { AutomationServer, type AutomationServerOptions } from "../src/main/automation-server";
import { parseCreateRoutine } from "../src/main/ipc/agent-inputs";
import {
  createRoutineMonitoringPreferenceStore,
  setAgentMonitored,
} from "../src/main/routine-monitoring-preference-store";
import { openFixture } from "./routine-scheduler-fixture";

export interface MonitorCheck {
  name: string;
  passed: boolean;
  detail: object | null;
}

const RUN_KEYS = new Set([
  "id",
  "routineId",
  "triggerId",
  "kind",
  "source",
  "scheduledFor",
  "status",
  "startedAt",
  "createdAt",
  "updatedAt",
  "missed",
  "quiet",
]);
const ROUTINE_KEYS = new Set([
  "id",
  "active",
  "timezone",
  "triggerId",
  "schedule",
  "nextRunAt",
  "missedPolicy",
  "limitPolicy",
  "endsAt",
  "ended",
  "failureHold",
  "pausedByRun",
  "createdAt",
  "updatedAt",
]);
const PRIVATE_TEXT = ["private-routine-name", "private-instruction", "private-failure-text", "private-payload"];

function record(value: unknown): DynamicRecord {
  assert.ok(isDynamicRecord(value), "The value is an object.");
  return value;
}

function records(value: unknown): DynamicRecord[] {
  assert.ok(Array.isArray(value), "The value is a list.");
  return value.map(record);
}

export async function monitorScenario(base: AutomationServerOptions): Promise<MonitorCheck[]> {
  const checks: MonitorCheck[] = [];
  const bodies: string[] = [];
  const at = (day: number, time: string) => new Date(`2031-03-0${day}T${time}Z`);
  const root = await mkdtemp(join(tmpdir(), "openbot-monitor-"));
  const automation = join(root, "automation");
  setSystemTime(at(3, "08:00:00"));
  const fixture = await openFixture(join(root, "fixture"), {
    hooks: {
      runCheckScript: (_run, checkScript) =>
        Effect.succeed(
          checkScript === "quiet.sh" ? { kind: "skip" as const } : { kind: "wake" as const, scriptName: checkScript },
        ),
    },
  });
  const { scheduler, mailbox, store, agentId } = fixture;
  const off = await runCauseEffect(
    store.createAgent({ name: "Off", description: "No access", avatarSeed: "monitor-off", avatarHue: null }),
  );
  const viewer = await runCauseEffect(
    store.createAgent({ name: "Viewer", description: "View only", avatarSeed: "monitor-view", avatarHue: null }),
  );
  const full = await runCauseEffect(
    store.createAgent({ name: "Full", description: "Full access", avatarSeed: "monitor-full", avatarHue: null }),
  );
  const levels = new Map<string, AgentAutomationLevel>([
    [agentId, "view"],
    [off.id, "off"],
    [viewer.id, "view"],
    [full.id, "full"],
  ]);
  const monitoringFile = join(root, "monitoring.json");
  const monitoring = createRoutineMonitoringPreferenceStore(monitoringFile);
  await runCauseEffect(monitoring.load());
  const monitored = (id: string, on: boolean) => runCauseEffect(setAgentMonitored(monitoring, id, on));
  const server = new AutomationServer({
    ...base,
    root: automation,
    listAgents: () =>
      store.list().map((agent) => ({ ...agent, automationLevel: levels.get(agent.id) ?? ("off" as const) })),
    listRoutines: (id) => scheduler.list(id),
    pageRoutineRuns: (id, routineId, page) => scheduler.pageRuns(id, routineId, page),
    deliveryTurnStarts: (deliveryId) => mailbox.getDelivery(deliveryId)?.turnStarts,
    routineMonitored: (id) => monitoring.get().agentIds.includes(id),
  });

  async function listedIds() {
    const { status, body } = await monitor("/v1/monitor/agents");
    assert.equal(status, 200, JSON.stringify(body));
    return records(body.agents).map((agent) => agent.id);
  }

  async function runsStatus(id: string, routineId: string, query = "") {
    return (await monitor(`/v1/monitor/agents/${id}/routines/${routineId}/runs${query}`)).status;
  }

  async function refusals(owners: readonly (readonly [string, string])[]) {
    const unknown = await monitor("/v1/monitor/agents/unknown/routines/unknown/runs");
    assert.equal(unknown.status, 404);
    for (const [id, routineId] of owners)
      assert.deepEqual(await monitor(`/v1/monitor/agents/${id}/routines/${routineId}/runs`), unknown, id);
    return { refused: owners.length };
  }

  function create(
    name: string,
    time: string,
    extra: { missedPolicy?: "skip"; checkScript?: string } = {},
    owner = agentId,
  ) {
    const input = parseCreateRoutine({
      agentId: owner,
      name: `private-routine-name ${name}`,
      instruction: "private-instruction",
      schedule: { kind: "daily", time },
      timezone: "UTC",
      active: true,
    });
    return scheduler.create({ ...input, ...extra }, { recordConversationEvent: false }).id;
  }

  function storedRuns(routineId: string) {
    return fixture.runs.listRuns(agentId, routineId, 100, true);
  }

  async function turn(routineId: string, startedAt: Date, end?: "completed" | "failed") {
    const run = storedRuns(routineId).find((candidate) => candidate.status === "queued");
    assert.ok(run?.deliveryId, "A queued run has a delivery.");
    setSystemTime(startedAt);
    await runCauseEffect(mailbox.markStarting(run.deliveryId));
    await runCauseEffect(mailbox.markRunning(run.deliveryId, `turn-${run.id}`, startedAt.toISOString()));
    if (end) {
      const error = end === "failed" ? "private-failure-text" : null;
      await runCauseEffect(mailbox.markTerminal(run.deliveryId, end, error));
    }
    const delivery = mailbox.getDelivery(run.deliveryId)?.delivery;
    assert.ok(delivery, "The delivery exists.");
    scheduler.reconcileDeliveries(agentId, [delivery]);
  }

  async function request(path: string, headersFile: string | null, method = "GET") {
    const url = readFileSync(join(automation, "url"), "utf8");
    const headers: Record<string, string> = {};
    if (headersFile)
      headers.authorization = readFileSync(join(automation, headersFile), "utf8")
        .slice("Authorization: ".length)
        .trim();
    const response = await fetch(`${url}${path}`, { method, headers });
    const text = await response.text();
    bodies.push(text);
    return { status: response.status, body: record(JSON.parse(text)) };
  }

  const monitor = (path: string) => request(path, "monitor-headers");

  function rawStatus(path: string, headersFile: string | null = null) {
    const authorization = headersFile ? `${readFileSync(join(automation, headersFile), "utf8").trim()}\r\n` : "";
    const { host, port } = new URL(readFileSync(join(automation, "url"), "utf8"));
    return new Promise<string>((resolve, reject) => {
      const socket = connect(Number(port), "127.0.0.1", () =>
        socket.write(`GET ${path} HTTP/1.1\r\nHost: ${host}\r\n${authorization}Connection: close\r\n\r\n`),
      );
      let text = "";
      socket.on("data", (chunk) => {
        text += chunk;
      });
      socket.on("end", () => resolve(text.split("\r\n")[0] ?? ""));
      socket.on("error", reject);
    });
  }

  async function page(routineId: string, query = "") {
    const { status, body } = await monitor(`/v1/monitor/agents/${agentId}/routines/${routineId}/runs${query}`);
    assert.equal(status, 200, JSON.stringify(body));
    return { asOf: String(body.asOf), nextCursor: body.nextCursor, runs: records(body.runs), body };
  }

  async function check(name: string, work: () => Promise<object | undefined>) {
    try {
      checks.push({ name, passed: true, detail: (await work()) ?? null });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      checks.push({ name, passed: false, detail: { error: message } });
    }
  }

  try {
    await Effect.runPromise(server.sync());
    const ok = create("ok", "09:00");
    const quiet = create("quiet", "09:00", { checkScript: "quiet.sh" });
    const failing = create("failing", "09:00");
    const waiting = create("waiting", "09:00");
    const late = create("late", "09:00");
    const manual = create("manual", "09:00");
    const blocked = create("blocked", "09:00");
    const missed = create("missed", "12:00", { missedPolicy: "skip" });
    const viewerRoutine = create("viewer", "23:30", {}, viewer.id);
    const fullRoutine = create("full", "23:30", {}, full.id);
    const offRoutine = create("off", "23:30", {}, off.id);
    const closed = [
      [viewer.id, viewerRoutine],
      [full.id, fullRoutine],
      [off.id, offRoutine],
    ] as const;

    await check("No agent is visible before the owner turns monitoring on, also with View only or Full", async () => {
      assert.deepEqual(await listedIds(), []);
      return await refusals([[agentId, ok], ...closed]);
    });
    await monitored(agentId, true);
    await monitored(off.id, true);
    await check("One opt-in shows only that agent, and Off stays invisible", async () => {
      assert.deepEqual(await listedIds(), [agentId]);
      assert.equal(await runsStatus(agentId, ok), 200);
      return await refusals(closed);
    });

    setSystemTime(at(3, "08:30:00"));
    await runCauseEffect(scheduler.runForScript({ agentId, routineId: manual, payload: "private-payload" }));
    await turn(manual, at(3, "08:30:02"), "completed");
    setSystemTime(at(3, "08:45:00"));
    await runCauseEffect(scheduler.runForScript({ agentId, routineId: blocked, payload: "" }));
    setSystemTime(at(3, "09:00:00"));
    await runCauseEffect(scheduler.processDue(at(3, "09:00:00")));
    const deadline = performance.now() + 5_000;
    while (storedRuns(quiet)[0]?.status !== "succeeded" && performance.now() < deadline) await Bun.sleep(20);
    await turn(ok, at(3, "09:00:02"), "completed");
    await turn(failing, at(3, "09:00:05"), "failed");
    await turn(late, at(3, "09:47:00"), "completed");

    await check("A scheduled run that succeeded has its real start time", async () => {
      const [run, ...more] = (await page(ok)).runs;
      assert.equal(more.length, 0);
      assert.equal(run?.kind, "scheduled");
      assert.equal(run?.status, "succeeded");
      assert.equal(run?.scheduledFor, at(3, "09:00:00").toISOString());
      assert.equal(run?.startedAt, at(3, "09:00:02").toISOString());
      return run;
    });
    await check("A quiet scheduled success has no turn and a null start time", async () => {
      const [run] = (await page(quiet)).runs;
      assert.equal(run?.status, "succeeded");
      assert.equal(run?.quiet, true);
      assert.equal(run?.startedAt, null);
      return run;
    });
    await check("A failed run has the failed status and no error text", async () => {
      const [run] = (await page(failing)).runs;
      assert.equal(run?.status, "failed");
      assert.equal(run?.startedAt, at(3, "09:00:05").toISOString());
      assert.equal(run && "error" in run, false);
      return run;
    });
    await check("A run that did not start is queued with a null start time, not its update time", async () => {
      const [run] = (await page(waiting)).runs;
      assert.equal(run?.status, "queued");
      assert.equal(run?.startedAt, null);
      assert.equal(typeof run?.updatedAt, "string");
      return run;
    });
    await check("A late start shows the gap between the scheduled time and the start", async () => {
      const [run] = (await page(late)).runs;
      assert.equal(run?.scheduledFor, at(3, "09:00:00").toISOString());
      assert.equal(run?.startedAt, at(3, "09:47:00").toISOString());
      return run;
    });
    await check("A manual run before the scheduled time stays a separate manual record", async () => {
      const found = (await page(manual)).runs;
      assert.deepEqual(
        found.map((run) => [run.kind, run.source, run.scheduledFor]),
        [
          ["scheduled", undefined, at(3, "09:00:00").toISOString()],
          ["manual", "script", at(3, "08:30:00").toISOString()],
        ],
      );
      return found;
    });
    await check("A manual run that is still open does not count as the scheduled run", async () => {
      const found = (await page(blocked)).runs;
      const scheduled = found.filter((run) => run.kind === "scheduled");
      assert.equal(scheduled.length, 1);
      assert.equal(scheduled[0]?.status, "cancelled");
      assert.ok(scheduled[0]?.missed, "The skipped time is a missed record.");
      assert.equal(found.filter((run) => run.kind === "manual").length, 1);
      return found;
    });

    const beforeGap = await page(missed);
    setSystemTime(at(6, "13:00:00"));
    scheduler.skipMissed(at(6, "13:00:00"));
    await check("Missed times after a closed period show as one record with a count and a range", async () => {
      assert.equal(beforeGap.runs.length, 0);
      const [run, ...more] = (await page(missed, `?since=${beforeGap.asOf}`)).runs;
      assert.equal(more.length, 0);
      assert.equal(run?.status, "cancelled");
      assert.equal(run?.scheduledFor, at(3, "12:00:00").toISOString());
      assert.deepEqual(run?.missed, { count: 4, until: at(6, "12:00:00").toISOString() });
      assert.equal(run?.startedAt, null);
      return run;
    });
    await check("The next scheduled run after missed times succeeds", async () => {
      setSystemTime(at(7, "12:00:00"));
      await runCauseEffect(scheduler.processDue(at(7, "12:00:00")));
      await turn(missed, at(7, "12:00:03"), "completed");
      const found = (await page(missed)).runs;
      assert.deepEqual(
        found.map((run) => [run.status, run.scheduledFor]),
        [
          ["succeeded", at(7, "12:00:00").toISOString()],
          ["cancelled", at(3, "12:00:00").toISOString()],
        ],
      );
      return found;
    });

    const many = create("many", "23:00");
    setSystemTime(at(7, "14:00:00"));
    for (let index = 0; index < 7; index += 1)
      await runCauseEffect(scheduler.runForScript({ agentId, routineId: many, payload: String(index) }));
    await check("Pages have no gap and no duplicate, also with equal times and a new run", async () => {
      const whole = (await page(many)).runs.map((run) => run.id);
      assert.equal(new Set(whole).size, 7);
      const first = await page(many, "?limit=3");
      setSystemTime(at(7, "14:00:01"));
      await runCauseEffect(scheduler.runForScript({ agentId, routineId: many, payload: "new" }));
      const paged = first.runs.map((run) => run.id);
      let cursor = first.nextCursor;
      let pages = 1;
      while (typeof cursor === "string") {
        const next = await page(many, `?limit=3&cursor=${cursor}`);
        assert.equal(next.asOf, first.asOf);
        paged.push(...next.runs.map((run) => run.id));
        cursor = next.nextCursor;
        pages += 1;
      }
      assert.equal(cursor, null);
      assert.deepEqual(paged, whole);
      const mixed = `/v1/monitor/agents/${agentId}/routines/${many}/runs?limit=3&cursor=${first.nextCursor}`;
      assert.equal((await monitor(`${mixed}&since=${at(7, "14:00:01").toISOString()}`)).status, 400);
      const later = (await page(many, `?since=${at(7, "14:00:01").toISOString()}`)).runs;
      assert.equal(later.length, 1);
      assert.equal(whole.includes(later[0]?.id), false);
      return { pages, runs: paged.length };
    });
    await check("A since read returns a run that changed after the last read", async () => {
      const last = await page(waiting);
      setSystemTime(at(7, "15:00:00"));
      await turn(waiting, at(7, "15:00:00"), "completed");
      const changed = (await page(waiting, `?since=${last.asOf}`)).runs;
      assert.equal(changed.length, 1);
      assert.equal(changed[0]?.status, "succeeded");
      return changed;
    });
    await check("A pause and a resume move the lower bound for expected times", async () => {
      const paused = create("paused", "16:00");
      const before = await page(paused);
      setSystemTime(at(7, "15:10:00"));
      scheduler.update({ agentId, routineId: paused, active: false }, { recordConversationEvent: false });
      setSystemTime(at(8, "17:00:00"));
      scheduler.update({ agentId, routineId: paused, active: true }, { recordConversationEvent: false });
      const after = await page(paused);
      assert.equal(after.runs.length, 0);
      assert.equal(after.body.recordedSince, before.body.recordedSince);
      assert.equal(after.body.scheduleSince, at(8, "17:00:00").toISOString());
      return { recordedSince: after.body.recordedSince, scheduleSince: after.body.scheduleSince };
    });
    await check("A late wake with the app open can leave earlier times without a record", async () => {
      setSystemTime(at(8, "18:00:00"));
      const slept = create("slept", "20:00");
      setSystemTime(new Date("2031-03-11T21:00:00Z"));
      await runCauseEffect(scheduler.processDue(new Date("2031-03-11T21:00:00Z")));
      const found = (await page(slept)).runs;
      assert.equal(found.length, 1);
      assert.equal(found[0]?.scheduledFor, "2031-03-11T20:00:00.000Z");
      assert.equal(found[0] && "missed" in found[0], false);
      return found;
    });
    await check("The response has only the allowed fields and none of the private text", async () => {
      const { body } = await monitor("/v1/monitor/agents");
      const agents = records(body.agents);
      assert.deepEqual(
        agents.map((agent) => Object.keys(agent)),
        [["id", "routines"]],
      );
      assert.equal(agents[0]?.id, agentId);
      for (const routine of records(agents[0]?.routines))
        for (const key of Object.keys(routine)) assert.ok(ROUTINE_KEYS.has(key), key);
      for (const routineId of [ok, quiet, failing, waiting, late, manual, blocked, missed, many])
        for (const run of (await page(routineId)).runs)
          for (const key of Object.keys(run)) assert.ok(RUN_KEYS.has(key), key);
      for (const text of PRIVATE_TEXT)
        assert.equal(
          bodies.some((entry) => entry.includes(text)),
          false,
          text,
        );
      return { routines: records(agents[0]?.routines).length };
    });
    await check("The monitor token reads only and the other token cannot use the monitor routes", async () => {
      const runs = `/v1/monitor/agents/${agentId}/routines/${ok}/runs`;
      const refused: [string, string | null, string, number][] = [
        ["/v1/agents", "monitor-headers", "GET", 401],
        [`/v1/agents/${agentId}/routines`, "monitor-headers", "GET", 401],
        [`/v1/agents/${agentId}/pending`, "monitor-headers", "GET", 401],
        [`/v1/agents/${agentId}/messages`, "monitor-headers", "POST", 401],
        [`/v1/agents/${agentId}/routines/${ok}/run`, "monitor-headers", "POST", 401],
        [`/v1/agents/${agentId}/routines/${ok}/delete`, "monitor-headers", "POST", 401],
        ["/v1/monitor/agents", "headers", "GET", 401],
        [runs, "headers", "GET", 401],
        [runs, null, "GET", 401],
        ["/v1/monitor/agents", "monitor-headers", "POST", 405],
        [runs, "monitor-headers", "POST", 405],
        [`/v1/monitor/agents/${off.id}/routines/${offRoutine}/runs`, "monitor-headers", "GET", 404],
        [`/v1/monitor/agents/unknown/routines/${ok}/runs`, "monitor-headers", "GET", 404],
        [`/v1/monitor/agents/${agentId}/routines/unknown/runs`, "monitor-headers", "GET", 404],
        [`${runs}?limit=0`, "monitor-headers", "GET", 400],
        [`${runs}?limit=101`, "monitor-headers", "GET", 400],
        [`${runs}?since=soon`, "monitor-headers", "GET", 400],
        [`${runs}?cursor=bad`, "monitor-headers", "GET", 400],
        [`${runs}?since=2031-03-01T00:00:00`, "monitor-headers", "GET", 400],
        [`${runs}?since=2099-01-01T00:00:00Z`, "monitor-headers", "GET", 400],
        [`${runs}?since=2031-02-30T00:00:00Z`, "monitor-headers", "GET", 400],
      ];
      const before = storedRuns(ok).length;
      const found: [string, string | null, string, number][] = [];
      for (const [path, headers, method] of refused)
        found.push([path, headers, method, (await request(path, headers, method)).status]);
      assert.deepEqual(found, refused);
      assert.equal(await rawStatus("//"), "HTTP/1.1 401 Unauthorized");
      assert.equal(await rawStatus("//", "monitor-headers"), "HTTP/1.1 404 Not Found");
      assert.equal(storedRuns(ok).length, before);
      return { refused: found.length };
    });
    await check("Turning monitoring off takes effect on the next request, also for an open cursor", async () => {
      const first = await page(many, "?limit=3");
      assert.equal(typeof first.nextCursor, "string");
      await monitored(agentId, false);
      assert.deepEqual(await listedIds(), []);
      const statuses = [
        await runsStatus(agentId, many, `?limit=3&cursor=${first.nextCursor}`),
        await runsStatus(agentId, ok),
      ];
      assert.deepEqual(statuses, [404, 404]);
      return { statuses };
    });
    await check("The opt-in is kept after a restart, and a damaged file opens nothing", async () => {
      await monitored(agentId, true);
      const reopened = createRoutineMonitoringPreferenceStore(monitoringFile);
      await runCauseEffect(reopened.load());
      assert.deepEqual(reopened.get().agentIds, [off.id, agentId]);
      const loaded: string[][] = [];
      for (const content of ["{", '{"version":1,"agentIds":"all"}', '{"version":2,"agentIds":["x"]}']) {
        await writeFile(monitoringFile, content);
        const damaged = createRoutineMonitoringPreferenceStore(monitoringFile);
        await runCauseEffect(damaged.load());
        loaded.push(damaged.get().agentIds);
      }
      assert.deepEqual(loaded, [[], [], []]);
      return { loaded };
    });
    await check("The monitor file has private permissions and goes away with access", async () => {
      const file = join(automation, "monitor-headers");
      const mode = statSync(file).mode & 0o777;
      if (process.platform !== "win32") assert.equal(mode, 0o600);
      for (const id of levels.keys()) levels.set(id, "off");
      await Effect.runPromise(server.sync());
      assert.equal(existsSync(file), false);
      return { mode: mode.toString(8) };
    });
  } finally {
    await Effect.runPromise(server.stop());
    fixture.close();
    setSystemTime();
    await rm(root, { force: true, recursive: true });
  }
  return checks;
}
