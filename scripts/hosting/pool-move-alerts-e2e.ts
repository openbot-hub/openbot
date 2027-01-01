import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { isDeepStrictEqual } from "node:util";
import { z } from "zod";
import { BACKEND_TEAM_ROLE_ID } from "../../apps/auth-api/src/server/hosted-pool-alert";

const root = resolve(import.meta.dirname, "../..");
const out = join(root, ".openbot-build", "pool-move-alerts-e2e");
const migrations = join(root, "apps/auth-api/migrations");
const WEBHOOK = "https://discord.example.test/hook-secret";
const SERVER = "11111111-2222-4333-8444-555555555555";
const OLD = "contabo:101";
const NEW = "leaseweb:103";
const SECOND_OLD = "contabo:102";
const OLD_ADDRESS = "192.0.2.1";
const NEW_ADDRESS = "192.0.2.3";
const RUN_LIMIT_MS = 90_000;
const CURRENT_KEY = "current";
const EARLIER_KEY = "earlier";
const OTHER_SERVER = "99999999-2222-4333-8444-555555555555";
const keyName = (host: string, server: string) => `openbot-${host.replace(":", "-")}-${server}`;

const wrangler = `import { existsSync, rmSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
const sql = process.argv.find(arg => arg.startsWith("--command=")).slice("--command=".length);
const db = new DatabaseSync(process.env.DB_FILE, { timeout: 10000 });
try {
  const results = db.prepare(sql).all();
  const answerIsLost = join(process.env.HOME, "stop-answer-is-lost");
  if (sql.includes("SET observed_state = 'stopping'") && existsSync(answerIsLost)) {
    rmSync(answerIsLost);
    throw new Error("The answer is lost.");
  }
  process.stdout.write(JSON.stringify([{ results }]));
} catch (error) {
  process.stdout.write(JSON.stringify({ error: { text: error.message } }));
  process.exitCode = 1;
}
`;

const provider = `import { appendFileSync, existsSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const home = process.env.HOME;
const fails = (name) => existsSync(join(home, name));
const page = (data) => Response.json({ data, _pagination: { totalPages: 1 } });
globalThis.fetch = async (input, init = {}) => {
  const url = new URL(input);
  const method = init.method ?? "GET";
  if (url.href === "${WEBHOOK}") {
    if (fails("discord-fails")) return new Response(null, { status: 500 });
    appendFileSync(join(home, "alerts"), JSON.stringify(JSON.parse(init.body)) + "\\n");
    return new Response(null, { status: 204 });
  }
  if (url.host === "auth.contabo.com") return Response.json({ access_token: "token", expires_in: 300 });
  if (url.host === "api.contabo.com") {
    if (url.pathname === "/v1/secrets") {
      return method === "GET" ? page([]) : Response.json({ data: [{ secretId: 1, name: "key" }] });
    }
    if (url.pathname === "/v1/compute/images") return page([{ imageId: "image", name: "ubuntu-26.04" }]);
    const instance = Number(/^\\/v1\\/compute\\/instances\\/(\\d+)$/.exec(url.pathname)?.[1]);
    if (instance && method === "PUT") {
      if (fails("erase-fails")) return new Response(null, { status: 500 });
      writeFileSync(join(home, "reinstalled-192.0.2." + (instance - 100)), "");
      return Response.json({ data: [{}] });
    }
    if (instance) {
      if (fails("contabo-fails")) return new Response(null, { status: 403 });
      return Response.json({ data: [{ instanceId: instance, displayName: "pool-0123456789ab", region: "EU",
        productId: "V153", status: "running", ipConfig: { v4: { ip: "192.0.2." + (instance - 100) } } }] });
    }
  }
  const vps = Number(/^\\/publicCloud\\/v1\\/vps\\/(\\d+)$/.exec(url.pathname)?.[1]);
  if (vps) {
    return Response.json({ id: String(vps), datacenter: "AMS-01", pack: "Leaseweb VPS 2", reference: "pool",
      state: "RUNNING", ips: [{ ip: "192.0.2." + (vps - 100), version: 4, mainIp: true }] });
  }
  throw new Error("Unexpected request " + method + " " + url.host + url.pathname);
};
`;

