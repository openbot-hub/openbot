import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect } from "effect";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DASHBOARD_PAGES_FILE, DashboardPagesStore } from "../dashboard-pages-store";
import { DashboardPageCapabilityHost } from "./dashboard-page-capability";
import {
  type RoutineCheckScriptRun,
  routineCheckScriptEnvironment,
  runRoutineCheckScript,
} from "./routine-check-script";

const BASELINE = "<html><body>baseline</body></html>";
const ROUTINE_ID = "routine-1";
const SCHEDULED_FOR = "2027-01-01T20:00:00.000Z";

const CHECK_SCRIPT = `#!/usr/bin/env node
import { createConnection } from "node:net";
import { writeFileSync } from "node:fs";
function call(payload) {
  return new Promise((resolve, reject) => {
    const socket = createConnection(process.env.OPENBOT_PAGE_SOCKET);
    let data = "";
    socket.setEncoding("utf8");
    socket.on("connect", () => socket.write(JSON.stringify({
      ...payload,
      token: process.env.OPENBOT_PAGE_CAPABILITY,
      routineId: process.env.OPENBOT_ROUTINE_ID,
      scheduledFor: process.env.OPENBOT_ROUTINE_SCHEDULED_FOR,
    }) + "\\n"));
    socket.on("data", (chunk) => { data += chunk; });
    socket.on("end", () => resolve(JSON.parse(data.split("\\n")[0])));
    socket.on("error", reject);
  });
}
const read = await call({ action: "read", pageId: "page-1" });
const cas = await call({
  action: "compareAndSwap",
  pageId: "page-1",
  ifRevision: read.page.revision,
  html: "<html>refreshed</html>",
});
const readBack = await call({ action: "read", pageId: "page-1" });
writeFileSync("page-check-token.txt", process.env.OPENBOT_PAGE_CAPABILITY ?? "");
writeFileSync("page-check.json", JSON.stringify({
  env: {
    socket: process.env.OPENBOT_PAGE_SOCKET,
    token: process.env.OPENBOT_PAGE_CAPABILITY,
    routineId: process.env.OPENBOT_ROUTINE_ID,
    scheduledFor: process.env.OPENBOT_ROUTINE_SCHEDULED_FOR,
  },
  pageKeys: Object.keys(process.env).filter((key) => key.startsWith("OPENBOT_PAGE")).sort(),
  read,
  cas,
  readBack,
}));
process.stdout.write('{"wakeAgent": false}\\n');
`;

function agent(workspacePath: string, id = "agent-1"): RoutineCheckScriptRun["agent"] {
  return {
    id,
    access: "full",
    additionalFolders: [],
    excludedFolders: [],
    workspacePath,
  };
}

describe("routine check page capability environment", () => {
  it("keeps the whitelist and adds page credentials only when minted", () => {
    const base = routineCheckScriptEnvironment(
      {
        agent: agent("/workspace"),
        sharedRoot: "/shared",
        checkScript: "check.mjs",
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
      },
      { PATH: "/bin", OPENBOT_PAGE_CAPABILITY: "from-parent", SECRET_TOKEN: "no" },
      "linux",
    );
    expect(base).toMatchObject({
      PATH: "/bin",
      OPENBOT_AGENT_ID: "agent-1",
      OPENBOT_ROUTINE_ID: ROUTINE_ID,
      OPENBOT_ROUTINE_SCHEDULED_FOR: SCHEDULED_FOR,
    });
    expect(base.OPENBOT_PAGE_SOCKET).toBeUndefined();
    expect(base.OPENBOT_PAGE_CAPABILITY).toBeUndefined();
    expect(base.SECRET_TOKEN).toBeUndefined();

    const withPage = routineCheckScriptEnvironment(
      {
        agent: agent("/workspace"),
        sharedRoot: "/shared",
        checkScript: "check.mjs",
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
      },
      { PATH: "/bin" },
      "linux",
      { socketPath: "/tmp/openbot-pages-x/pages.sock", token: "one-run-token" },
    );
    expect(withPage.OPENBOT_PAGE_SOCKET).toBe("/tmp/openbot-pages-x/pages.sock");
    expect(withPage.OPENBOT_PAGE_CAPABILITY).toBe("one-run-token");
  });
});

