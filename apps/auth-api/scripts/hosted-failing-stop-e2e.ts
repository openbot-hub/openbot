import { readdirSync, readFileSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import type { AccountAnalyticsEvent } from "../src/server/account-analytics";
import { HostedServerService } from "../src/server/hosted-server-service";
import { sqliteD1 } from "./sqlite-d1";

const ROOT = resolve(import.meta.dirname, "../../..");
const OUT = join(ROOT, ".openbot-build", "hosted-failing-stop-e2e");
const MIGRATIONS = join(ROOT, "apps", "auth-api", "migrations");
const SERVER_ID = "server-1";
const SANDBOX_ID = "bx_1";
const WEBHOOK_SECRET = "webhook-secret";
const ALERT_URL = "https://alerts.example/webhook";
const OWNER = {
  id: "owner",
  email: "owner@example.test",
  name: null,
  avatarUrl: null,
  analyticsEnabled: null,
  chatColor: null,
};
const FLAG = "/run/openbot-pre-stop";
const MINUTE = 60_000;
const NOW = Date.UTC(2026, 10, 5, 21);
const WARNING = "Hosted server stop is failing.";

type StopAnswer = "failing" | "pending" | "unknown";
type Caller = "client" | "route" | "cron" | "webhook";

const checks: { name: string; passed: boolean; detail?: unknown }[] = [];
function check(name: string, passed: boolean, detail?: unknown) {
  checks.push({ name, passed, ...(detail === undefined ? {} : { detail }) });
}

function sandboxAnswer(stop: StopAnswer) {
  if (stop === "unknown") return { id: SANDBOX_ID, state: "idle", stop: { id: "stop_1" } };
  return {
    id: SANDBOX_ID,
    state: stop === "failing" ? "idle" : "archiving",
    health: "degraded",
    stop: {
      id: "stop_1",
      status: stop,
      requestedAt: new Date(NOW - 18 * 60 * MINUTE).toISOString(),
      lastAttemptAt: new Date(NOW - MINUTE).toISOString(),
      error: stop === "failing" ? "Refusing archive/stop: no successful snapshot" : null,
      endedAt: null,
      forced: false,
    },
  };
}

async function signedWebhook(body: string, deliveryId = "delivery-1", at = NOW) {
  const timestamp = String(Math.floor(at / 1000));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(WEBHOOK_SECRET),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${deliveryId}.${timestamp}.${body}`));
  const signature = `v1=${Buffer.from(digest).toString("hex")}`;
  return { deliveryId, timestamp, signature, body };
}

function databaseWithOwner() {
  const database = new DatabaseSync(":memory:");
  database.exec("PRAGMA foreign_keys = ON");
  for (const name of readdirSync(MIGRATIONS).sort()) database.exec(readFileSync(join(MIGRATIONS, name), "utf8"));
  database
    .prepare("INSERT INTO users(id, identity_key, email, created_at, updated_at) VALUES (?, ?, ?, 1, 1)")
    .run(OWNER.id, `email:${OWNER.email}`, OWNER.email);
  return database;
}

async function runWith(options: {
  desired: "running" | "idle";
  observed: "running" | "stopping";
  observedError?: "provider_error";
  stop: StopAnswer;
  caller: Caller;
}) {
  const database = databaseWithOwner();
  database
    .prepare(
      `INSERT INTO hosted_servers(
         server_id, owner_user_id, name, provider_sandbox_id, size, pending_size, plan, billing_interval, currency,
         desired_state, observed_state, observed_error, idempotency_key, last_active_at, created_at, updated_at
       ) VALUES (?, ?, 'Cloud server', ?, 'small', NULL, 'starter', 'month', 'eur', ?, ?, ?, 'key-1', ?, 1, ?)`,
    )
    .run(
      SERVER_ID,
      OWNER.id,
      SANDBOX_ID,
      options.desired,
      options.observed,
      options.observedError ?? null,
      NOW - 30 * MINUTE,
      NOW - 10 * MINUTE,
    );

  const calls: { method: string; path: string; body: unknown }[] = [];
  const boatFetch = async (input: string, init: RequestInit) => {
    const path = new URL(input).pathname.replace("/api/v1", "");
    const body = typeof init.body === "string" ? JSON.parse(init.body) : null;
    calls.push({ method: init.method ?? "GET", path, body });
    if (path.endsWith("/commands")) {
      return Response.json({ ok: true, type: "command.finished", exitCode: 0, stdout: "started\n", stderr: "" });
    }
    if (path.endsWith("/resume")) {
      return Response.json({ ok: true, type: "sandbox.resuming", id: SANDBOX_ID, status: "running" });
    }
    if (path.endsWith("/stop")) return Response.json({ ok: true, status: "archiving" }, { status: 202 });
    return Response.json({ ok: true, sandbox: sandboxAnswer(options.stop) });
  };
  const scheduled: Promise<void>[] = [];
  const service = new HostedServerService(
    {
      DB: sqliteD1(database),
      HOSTED_SERVERS_ENABLED: "true",
      BOAT_API_KEY: "boat-key",
      BOAT_WEBHOOK_SECRET: WEBHOOK_SECRET,
    },
    { fetch: boatFetch, now: () => NOW, schedule: (work) => scheduled.push(Effect.runPromise(work)) },
  );
  const warnings: string[] = [];
  const warn = console.warn;
  console.warn = (message?: unknown) => {
    warnings.push(String(message));
  };
  let failure: string | null = null;
  try {
    if (options.caller === "cron") await Effect.runPromise(service.tick(NOW));
    else if (options.caller === "route") await Effect.runPromise(service.startForRoute(SERVER_ID));
    else if (options.caller === "webhook") {
      const body = JSON.stringify({
        type: "sandbox.ready",
        createdAt: new Date(NOW).toISOString(),
        data: { state: "idle", sandbox: { id: SANDBOX_ID } },
      });
      await Effect.runPromise(service.handleWebhook(await signedWebhook(body)));
    } else await Effect.runPromise(service.wake(OWNER, SERVER_ID));
  } catch (error) {
    failure = error instanceof Error ? error.message : String(error);
  } finally {
    console.warn = warn;
  }
  await Promise.all(scheduled);
  const row = database
    .prepare("SELECT desired_state, observed_state, observed_error FROM hosted_servers WHERE server_id = ?")
    .get(SERVER_ID);
  return {
    failure,
    warned: warnings.includes(WARNING),
    row,
    calls: calls.map((call) => `${call.method} ${call.path}`),
    reads: calls.filter((call) => call.method === "GET"),
    resumes: calls.filter((call) => call.method === "POST" && call.path === `/sandboxes/${SANDBOX_ID}/resume`),
    stops: calls.filter((call) => call.path.endsWith("/stop")),
    commands: calls.filter((call) => call.path.endsWith("/commands")),
  };
}

function failedStopStart(commands: { body: unknown }[]) {
  const body = commands[0]?.body;
  const text = isDynamicRecord(body) && isString(body.command) ? body.command : "";
  return (
    commands.length === 1 &&
    text.startsWith(`if find ${FLAG} -mmin +5 `) &&
    text.includes("sudo -n systemctl start --no-block openbot.service")
  );
}

function state(row: unknown) {
  return isDynamicRecord(row) ? row.observed_state : null;
}

function heldWithStart(result: Awaited<ReturnType<typeof runWith>>) {
  return (
    result.failure === null &&
    result.warned &&
    state(result.row) === "stopping" &&
    result.resumes.length === 0 &&
    result.stops.length === 0 &&
    failedStopStart(result.commands)
  );
}

async function workerFailsLostStarts() {
  const database = databaseWithOwner();
  const clock = { now: NOW };
  const lostAt = NOW - 31 * MINUTE;
  const leaseMs = 120 * MINUTE;
  const insert = (
    serverId: string,
    fields: {
      desired?: string;
      observed: string;
      error?: string;
      requestedAt: number;
      moveStartedAt?: number;
      leaseUntil?: number;
      reason?: "schedule" | "message";
    },
  ) =>
    database
      .prepare(
        `INSERT INTO hosted_servers(
           server_id, owner_user_id, name, provider_sandbox_id, size, plan, billing_interval, currency,
           desired_state, observed_state, observed_error, idempotency_key, created_at, updated_at,
           start_requested_at, move_started_at, lease_until, last_wake_reason
         ) VALUES (?, ?, 'Cloud server', ?, 'default', 'standard', 'month', 'eur', ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)`,
      )
      .run(
        serverId,
        OWNER.id,
        `bx_${serverId}`,
        fields.desired ?? "running",
        fields.observed,
        fields.error ?? null,
        `key-${serverId}`,
        NOW,
        fields.requestedAt,
        fields.moveStartedAt ?? null,
        fields.leaseUntil ?? null,
        fields.reason ?? "message",
      );
  insert("lost-starting", { observed: "starting", requestedAt: lostAt });
  insert("lost-creating", { observed: "creating", requestedAt: lostAt });
  insert("lost-waking", { observed: "waking", requestedAt: lostAt, leaseUntil: lostAt + leaseMs });
  insert("lost-busy-resume", { observed: "waking", requestedAt: lostAt });
  insert("lost-schedule", {
    observed: "waking",
    requestedAt: lostAt,
    leaseUntil: lostAt + leaseMs,
    reason: "schedule",
  });
  for (const serverId of ["late-running", "late-archived", "late-retried"])
    insert(serverId, { observed: "starting", requestedAt: lostAt });
  insert("late-archived-schedule", { observed: "starting", requestedAt: lostAt, reason: "schedule" });
  insert("recent-resume", { observed: "waking", requestedAt: lostAt, leaseUntil: NOW - 10 * MINUTE + leaseMs });
  insert("recent-starting", { observed: "starting", requestedAt: NOW - 29 * MINUTE });
  insert("provider-limit", { observed: "waking", error: "provider_limit", requestedAt: lostAt });
  insert("busy-provider-limit", { observed: "waking", error: "provider_limit", requestedAt: lostAt });
  insert("moving", { observed: "starting", requestedAt: lostAt, moveStartedAt: lostAt });
  insert("idle-wake", { desired: "idle", observed: "waking", requestedAt: lostAt });
  insert("restoring", { observed: "starting", requestedAt: lostAt });
  database
    .prepare(
      `INSERT INTO hosted_server_archives(
         object_key, server_id, region, bucket, version_id, size_bytes, sha256, wrapped_key,
         plan_ended_at, delete_after, created_at
       ) VALUES ('archive-1', 'restoring', 'eu', 'bucket', 'v1', 1, ?, 'key', 1, ?, 1)`,
    )
    .run("a".repeat(64), NOW + 24 * 60 * MINUTE);

  const alerts: string[] = [];
  const machines = new Map<string, "running" | "archived">();
  const reads: string[] = [];
  let duringRead: ((id: string) => Promise<void>) | null = null;
  const boatFetch = async (input: string, init: RequestInit) => {
    if (input === ALERT_URL) {
      alerts.push(String(JSON.parse(String(init.body)).content));
      return new Response(null, { status: 204 });
    }
    const path = new URL(input).pathname.replace("/api/v1", "");
    if (path === "/sandboxes/bx_busy-provider-limit/resume")
      return Response.json({ ok: false, error: { code: "sandbox_busy" } }, { status: 409 });
    if (path.endsWith("/resume")) return Response.json({ ok: true });
    if (path.endsWith("/commands"))
      return Response.json({ ok: true, type: "command.finished", exitCode: 0, stdout: "", stderr: "" });
    if ((init.method ?? "GET") === "GET") {
      const id = path.split("/").at(-1) ?? "";
      reads.push(id);
      await duringRead?.(id);
      return Response.json({ ok: true, sandbox: { id, state: machines.get(id) ?? "provisioning" } });
    }
    return Response.json({ ok: true });
  };
  const scheduled: Promise<void>[] = [];
  const setupFailures: AccountAnalyticsEvent[] = [];
  const service = new HostedServerService(
    {
      DB: sqliteD1(database),
      HOSTED_SERVERS_ENABLED: "true",
      BOAT_API_KEY: "boat-key",
      BOAT_WEBHOOK_SECRET: WEBHOOK_SECRET,
      HOSTED_POOL_ALERT_WEBHOOK_URL: ALERT_URL,
    },
    {
      fetch: boatFetch,
      now: () => clock.now,
      schedule: (work) => scheduled.push(Effect.runPromise(work)),
      analytics: {
        track: (_account, event) => {
          if (event.name === "hosted_server_action" && event.action === "setup_failed") setupFailures.push(event);
        },
      },
    },
  );
  const row = (serverId: string) =>
    database
      .prepare(
        "SELECT desired_state, observed_state, observed_error, start_requested_at FROM hosted_servers WHERE server_id = ?",
      )
      .get(serverId);
  const failed = (serverId: string) => {
    const value = row(serverId);
    return value?.observed_state === "error" && value.observed_error === "start_failed";
  };

  await Effect.runPromise(service.tick(NOW));
  await Promise.all(scheduled.splice(0));
  const lost = [
    "lost-starting",
    "lost-creating",
    "lost-waking",
    "lost-busy-resume",
    "lost-schedule",
    "late-running",
    "late-archived",
    "late-archived-schedule",
    "late-retried",
  ];
  check(
    "a start that stays in creating, starting or waking for 30 minutes becomes a start failure, also with no lease",
    lost.every(failed),
    lost.map(row),
  );
  const kept = ["recent-starting", "recent-resume", "provider-limit", "moving", "idle-wake", "restoring"];
  check(
    "a recent start, a recent resume, a provider limit wait, a move, a background wake and a restore keep their state",
    kept.every((serverId) => !failed(serverId)),
    kept.map(row),
  );
  check(
    "each lost start sends one operator alert and one setup failure event",
    alerts.length === lost.length &&
      alerts.every((text) => text.includes("Start lost")) &&
      setupFailures.length === lost.length &&
      setupFailures.every((event) => "error" in event && event.error === "start_failed"),
    { alerts, setupFailures },
  );

  clock.now = NOW + 5 * MINUTE;
  await Effect.runPromise(service.tick(clock.now));
  await Promise.all(scheduled.splice(0));
  check(
    "a later tick fails a start that passed the limit since, with no second alert for the earlier ones",
    alerts.length === lost.length + 1 && failed("recent-starting") && alerts.at(-1)?.includes("recent-s") === true,
    alerts,
  );
  const accepted = ["provider-limit", "busy-provider-limit"].map(row);
  check(
    "a provider limit wait that goes through after the limit is not failed, also when boat already resumes",
    accepted.every((value) => value?.observed_state === "waking" && value.observed_error === null),
    accepted,
  );

  const webhook = async (serverId: string, type: string, state: string) => {
    const body = JSON.stringify({
      type,
      createdAt: new Date(clock.now).toISOString(),
      data: { state, sandbox: { id: `bx_${serverId}` } },
    });
    await Effect.runPromise(service.handleWebhook(await signedWebhook(body, `delivery-${serverId}`, clock.now)));
  };
  clock.now = NOW + 10 * MINUTE;
  const lostWakingStart = row("lost-waking")?.start_requested_at;
  await webhook("lost-waking", "sandbox.archived", "archived");
  await Promise.all(scheduled.splice(0));
  await Effect.runPromise(service.tick(clock.now));
  await Promise.all(scheduled.splice(0));
  const asleep = row("lost-waking");
  check(
    "a failed start whose machine is archived sleeps, so the keep-alive start finds it, and does not start again",
    asleep?.desired_state === "idle" &&
      asleep.observed_state === "stopped" &&
      asleep.observed_error === null &&
      asleep.start_requested_at === lostWakingStart &&
      alerts.length === lost.length + 1,
    { asleep, alerts },
  );
  await webhook("lost-schedule", "sandbox.archived", "archived");
  await Promise.all(scheduled.splice(0));
  check(
    "a failed cron start whose machine is archived starts again",
    row("lost-schedule")?.observed_state === "waking" && row("lost-schedule")?.start_requested_at === clock.now,
    row("lost-schedule"),
  );
  await webhook("lost-creating", "sandbox.ready", "running");
  await Promise.all(scheduled.splice(0));
  check(
    "a failed start whose machine becomes usable later is running again",
    row("lost-creating")?.observed_state === "running",
    row("lost-creating"),
  );

  const woken = await Effect.runPromise(service.wake(OWNER, "lost-starting"));
  await Promise.all(scheduled.splice(0));
  check(
    "Retry on a failed start starts the machine again with a new start time",
    woken.state === "waking" && row("lost-starting")?.start_requested_at === clock.now,
    { state: woken.state, row: row("lost-starting") },
  );

  machines.set("bx_late-running", "running");
  machines.set("bx_late-archived", "archived");
  machines.set("bx_late-archived-schedule", "archived");
  machines.set("bx_late-retried", "archived");
  duringRead = async (id) => {
    if (id !== "bx_late-running") return;
    duringRead = null;
    await Effect.runPromise(service.wake(OWNER, "late-retried"));
    clock.now += 1_000;
  };
  reads.length = 0;
  for (const minutes of [25, 30]) {
    clock.now = NOW + minutes * MINUTE;
    await Effect.runPromise(service.tick(clock.now));
    await Promise.all(scheduled.splice(0));
  }
  const late = ["late-running", "late-archived", "late-archived-schedule"].map(row);
  check(
    "with no webhook, the cron finds that the machine of a failed start runs or is archived",
    late[0]?.observed_state === "running" &&
      late[1]?.desired_state === "idle" &&
      late[1].observed_state === "stopped" &&
      late[2]?.observed_state === "waking",
    late,
  );
  check(
    "a Retry while the cron reads the machine of a failed start is kept",
    row("late-retried")?.desired_state === "running" && row("late-retried")?.observed_state === "waking",
    row("late-retried"),
  );
  check(
    "the cron reads a machine that still does not start once in 10 minutes and keeps the failure",
    failed("lost-busy-resume") && reads.filter((id) => id === "bx_lost-busy-resume").length === 1,
    { row: row("lost-busy-resume"), reads },
  );
}

let passed = false;
try {
  const inUse = await runWith({ desired: "running", observed: "running", stop: "failing", caller: "client" });
  check("a client wake during a failing stop reads the server as stopping", state(inUse.row) === "stopping", inUse);
  check("the wake logs that the stop fails", inUse.warned, inUse);
  check(
    "the wake sends no resume, no stop and no forced stop",
    inUse.resumes.length === 0 && inUse.stops.length === 0,
    inUse,
  );
  check("the wake still sends the start command of a failed stop", failedStopStart(inUse.commands), inUse);
  check("the wake does not fail", inUse.failure === null, inUse);

  const again = await runWith({ desired: "running", observed: "stopping", stop: "failing", caller: "client" });
  check("a later client wake of a stopping server still sends the start command", heldWithStart(again), again);

  const route = await runWith({ desired: "running", observed: "stopping", stop: "failing", caller: "route" });
  check("a connector event during a failing stop sends the start command", heldWithStart(route), route);

  const sleeping = await runWith({ desired: "idle", observed: "running", stop: "failing", caller: "client" });
  check(
    "a client wake of a sleeping server during a failing stop is held the same way",
    heldWithStart(sleeping),
    sleeping,
  );

  for (const desired of ["running", "idle"] as const) {
    const cron = await runWith({ desired, observed: "stopping", stop: "failing", caller: "cron" });
    check(
      `the cron keeps a failing stop (desired ${desired}) stopping, logs it, and sends nothing to boat`,
      cron.resumes.length === 0 &&
        cron.stops.length === 0 &&
        cron.commands.length === 0 &&
        cron.warned &&
        state(cron.row) === "stopping",
      cron,
    );
  }

  const stale = await runWith({
    desired: "running",
    observed: "stopping",
    observedError: "provider_error",
    stop: "failing",
    caller: "cron",
  });
  check(
    "a failing stop clears an old provider error",
    isDynamicRecord(stale.row) && stale.row.observed_error === null && state(stale.row) === "stopping",
    stale,
  );

  const webhook = await runWith({ desired: "running", observed: "stopping", stop: "failing", caller: "webhook" });
  check(
    "a ready webhook for a stopping server asks boat and keeps the failing stop",
    webhook.failure === null &&
      webhook.reads.length === 1 &&
      webhook.warned &&
      state(webhook.row) === "stopping" &&
      webhook.resumes.length === 0,
    webhook,
  );

  const unknown = await runWith({ desired: "running", observed: "running", stop: "unknown", caller: "client" });
  check(
    "a stop with an unknown form does not fail the wake, and the server runs",
    unknown.failure === null && !unknown.warned && state(unknown.row) === "running",
    unknown,
  );

  const finishing = await runWith({ desired: "running", observed: "running", stop: "pending", caller: "client" });
  check(
    "a stop that boat still does gets no resume, no command and no warning",
    finishing.resumes.length === 0 &&
      finishing.commands.length === 0 &&
      !finishing.warned &&
      state(finishing.row) === "stopping",
    finishing,
  );

  await workerFailsLostStarts();

  passed = checks.every((item) => item.passed);
} finally {
  await mkdir(OUT, { recursive: true });
  await writeFile(join(OUT, "report.json"), `${JSON.stringify({ passed, checks }, null, 2)}\n`);
}
for (const item of checks) console.log(`${item.passed ? "ok  " : "FAIL"} ${item.name}`);
console.log(`Report: ${join(OUT, "report.json")}`);
if (!passed) process.exit(1);