const ssh = `import { DatabaseSync } from "node:sqlite";
import { appendFileSync, existsSync, readdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const knownFile = join(process.env.HOME, "known-hosts.json");
const known = JSON.parse(readFileSync(knownFile, "utf8"));
const alias = process.argv.find((arg) => arg.startsWith("HostKeyAlias="))?.slice("HostKeyAlias=".length);
const name = alias ?? process.argv.at(-2).slice("root@".length);
if ((known[name] ?? "${CURRENT_KEY}") !== "${CURRENT_KEY}") {
  process.stderr.write("Host key verification failed.\\n");
  process.exit(255);
}
if (known[name] === undefined) {
  writeFileSync(knownFile + process.pid, JSON.stringify({ ...known, [name]: "${CURRENT_KEY}" }));
  renameSync(knownFile + process.pid, knownFile);
}
const command = process.argv.at(-1);
const number = Number(process.argv.at(-2).split(".").at(-1));
const source = number < 3 || number > 6;
const pause = (milliseconds) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, milliseconds);
const meet = (name) => {
  writeFileSync(join(process.env.HOME, name + "-" + number), "");
  const end = Date.now() + 30000;
  while (readdirSync(process.env.HOME).filter((file) => file.startsWith(name + "-")).length < 2) {
    if (Date.now() > end) {
      process.stderr.write("No other move runs at the same time.\\n");
      process.exit(1);
    }
    pause(50);
  }
};
const fails = (name) => existsSync(join(process.env.HOME, name));
const update = (sql) => new DatabaseSync(process.env.DB_FILE, { timeout: 10000 }).exec(sql);
const answer = (text) => process.stdout.write(text + "\\n");
const mark = (name) => writeFileSync(join(process.env.HOME, name), "");
const step = /move-from-boat\\.sh (export-live \\d|import-live|export-rest|export -|import|update|discard)/.exec(command)?.[1];
if (step) {
  const row = new DatabaseSync(process.env.DB_FILE).prepare("SELECT * FROM hosted_servers").get();
  const minutes = row.move_due_at ? Math.round((row.move_due_at - Date.now()) / 60000) : "none";
  appendFileSync(join(process.env.HOME, "steps"), step + " " + row.observed_state + " " + minutes + "\\n");
}
const updated = source ? fails("server-updates") && fails("copied-live") : fails("target-updated");
if (command.includes("X-AppImage-Version")) {
  answer(["version=" + (source && fails("state-fails") ? "" : updated ? "0.91.0" : !source && fails("target-is-old") ? "0.89.0" : "0.90.0"), "user=user", "ids=1000:1000",
    "enabled=disabled", "data=" + (source ? "yes" : "no"), "hostkey=ssh-ed25519 AAAAhost"].join("\\n"));
} else if (step?.startsWith("export-live")) {
  if (fails("live-copy-fails")) process.exit(1);
  if (fails("customer-changes-plan")) update("UPDATE hosted_servers SET plan = 'pro'");
  mark("copied-live");
} else if (step === "update") {
  const inRollout = !fails("target-is-old") || command.includes("update --requested");
  if (!fails("update-fails") && inRollout) mark("target-updated");
} else if (command.startsWith("date +%s >/var/lib/openbot-move-failed")) {
  mark("failed-before");
} else if (command.includes("export -") || step === "export-rest") {
  if (fails("customer-stops")) update("UPDATE hosted_servers SET desired_state = 'stopped'");
  if (fails("export-fails")) process.exit(1);
  if (fails("second-request-arrives")) update("UPDATE hosted_servers SET move_requested_at = 2 WHERE operator_host = '${SECOND_OLD}' AND move_started_at IS NULL");
  if (fails("copies-meet")) meet("copy");
  if (fails("first-move-is-killed") && number === 1) process.kill(process.ppid, "SIGKILL");
  if (fails("copies-are-counted")) {
    appendFileSync(join(process.env.HOME, "copies"), "start\\n");
    pause(1500);
    appendFileSync(join(process.env.HOME, "copies"), "end\\n");
  }
} else if (command.includes("started=0")) {
  if (fails("restart-fails")) process.exit(1);
} else if (command.includes("du -sb")) {
  if (fails("reservations-meet")) meet("reservation");
  if (fails("machine-is-offered-again")) update("UPDATE operator_hosts SET assign_token_hash = 'again', seen_at = NULL WHERE host_id = '${NEW}'");
  answer(fails("large") ? "96000000000" : "1000000");
}
else if (command.startsWith("df -B1 --output=avail /var/lib ") && fails("space-check-fails")) process.exit(255);
else if (command.includes("df -B1")) answer(source && fails("source-is-full") ? "1000000" : "1000000000000");
else if (command.includes("ssh-keygen -q")) answer("ssh-ed25519 AAAAdirect openbot-move");
else if (command.includes("is-active")) answer("active");
else if (command.startsWith("cat /var/lib/openbot-move-report")) answer("members=10 10\\nfinished=1");
else if (command.includes("openbot-move-failed ]")) answer(fails("failed-before") ? "yes" : "no");
else if (command.includes("move-from-boat.sh offer")) update("UPDATE operator_hosts SET seen_at = unixepoch() * 1000 WHERE host_id = '" + /offer (\\S+)/.exec(command)[1] + "'");
else if (command === "bash -s") answer("checked=yes\\ncontainers=" + (source && fails("has-containers") ? 2 : 0));
`;