describe("routine check page capability flow", () => {
  const roots: string[] = [];
  const hosts: DashboardPageCapabilityHost[] = [];
  afterEach(async () => {
    await Promise.all(hosts.splice(0).map((host) => host.close()));
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function setup() {
    const root = await mkdtemp(join(tmpdir(), "openbot-routine-page-"));
    roots.push(root);
    const workspace = join(root, "agent-1");
    await mkdir(join(workspace, "scripts"), { recursive: true, mode: 0o700 });
    const store = new DashboardPagesStore(join(root, DASHBOARD_PAGES_FILE));
    await Effect.runPromise(store.initialize());
    await Effect.runPromise(
      store.mutate({
        type: "write",
        page: { id: "page-1", agentId: "agent-1", title: "Status", html: BASELINE },
      }),
    );
    const host = new DashboardPageCapabilityHost({
      pages: store,
      workspaceFor: (agentId) => (agentId === "agent-1" ? workspace : undefined),
    });
    hosts.push(host);
    return { root, workspace, store, host };
  }

  it("mints a capability for a page owner, lets the script read and compareAndSwap, and revokes it after the run", async () => {
    if (process.platform === "win32") return;
    const env = await setup();
    await writeFile(join(env.workspace, "scripts", "check.mjs"), CHECK_SCRIPT, { mode: 0o755 });
    const run: RoutineCheckScriptRun = {
      agent: agent(env.workspace),
      sharedRoot: env.root,
      checkScript: "check.mjs",
      routineId: ROUTINE_ID,
      scheduledFor: SCHEDULED_FOR,
      pageCapabilities: env.host,
    };
    const result = await Effect.runPromise(runRoutineCheckScript(run));
    expect(result).toEqual({ kind: "skip" });
    expect(JSON.parse(await readFile(join(env.workspace, "page-check.json"), "utf8"))).toMatchObject({
      env: {
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
      },
      pageKeys: ["OPENBOT_PAGE_CAPABILITY", "OPENBOT_PAGE_SOCKET"],
      read: { ok: true, atomicCompareAndSwap: true, page: { html: BASELINE, revision: "rev-000001" } },
      cas: { ok: true, updated: true, revision: "rev-000002" },
      readBack: { ok: true, page: { html: "<html>refreshed</html>", revision: "rev-000002" } },
    });
    expect(env.store.getSnapshot().pages[0]).toMatchObject({
      html: "<html>refreshed</html>",
      revision: "rev-000002",
    });
    const token = await readFile(join(env.workspace, "page-check-token.txt"), "utf8");
    expect(token.length).toBeGreaterThan(20);
    expect(
      await env.host.handle({
        action: "read",
        token,
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageId: "page-1",
      }),
    ).toEqual({ ok: false, error: "bad-capability" });
  });

  it("revokes the capability after a failed check script too", async () => {
    if (process.platform === "win32") return;
    const env = await setup();
    await writeFile(
      join(env.workspace, "scripts", "fail.mjs"),
      `#!/usr/bin/env node\nimport { writeFileSync } from "node:fs";\nconst token = process.env.OPENBOT_PAGE_CAPABILITY ?? "";\nwriteFileSync("failed-token.txt", token);\nprocess.stderr.write("boom " + token + "\\n");\nprocess.exit(1);\n`,
      { mode: 0o755 },
    );
    const result = await Effect.runPromise(
      runRoutineCheckScript({
        agent: agent(env.workspace),
        sharedRoot: env.root,
        checkScript: "fail.mjs",
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageCapabilities: env.host,
      }),
    );
    expect(result.kind).toBe("failed");
    const token = await readFile(join(env.workspace, "failed-token.txt"), "utf8");
    expect(token.length).toBeGreaterThan(20);
    expect(JSON.stringify(result)).not.toContain(token);
    expect(result.kind === "failed" && result.output).toContain("[redacted]");
    expect(
      await env.host.handle({
        action: "read",
        token,
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageId: "page-1",
      }),
    ).toEqual({ ok: false, error: "bad-capability" });
  });

  it("does not mint for an agent without dashboard pages and keeps running when minting fails", async () => {
    if (process.platform === "win32") return;
    const env = await setup();
    const other = join(env.root, "agent-2");
    await mkdir(join(other, "scripts"), { recursive: true, mode: 0o700 });
    const probe = `#!/usr/bin/env node\nimport { writeFileSync } from "node:fs";\nwriteFileSync("probe.json", JSON.stringify(Object.keys(process.env).filter((key) => key.startsWith("OPENBOT_PAGE")).sort()));\nprocess.stdout.write('{"wakeAgent": false}\\n');\n`;
    await writeFile(join(other, "scripts", "probe.mjs"), probe, { mode: 0o755 });
    const result = await Effect.runPromise(
      runRoutineCheckScript({
        agent: agent(other, "agent-2"),
        sharedRoot: env.root,
        checkScript: "probe.mjs",
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageCapabilities: env.host,
      }),
    );
    expect(result).toEqual({ kind: "skip" });
    expect(JSON.parse(await readFile(join(other, "probe.json"), "utf8"))).toEqual([]);

    await writeFile(join(env.workspace, "scripts", "probe.mjs"), probe, { mode: 0o755 });
    const revoke = vi.fn();
    const mint = vi.fn(async () => {
      throw new Error("socket unavailable");
    });
    const failedResult = await Effect.runPromise(
      runRoutineCheckScript({
        agent: agent(env.workspace),
        sharedRoot: env.root,
        checkScript: "probe.mjs",
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageCapabilities: { hasPages: () => true, mint, revoke },
      }),
    );
    expect(failedResult).toEqual({ kind: "skip" });
    expect(mint).toHaveBeenCalledOnce();
    expect(revoke).not.toHaveBeenCalled();
    expect(JSON.parse(await readFile(join(env.workspace, "probe.json"), "utf8"))).toEqual([]);
  });
});