const sshKeygen = `import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [option, name] = process.argv.slice(2);
if (option === "-R") {
  const file = join(process.env.HOME, "known-hosts.json");
  const known = JSON.parse(readFileSync(file, "utf8"));
  delete known[name];
  writeFileSync(file, JSON.stringify(known));
}
`;

const knownHostsSchema = z.record(z.string(), z.string());

interface Scenario {
  name: string;
  faults?: string[];
  setup?: string;
  runs?: number;
  apply?: boolean;
  clearAfterFirst?: string;
  known?: Record<string, string>;
  knownAfter?: Record<string, string>;
  exit: number;
  host: string;
  alerts: string[][];
  steps?: string[];
  requested?: boolean;
}

const LIVE_STEPS = [
  "export-live 1 running 230",
  "import-live running 230",
  "export-live 2 running 230",
  "import-live running 230",
];

const scenarios: Scenario[] = [
  {
    name: "a good move of a large server, which stops for the last copy only",
    faults: ["large"],
    exit: 0,
    host: NEW,
    alerts: [["🚚 **Moved**", NEW, "96.0 GB copied while the server ran", "offline", `${OLD} free`]],
    steps: [...LIVE_STEPS, "export-rest stopping 30", "import stopping 30"],
  },
  {
    name: "a large server on an account database with no move limit",
    faults: ["large"],
    setup: "ALTER TABLE hosted_servers DROP COLUMN move_due_at",
    exit: 0,
    host: NEW,
    alerts: [["🚚 **Moved**", NEW, `${OLD} free`]],
    steps: [...LIVE_STEPS, "export-rest stopping 30", "import stopping 30"].map((step) =>
      step.replace(/\d+$/u, "none"),
    ),
  },
  {
    name: "a large server on a machine with no space for the file lists",
    faults: ["large", "source-is-full"],
    exit: 0,
    host: NEW,
    alerts: [["🚚 **Moved**", NEW, "copied directly", `${OLD} free`]],
    steps: ["export - stopping 230", "import stopping 230"],
  },
  {
    name: "a live copy that fails, and a second run that stops the server",
    faults: ["large", "live-copy-fails"],
    clearAfterFirst: "live-copy-fails",
    runs: 2,
    exit: 0,
    host: NEW,
    alerts: [
      ["⚠️ **Move failed**", `stayed online on ${OLD}`, "one more time"],
      ["🚚 **Moved**", NEW, "copied directly"],
    ],
    steps: ["export-live 1 running 230", "discard running 230", "export - stopping 230", "import stopping 230"],
  },
  {
    name: "a server that installs an update during its live copy",
    faults: ["large", "server-updates"],
    exit: 0,
    host: NEW,
    alerts: [["🚚 **Moved**", NEW]],
    steps: [...LIVE_STEPS, "update running 230", "export-rest stopping 30", "import stopping 30"],
  },
  {
    name: "a server that installs an update that the new machine does not get",
    faults: ["large", "server-updates", "update-fails"],
    exit: 1,
    host: OLD,
    alerts: [["⚠️ **Move failed**", `stayed online on ${OLD}`]],
    steps: [...LIVE_STEPS, "update running 230", "discard running 230"],
  },
  {
    name: "a new machine with an older release that the staged rollout does not include",
    faults: ["target-is-old"],
    exit: 0,
    host: NEW,
    alerts: [["🚚 **Moved**", NEW, `${OLD} free`]],
    steps: ["update running none", "export - stopping 30", "import stopping 30"],
  },
  {
    name: "a new machine with an older release that does not update",
    faults: ["target-is-old", "update-fails"],
    runs: 2,
    exit: 0,
    host: OLD,
    alerts: [
      [
        "⏳ **Move waits**",
        "1 ready VPS02, but the move can use none of them",
        `${NEW} has OpenBot 0.89.0, older than 0.90.0 of the server`,
      ],
    ],
    steps: ["update running none", "update running none"],
    requested: true,
  },
  {
    name: "a last copy that fails after the live copy",
    faults: ["large", "export-fails"],
    exit: 1,
    host: OLD,
    alerts: [["⚠️ **Move failed**", `${OLD} runs it again`]],
    steps: [...LIVE_STEPS, "export-rest stopping 30", "discard stopping 30"],
  },
  {
    name: "a customer who changes the plan during the live copy",
    faults: ["large", "customer-changes-plan"],
    exit: 0,
    host: OLD,
    alerts: [],
    steps: [...LIVE_STEPS, "discard running 30"],
    requested: false,
  },
  {
    name: "a lost answer of the account database before the server stops",
    faults: ["large", "stop-answer-is-lost"],
    exit: 1,
    host: OLD,
    alerts: [["⚠️ **Move failed**", `the server stays on ${OLD}`]],
    steps: [...LIVE_STEPS, "discard stopping 30"],
    requested: true,
  },
  {
    name: "a machine that does not answer the check for free space",
    faults: ["large", "space-check-fails"],
    exit: 0,
    host: NEW,
    alerts: [["🚚 **Moved**", NEW, "copied directly"]],
    steps: ["export - stopping 230", "import stopping 230"],
  },
  {
    name: "a good move",
    exit: 0,
    host: NEW,
    knownAfter: { [keyName(NEW, SERVER)]: CURRENT_KEY },
    alerts: [["🚚 **Moved**", NEW, "offline", `${OLD} free`]],
  },
  {
    name: "a new machine that was reinstalled after an earlier contact",
    known: { [NEW_ADDRESS]: EARLIER_KEY, [keyName(NEW, SERVER)]: EARLIER_KEY },
    exit: 0,
    host: NEW,
    knownAfter: { [keyName(NEW, SERVER)]: CURRENT_KEY },
    alerts: [["🚚 **Moved**", NEW, `${OLD} free`]],
  },
  {
    name: "an old machine that was reinstalled before it got this server",
    known: { [OLD_ADDRESS]: EARLIER_KEY, [keyName(OLD, OTHER_SERVER)]: EARLIER_KEY },
    exit: 0,
    host: NEW,
    knownAfter: { [keyName(OLD, OTHER_SERVER)]: EARLIER_KEY, [keyName(NEW, SERVER)]: CURRENT_KEY },
    alerts: [["🚚 **Moved**", NEW, `${OLD} free`]],
  },
  {
    name: "an old machine with a new host key while it has this server",
    known: { [keyName(OLD, SERVER)]: EARLIER_KEY },
    exit: 1,
    host: OLD,
    knownAfter: { [keyName(OLD, SERVER)]: EARLIER_KEY },
    alerts: [["⚠️ **Move failed**", `the server stays on ${OLD}`]],
  },
  {
    name: "a copy that fails",
    faults: ["export-fails"],
    exit: 1,
    host: OLD,
    alerts: [["⚠️ **Move failed**", `${OLD} runs it again`]],
  },
  {
    name: "a copy that fails and OpenBot that does not start again",
    faults: ["export-fails", "restart-fails"],
    exit: 1,
    host: OLD,
    alerts: [["⚠️ **Move failed**", `OpenBot did not start again on ${OLD}`]],
  },
  {
    name: "an error before the server stops, in two runs",
    faults: ["state-fails"],
    runs: 2,
    exit: 1,
    host: OLD,
    alerts: [["⚠️ **Move failed**", `the server stays on ${OLD}`, "did not give the OpenBot version"]],
  },
  {
    name: "two different errors before the server stops",
    faults: ["contabo-fails", "state-fails"],
    clearAfterFirst: "contabo-fails",
    runs: 2,
    exit: 1,
    host: OLD,
    alerts: [
      ["⚠️ **Move failed**", `the server stays on ${OLD}`, "403"],
      ["⚠️ **Move failed**", `the server stays on ${OLD}`, "did not give the OpenBot version"],
    ],
  },
  {
    name: "an alert that Discord refuses the first time",
    faults: ["state-fails", "discord-fails"],
    clearAfterFirst: "discord-fails",
    runs: 2,
    exit: 1,
    host: OLD,
    alerts: [["⚠️ **Move failed**", `the server stays on ${OLD}`]],
  },
  {
    name: "a good move with an old machine that is not erased",
    faults: ["erase-fails"],
    exit: 1,
    host: NEW,
    alerts: [["⚠️ **Move check**", `the server is on ${NEW}`, `examine ${OLD}`]],
  },
  {
    name: "a customer who stops the server during the move",
    faults: ["customer-stops"],
    exit: 0,
    host: OLD,
    alerts: [["⚠️ **Move failed**", "changed during its move", OLD]],
  },
  {
    name: "no ready machine, in two runs",
    setup: "UPDATE operator_hosts SET assign_token_hash = NULL",
    runs: 2,
    exit: 0,
    host: OLD,
    alerts: [["⏳ **Move waits**", "no ready VPS02"]],
  },
  {
    name: "data that the move does not copy",
    faults: ["has-containers"],
    exit: 0,
    host: OLD,
    alerts: [["⏳ **Move waits**", "does not copy"]],
  },
  {
    name: "a wait that the customer did not request",
    faults: ["has-containers"],
    setup: "UPDATE hosted_servers SET move_requested_at = NULL, last_active_at = 1",
    exit: 0,
    host: OLD,
    alerts: [],
  },
  {
    name: "a run without --apply",
    setup: "UPDATE operator_hosts SET assign_token_hash = NULL",
    apply: false,
    exit: 0,
    host: OLD,
    alerts: [],
  },
];

interface ParallelServer {
  id: string;
  old: string;
  setup?: string;
}

interface ParallelScenario {
  name: string;
  faults: string[];
  servers: ParallelServer[];
  free: string[];
  interval?: number;
  exit: number;
  moved: string[];
  stays?: string[];
  alerts: { server: string; parts: string[] }[];
  copiesAtOnce?: number;
  eitherMoves?: boolean;
}

const NOT_REQUESTED = "move_requested_at = NULL, last_active_at = 1";
const first: ParallelServer = { id: SERVER, old: OLD };
const second: ParallelServer = { id: "22222222-2222-4333-8444-555555555555", old: SECOND_OLD };
const third: ParallelServer = { id: "33333333-2222-4333-8444-555555555555", old: "contabo:107" };
const fourth: ParallelServer = { id: "44444444-2222-4333-8444-555555555555", old: "contabo:108" };
const FREE = [NEW, "leaseweb:104", "leaseweb:105", "leaseweb:106"];

const parallelScenarios: ParallelScenario[] = [
  {
    name: "two requested servers that move at the same time",
    faults: ["copies-meet"],
    servers: [first, second],
    free: FREE.slice(0, 2),
    exit: 0,
    moved: [first.id, second.id],
    alerts: [
      { server: first.id, parts: ["🚚 **Moved**", `${first.old} free`] },
      { server: second.id, parts: ["🚚 **Moved**", `${second.old} free`] },
    ],
  },
  {
    name: "two moves that take the only ready machine at the same time",
    faults: ["reservations-meet"],
    servers: [first, second],
    free: [NEW],
    exit: 0,
    moved: [],
    alerts: [],
    eitherMoves: true,
  },
  {
    name: "a machine that another move offers again at the same time",
    faults: ["machine-is-offered-again"],
    servers: [first],
    free: [NEW],
    exit: 0,
    moved: [],
    stays: [first.id],
    alerts: [{ server: first.id, parts: ["⏳ **Move waits**", "no ready VPS02 in the pool"] }],
  },
  {
    name: "a requested server before an older server that nobody asked to move",
    faults: [],
    servers: [
      { ...first, setup: `${NOT_REQUESTED}, updated_at = 1` },
      { ...second, setup: "updated_at = 2" },
    ],
    free: [NEW],
    exit: 0,
    moved: [second.id],
    stays: [first.id],
    alerts: [{ server: second.id, parts: ["🚚 **Moved**"] }],
  },
  {
    name: "a request that arrives while another server moves",
    faults: ["second-request-arrives", "copies-meet"],
    servers: [first, { ...second, setup: "move_requested_at = NULL, last_active_at = unixepoch() * 1000" }],
    free: FREE.slice(0, 2),
    interval: 500,
    exit: 0,
    moved: [first.id, second.id],
    alerts: [
      { server: first.id, parts: ["🚚 **Moved**"] },
      { server: second.id, parts: ["🚚 **Moved**"] },
    ],
  },
  {
    name: "a signal that stops one of two moves",
    faults: ["copies-meet", "first-move-is-killed"],
    servers: [first, second],
    free: FREE.slice(0, 2),
    exit: 1,
    moved: [second.id],
    stays: [first.id],
    alerts: [
      { server: first.id, parts: ["🔴 **Move crashed**", "SIGKILL", `examine ${first.old} now`] },
      { server: second.id, parts: ["🚚 **Moved**"] },
    ],
  },
  {
    name: "four requested servers, three at the same time",
    faults: ["copies-are-counted"],
    servers: [first, second, third, fourth],
    free: FREE,
    exit: 0,
    moved: [first.id, second.id, third.id, fourth.id],
    alerts: [first, second, third, fourth].map(({ id }) => ({ server: id, parts: ["🚚 **Moved**"] })),
    copiesAtOnce: 3,
  },
  {
    name: "three servers that nobody asked to move, with one place kept for a request",
    faults: ["copies-are-counted"],
    servers: [first, second, third].map((server) => ({ ...server, setup: NOT_REQUESTED })),
    free: FREE,
    exit: 0,
    moved: [first.id, second.id, third.id],
    alerts: [first, second, third].map(({ id }) => ({ server: id, parts: ["🚚 **Moved**"] })),
    copiesAtOnce: 2,
  },
];

function execute(dir: string, file: string, apply: boolean, interval?: number) {
  return new Promise<{ exit: number | null; output: string }>((done, fail) => {
    const child = spawn(
      process.execPath,
      [
        "--no-env-file",
        "--preload",
        join(dir, "provider.js"),
        join(import.meta.dirname, "leaseweb-pool.ts"),
        "moves",
        `--keys=${join(dir, "operator-keys")}`,
        ...(apply ? ["--apply"] : []),
      ],
      {
        env: {
          HOME: dir,
          STATE_DIRECTORY: join(dir, "state"),
          PATH: `${dir}:/usr/bin:/bin`,
          BUN: process.execPath,
          DB_FILE: file,
          LEASEWEB_API_KEY_NL: "test",
          CONTABO_CLIENT_ID: "test",
          CONTABO_CLIENT_SECRET: "test",
          CONTABO_API_USER: "test",
          CONTABO_API_PASSWORD: "test",
          OPERATOR_KEYS_HOST: "root@core.example.test",
          HOSTED_POOL_ALERT_WEBHOOK_URL: WEBHOOK,
          ...(interval === undefined ? {} : { POOL_MOVES_INTERVAL_MS: String(interval) }),
        },
        timeout: RUN_LIMIT_MS,
      },
    );
    let output = "";
    child.stdout.on("data", (chunk) => {
      output += chunk;
    });
    child.stderr.on("data", (chunk) => {
      output += chunk;
    });
    child.on("error", fail);
    child.on("close", (exit) => done({ exit, output }));
  });
}

function prepareFolder(dir: string, db: DatabaseSync, faults: readonly string[], known: Record<string, string> = {}) {
  for (const name of readdirSync(migrations).sort()) db.exec(readFileSync(join(migrations, name), "utf8"));
  db.exec("PRAGMA journal_mode = WAL");
  const key = "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA operator";
  const script = (name: string, body: string) =>
    writeFileSync(join(dir, name), `#!/bin/sh\n${body}\n`, { mode: 0o700 });
  writeFileSync(join(dir, "provider.js"), provider);
  writeFileSync(join(dir, "wrangler.js"), wrangler);
  writeFileSync(join(dir, "ssh.js"), ssh);
  writeFileSync(join(dir, "operator-keys"), `${key}\n`);
  script("bunx", 'exec "$BUN" --no-env-file "$HOME/wrangler.js" "$@"');
  script(
    "ssh",
    `case "$*" in *core.example.test*) echo '${key}'; exit 0;; esac\nexec "$BUN" --no-env-file "$HOME/ssh.js" "$@"`,
  );
  script("ssh-add", `echo '${key}'`);
  writeFileSync(join(dir, "ssh-keygen.js"), sshKeygen);
  writeFileSync(join(dir, "known-hosts.json"), JSON.stringify(known));
  script("ssh-keygen", 'exec "$BUN" --no-env-file "$HOME/ssh-keygen.js" "$@"');
  script(
    "ssh-keyscan",
    'for address; do :; done\nif [ -e "$HOME/reinstalled-$address" ]; then echo "host new key"; else echo "host old key"; fi',
  );
  for (const fault of faults) writeFileSync(join(dir, fault), "");
}

function readAlerts(dir: string): { content: string; allowed_mentions: unknown }[] {
  const file = join(dir, "alerts");
  return existsSync(file)
    ? readFileSync(file, "utf8")
        .trim()
        .split("\n")
        .map((line) => JSON.parse(line))
    : [];
}

const mentionsTeamWhenNeeded = ({ content, allowed_mentions }: { content: string; allowed_mentions: unknown }) =>
  content.startsWith("🚚")
    ? isDeepStrictEqual(allowed_mentions, { parse: [] })
    : content.startsWith(`<@&${BACKEND_TEAM_ROLE_ID}> `) &&
      isDeepStrictEqual(allowed_mentions, { parse: [], roles: [BACKEND_TEAM_ROLE_ID] });

async function run(scenario: Scenario) {
  const dir = mkdtempSync(join(out, "case-"));
  const file = join(dir, "pool.db");
  const db = new DatabaseSync(file);
  try {
    prepareFolder(dir, db, scenario.faults ?? [], scenario.known);
    db.exec(`
      INSERT INTO users(id, identity_key, email, created_at, updated_at) VALUES ('owner', 'owner', 'owner@example.test', 1, 1);
      INSERT INTO operator_hosts(host_id, location, product, added_at, assign_token_hash, seen_at) VALUES
        ('${OLD}', 'CEU-01', 'VPS01', 1, NULL, NULL),
        ('${NEW}', 'AMS-01', 'VPS02', 1, 'ready', unixepoch() * 1000);
      INSERT INTO hosted_servers(server_id, owner_user_id, name, operator_host, size, plan, billing_interval, currency,
        desired_state, observed_state, idempotency_key, move_requested_at, created_at, updated_at)
      VALUES ('${SERVER}', 'owner', 'Moving', '${OLD}', 'default', 'standard', 'month', 'eur',
        'running', 'running', 'moving', 1, 1, 1);
      ${scenario.setup ?? ""};
    `);

    let result = await execute(dir, file, scenario.apply ?? true);
    let output = result.output;
    if (scenario.clearAfterFirst) rmSync(join(dir, scenario.clearAfterFirst));
    for (let index = 1; index < (scenario.runs ?? 1); index += 1) {
      result = await execute(dir, file, scenario.apply ?? true);
      output += result.output;
    }
    const messages = readAlerts(dir);
    const alerts = messages.map(({ content }) => content);
    const row = db
      .prepare("SELECT operator_host, observed_state, move_started_at, move_requested_at FROM hosted_servers")
      .get();
    const stepsFile = join(dir, "steps");
    const steps = existsSync(stepsFile) ? readFileSync(stepsFile, "utf8").trim().split("\n") : [];
    const known = knownHostsSchema.parse(JSON.parse(readFileSync(join(dir, "known-hosts.json"), "utf8")));
    const passed =
      result.exit === scenario.exit &&
      (scenario.knownAfter === undefined || isDeepStrictEqual(known, scenario.knownAfter)) &&
      row?.operator_host === scenario.host &&
      (scenario.requested === undefined || (row.move_requested_at !== null) === scenario.requested) &&
      (scenario.steps === undefined ||
        (isDeepStrictEqual(steps, scenario.steps) &&
          row.move_started_at === null &&
          row.observed_state !== "stopping")) &&
      alerts.length === scenario.alerts.length &&
      scenario.alerts.every((parts, index) =>
        [SERVER.slice(0, 8), "standard server", "VPS01 → VPS02", ...parts].every((part) =>
          alerts[index]?.includes(part),
        ),
      ) &&
      messages.every(mentionsTeamWhenNeeded) &&
      alerts.every((alert) => !alert.includes("Command failed")) &&
      !output.includes("hook-secret");
    return {
      name: scenario.name,
      passed,
      exit: result.exit,
      host: row?.operator_host,
      known,
      alerts,
      ...(scenario.steps === undefined ? {} : { steps }),
      ...(passed ? {} : { output }),
    };
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

function copiesAtOnce(dir: string) {
  const file = join(dir, "copies");
  let now = 0;
  let most = 0;
  for (const line of existsSync(file) ? readFileSync(file, "utf8").trim().split("\n") : []) {
    now += line === "start" ? 1 : -1;
    most = Math.max(most, now);
  }
  return most;
}

async function runParallel(scenario: ParallelScenario) {
  const dir = mkdtempSync(join(out, "case-"));
  const file = join(dir, "pool.db");
  const db = new DatabaseSync(file);
  try {
    prepareFolder(dir, db, scenario.faults);
    db.exec(
      "INSERT INTO users(id, identity_key, email, created_at, updated_at) VALUES ('owner', 'owner', 'owner@example.test', 1, 1)",
    );
    for (const host of scenario.free) {
      db.exec(`INSERT INTO operator_hosts(host_id, location, product, added_at, assign_token_hash, seen_at)
        VALUES ('${host}', 'AMS-01', 'VPS02', 1, 'ready', unixepoch() * 1000)`);
    }
    for (const { id, old, setup } of scenario.servers) {
      db.exec(`INSERT INTO operator_hosts(host_id, location, product, added_at) VALUES ('${old}', 'CEU-01', 'VPS01', 1);
        INSERT INTO hosted_servers(server_id, owner_user_id, name, operator_host, size, plan, billing_interval, currency,
          desired_state, observed_state, idempotency_key, move_requested_at, created_at, updated_at)
        VALUES ('${id}', 'owner', 'Moving', '${old}', 'default', 'standard', 'month', 'eur',
          'running', 'running', '${id}', 1, 1, 1);
        ${setup === undefined ? "" : `UPDATE hosted_servers SET ${setup} WHERE server_id = '${id}'`};`);
    }
    const result = await execute(dir, file, true, scenario.interval);
    const messages = readAlerts(dir);
    const alerts = messages.map(({ content }) => content);
    const hosts = new Map(
      z
        .array(z.object({ server_id: z.string(), operator_host: z.string() }))
        .parse(db.prepare("SELECT server_id, operator_host FROM hosted_servers").all())
        .map((row) => [row.server_id, row.operator_host]),
    );
    const moved = scenario.servers.filter(({ id }) => scenario.free.includes(hosts.get(id) ?? ""));
    const waits = scenario.servers.filter(({ id, old }) => hosts.get(id) === old);
    const oneTookTheMachine =
      moved.length === 1 &&
      waits.length === 1 &&
      alerts.length === 2 &&
      alerts.some((alert) => alert.includes("🚚 **Moved**") && alert.includes(moved[0]?.id.slice(0, 8) ?? "-")) &&
      alerts.some(
        (alert) => alert.includes("no ready VPS02 in the pool") && alert.includes(waits[0]?.id.slice(0, 8) ?? "-"),
      );
    const expected =
      isDeepStrictEqual(
        moved.map(({ id }) => id),
        scenario.moved,
      ) &&
      isDeepStrictEqual(
        waits.map(({ id }) => id),
        scenario.stays ?? [],
      ) &&
      alerts.length === scenario.alerts.length &&
      scenario.alerts.every(({ server, parts }) =>
        alerts.some((alert) => [server.slice(0, 8), "VPS01 → VPS02", ...parts].every((part) => alert.includes(part))),
      );
    const copies = copiesAtOnce(dir);
    const passed =
      result.exit === scenario.exit &&
      (scenario.eitherMoves ? oneTookTheMachine : expected) &&
      new Set(hosts.values()).size === scenario.servers.length &&
      (scenario.copiesAtOnce === undefined || copies === scenario.copiesAtOnce) &&
      scenario.moved.every((id) => result.output.includes(`${id.slice(0, 8)} `)) &&
      messages.every(mentionsTeamWhenNeeded) &&
      !result.output.includes("hook-secret");
    return {
      name: scenario.name,
      passed,
      exit: result.exit,
      hosts: Object.fromEntries(hosts),
      copies,
      alerts,
      ...(passed ? {} : { output: result.output }),
    };
  } finally {
    db.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

mkdirSync(out, { recursive: true });
const results: { name: string; passed: boolean; alerts: string[] }[] = [];
const waiting = [
  ...parallelScenarios.map((next) => () => runParallel(next)),
  ...scenarios.map((next) => () => run(next)),
];
await Promise.all(
  Array.from({ length: 3 }, async () => {
    for (let next = waiting.shift(); next; next = waiting.shift()) results.push(await next());
  }),
);
const passed = results.every((result) => result.passed);
writeFileSync(join(out, "report.json"), `${JSON.stringify({ passed, results }, null, 2)}\n`);
for (const result of results) {
  process.stdout.write(`${result.passed ? "ok  " : "FAIL"} ${result.name}\n`);
  for (const alert of result.alerts) process.stdout.write(`       ${alert}\n`);
}
if (!passed) process.exitCode = 1;
