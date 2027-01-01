import { createHash } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { createConnection } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { DASHBOARD_PAGE_LIMITS } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { DASHBOARD_PAGES_FILE, DashboardPagesStore } from "../dashboard-pages-store";
import {
  DASHBOARD_PAGE_CAPABILITY_MAX_REPLY_BYTES,
  DashboardPageCapabilityHost,
  type PageCapabilityResponse,
} from "./dashboard-page-capability";

const BASELINE = "<html><body>baseline</body></html>";
const ROUTINE_ID = "routine-1";
const SCHEDULED_FOR = "2027-01-01T20:00:00.000Z";

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

async function rawLine(socketPath: string, line: string): Promise<string> {
  const result = Promise.withResolvers<string>();
  const socket = createConnection(socketPath);
  let data = "";
  socket.setEncoding("utf8");
  socket.on("connect", () => socket.write(line));
  socket.on("data", (chunk: string) => {
    data += chunk;
  });
  socket.on("end", () => result.resolve(data));
  socket.on("error", (error) => result.reject(error));
  const timer = setTimeout(() => {
    socket.destroy();
    result.reject(new Error("socket request timed out"));
  }, 10_000);
  try {
    return await result.promise;
  } finally {
    clearTimeout(timer);
    socket.destroy();
  }
}

async function call(socketPath: string, payload: unknown): Promise<PageCapabilityResponse> {
  const raw = await rawLine(socketPath, `${JSON.stringify(payload)}\n`);
  return JSON.parse(raw.split("\n")[0] ?? "null");
}

describe("dashboard page capability host", () => {
  const roots: string[] = [];
  const hosts: DashboardPageCapabilityHost[] = [];
  afterEach(async () => {
    await Promise.all(hosts.splice(0).map((host) => host.close()));
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function setup() {
    const root = await mkdtemp(join(tmpdir(), "openbot-page-capability-"));
    roots.push(root);
    const workspace = join(root, "agent-1");
    const otherWorkspace = join(root, "agent-2");
    await mkdir(join(workspace, "renders"), { recursive: true, mode: 0o700 });
    await mkdir(join(otherWorkspace, "renders"), { recursive: true, mode: 0o700 });
    const outside = join(root, "outside.html");
    await writeFile(outside, "<html>outside</html>");
    const store = new DashboardPagesStore(join(root, DASHBOARD_PAGES_FILE));
    await Effect.runPromise(store.initialize());
    const seeded = await Effect.runPromise(
      store.mutate({
        type: "write",
        page: { id: "page-1", agentId: "agent-1", title: "Status", html: BASELINE },
      }),
    );
    await Effect.runPromise(
      store.mutate({
        type: "write",
        page: { id: "page-2", agentId: "agent-2", title: "Other", html: "<html>other</html>" },
      }),
    );
    await Effect.runPromise(
      store.mutate({
        type: "write",
        page: { id: "page-3", agentId: "agent-3", title: "No workspace", html: "<html>no workspace</html>" },
      }),
    );
    let now = 1_000_000;
    const host = new DashboardPageCapabilityHost({
      pages: store,
      workspaceFor: (agentId) =>
        agentId === "agent-1" ? workspace : agentId === "agent-2" ? otherWorkspace : undefined,
      clock: () => now,
    });
    hosts.push(host);
    const mint = async (agentId = "agent-1", routineId = ROUTINE_ID, scheduledFor = SCHEDULED_FOR) => {
      const minted = await host.mint({ agentId, routineId, scheduledFor });
      return minted;
    };
    return {
      root,
      workspace,
      outside,
      store,
      host,
      mint,
      advance: (ms: number) => {
        now += ms;
      },
      revision: seeded.pages[0]?.revision ?? "",
    };
  }

  it("authorizes an owner-scoped, expiring, revocable capability over a private socket", async () => {
    const env = await setup();
    const minted = await env.mint();
    const mode = (await stat(minted.socketPath)).mode & 0o777;
    const dirMode = (await stat(dirname(minted.socketPath))).mode & 0o777;
    expect(mode).toBe(0o600);
    expect(dirMode).toBe(0o700);

    const base = { routineId: ROUTINE_ID, scheduledFor: SCHEDULED_FOR, token: minted.token, pageId: "page-1" };
    const raw = await rawLine(minted.socketPath, `${JSON.stringify({ action: "read", ...base })}\n`);
    expect(raw).not.toContain(minted.token);
    expect(JSON.parse(raw.split("\n")[0] ?? "null")).toMatchObject({
      ok: true,
      atomicCompareAndSwap: true,
      page: { pageId: "page-1", madeByYou: true, html: BASELINE, revision: env.revision },
    });
    const storeFile = await readFile(join(env.root, DASHBOARD_PAGES_FILE), "utf8");
    expect(storeFile).not.toContain(minted.token);

    expect(await call(minted.socketPath, { action: "read", ...base, token: "" })).toEqual({
      ok: false,
      error: "missing-capability",
    });
    expect(await call(minted.socketPath, { action: "read", ...base, token: "not-a-token" })).toEqual({
      ok: false,
      error: "bad-capability",
    });
    expect(await call(minted.socketPath, { action: "read", ...base, routineId: "" })).toEqual({
      ok: false,
      error: "missing-routine",
    });
    expect(await call(minted.socketPath, { action: "read", ...base, scheduledFor: "" })).toEqual({
      ok: false,
      error: "missing-schedule",
    });
    expect(await call(minted.socketPath, { action: "read", ...base, routineId: "other" })).toEqual({
      ok: false,
      error: "bad-routine",
    });
    expect(await call(minted.socketPath, { action: "read", ...base, scheduledFor: "other" })).toEqual({
      ok: false,
      error: "bad-schedule",
    });
    for (const action of ["publish", "unpublish", "remove", "list", "show", "write"]) {
      expect(await call(minted.socketPath, { action, ...base })).toEqual({ ok: false, error: "forbidden-action" });
    }
    expect(await call(minted.socketPath, { action: "read", ...base, agentId: "agent-1" })).toEqual({
      ok: false,
      error: "bad-request",
    });
    expect(await call(minted.socketPath, { action: "read", ...base, pageId: "page-missing" })).toEqual({
      ok: false,
      error: "unknown-page",
    });
    const other = await env.mint("agent-2");
    expect(
      await call(other.socketPath, {
        action: "read",
        token: other.token,
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageId: "page-1",
      }),
    ).toEqual({ ok: false, error: "not-owner" });
    expect(
      await call(other.socketPath, {
        action: "compareAndSwap",
        token: other.token,
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageId: "page-1",
        ifRevision: env.revision,
        html: "<html>other</html>",
      }),
    ).toEqual({ ok: false, error: "not-owner" });
    env.host.revoke(minted.token);
    expect(await call(minted.socketPath, { action: "read", ...base })).toEqual({ ok: false, error: "bad-capability" });

    const expiring = await env.mint();
    env.advance(300_001);
    expect(
      await call(expiring.socketPath, {
        action: "read",
        token: expiring.token,
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageId: "page-1",
      }),
    ).toEqual({ ok: false, error: "expired-capability" });

    expect(await call(minted.socketPath, { action: "read", bad: true })).toEqual({ ok: false, error: "bad-request" });
    const invalid = await rawLine(minted.socketPath, "not-json\n");
    expect(JSON.parse(invalid.split("\n")[0] ?? "null")).toEqual({ ok: false, error: "bad-request" });
  });

  it("compareAndSwap accepts full-size htmlFile, advances tokens on identical writes, and refuses conflicts or reverts to old tokens", async () => {
    const env = await setup();
    const minted = await env.mint();
    const html = `<html><body>${"Łódź 🌐 ".repeat(5300)}</body></html>`;
    expect(Buffer.byteLength(html, "utf8")).toBeGreaterThan(65_536);
    await writeFile(join(env.workspace, "renders", "page.html"), html);
    const base = { routineId: ROUTINE_ID, scheduledFor: SCHEDULED_FOR, token: minted.token, pageId: "page-1" };

    const written = await call(minted.socketPath, {
      action: "compareAndSwap",
      ...base,
      ifRevision: env.revision,
      htmlFile: "renders/page.html",
      htmlSha256: sha256(html),
    });
    expect(written).toMatchObject({ ok: true, pageId: "page-1", updated: true, revision: "rev-000002" });
    expect(env.store.getSnapshot().pages[0]?.html).toBe(html);
    const read = await call(minted.socketPath, { action: "read", ...base });
    expect(read).toMatchObject({ ok: true, page: { html, revision: "rev-000002" } });

    expect(
      await call(minted.socketPath, {
        action: "compareAndSwap",
        ...base,
        ifRevision: "rev-000002",
        htmlFile: "renders/page.html",
        htmlSha256: "0".repeat(64),
      }),
    ).toEqual({ ok: false, error: "digest-mismatch" });
    expect(
      await call(minted.socketPath, {
        action: "compareAndSwap",
        ...base,
        ifRevision: "rev-000001",
        html: "<html>stale</html>",
      }),
    ).toEqual({ ok: false, error: "conflict" });
    expect(env.store.getSnapshot().pages[0]?.html).toBe(html);

    const identical = await call(minted.socketPath, {
      action: "compareAndSwap",
      ...base,
      ifRevision: "rev-000002",
      html,
    });
    expect(identical).toMatchObject({ ok: true, revision: "rev-000003" });
    const reverted = await call(minted.socketPath, {
      action: "compareAndSwap",
      ...base,
      ifRevision: "rev-000003",
      html: BASELINE,
    });
    expect(reverted).toMatchObject({ ok: true, revision: "rev-000004" });
    for (const old of [env.revision, "rev-000002", "rev-000003"]) {
      expect(
        await call(minted.socketPath, {
          action: "compareAndSwap",
          ...base,
          ifRevision: old,
          html: BASELINE,
        }),
      ).toEqual({ ok: false, error: "conflict" });
    }
  });

  it("enforces htmlFile bounds, workspace containment and request validation without writing", async () => {
    const env = await setup();
    const minted = await env.mint();
    await mkdir(join(env.workspace, "adir"));
    await writeFile(join(env.workspace, "renders", "invalid.html"), Buffer.from([0x3c, 0xff, 0xfe]));
    await writeFile(join(env.workspace, "renders", "huge.html"), Buffer.alloc(4 * DASHBOARD_PAGE_LIMITS.html + 1, "a"));
    await writeFile(join(env.workspace, "renders", "long.html"), "a".repeat(DASHBOARD_PAGE_LIMITS.html + 1));
    await symlink(env.outside, join(env.workspace, "renders", "link.html"));
    const base = {
      routineId: ROUTINE_ID,
      scheduledFor: SCHEDULED_FOR,
      token: minted.token,
      pageId: "page-1",
      ifRevision: env.revision,
    };
    type CompareFields = {
      htmlFile?: string;
      html?: string;
      htmlSha256?: string;
      ifRevision?: string | undefined;
    };
    const cases: Array<[CompareFields, string]> = [
      [{ htmlFile: "../outside.html" }, "file-outside-workspace"],
      [{ htmlFile: env.outside }, "file-outside-workspace"],
      [{ htmlFile: "renders/link.html" }, "file-outside-workspace"],
      [{ htmlFile: "adir" }, "not-regular-file"],
      [{ htmlFile: "renders/invalid.html" }, "invalid-utf8"],
      [{ htmlFile: "renders/huge.html" }, "file-too-large"],
      [{ htmlFile: "renders/long.html" }, "content-too-large"],
      [{ htmlFile: "renders/missing.html" }, "file-missing"],
      [{ htmlFile: "" }, "bad-file-path"],
      [{ html: "" }, "invalid-content"],
      [{ html: "[redacted]" }, "invalid-content"],
      [{ html: "<p>ok</p>", htmlFile: "renders/link.html" }, "bad-request"],
      [{ html: "<p>ok</p>", htmlSha256: "ABC" }, "bad-request"],
      [{ html: "<p>ok</p>", ifRevision: "rev-٠٠٠٠٠١" }, "bad-revision"],
      [{ html: "<p>ok</p>", ifRevision: undefined }, "revision-required"],
      [{ html: "a".repeat(DASHBOARD_PAGE_LIMITS.html + 1) }, "content-too-large"],
    ];
    for (const [fields, expected] of cases) {
      expect(await call(minted.socketPath, { action: "compareAndSwap", ...base, ...fields })).toEqual({
        ok: false,
        error: expected,
      });
    }
    const noWorkspace = await env.mint("agent-3");
    expect(
      await call(noWorkspace.socketPath, {
        action: "compareAndSwap",
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        token: noWorkspace.token,
        pageId: "page-1",
        ifRevision: env.revision,
        htmlFile: "renders/page.html",
      }),
    ).toEqual({ ok: false, error: "no-workspace" });
    expect(env.store.getSnapshot().pages[0]?.revision).toBe(env.revision);
    expect(env.store.getSnapshot().pages[0]?.html).toBe(BASELINE);
  });

  it("refuses to mint on Windows instead of attempting a filesystem socket", async () => {
    const root = await mkdtemp(join(tmpdir(), "openbot-page-capability-win-"));
    roots.push(root);
    const store = new DashboardPagesStore(join(root, DASHBOARD_PAGES_FILE));
    await Effect.runPromise(store.initialize());
    const host = new DashboardPageCapabilityHost({
      pages: store,
      workspaceFor: () => root,
      platform: "win32",
    });
    hosts.push(host);
    await expect(host.mint({ agentId: "agent-1", routineId: ROUTINE_ID, scheduledFor: SCHEDULED_FOR })).rejects.toThrow(
      "not supported on Windows",
    );
  });

  it("keeps a committed write after a lost reply, refuses the old token, and survives a store reload", async () => {
    const env = await setup();
    const minted = await env.mint();
    const base = {
      routineId: ROUTINE_ID,
      scheduledFor: SCHEDULED_FOR,
      token: minted.token,
      pageId: "page-1",
    };
    const first = await call(minted.socketPath, {
      action: "compareAndSwap",
      ...base,
      ifRevision: env.revision,
      html: "<html>committed</html>",
    });
    expect(first).toMatchObject({ ok: true, revision: "rev-000002" });
    // The caller did not see the reply and retries with the old revision.
    expect(
      await call(minted.socketPath, {
        action: "compareAndSwap",
        ...base,
        ifRevision: env.revision,
        html: "<html>retry</html>",
      }),
    ).toEqual({ ok: false, error: "conflict" });
    const read = await call(minted.socketPath, { action: "read", ...base });
    expect(read).toMatchObject({ ok: true, page: { html: "<html>committed</html>", revision: "rev-000002" } });

    const reloaded = new DashboardPagesStore(join(env.root, DASHBOARD_PAGES_FILE));
    await Effect.runPromise(reloaded.initialize());
    expect(reloaded.getSnapshot().pages[0]).toMatchObject({
      html: "<html>committed</html>",
      revision: "rev-000002",
    });
    expect(reloaded.getSnapshot().revision).toBe(env.store.getSnapshot().revision);
  });

  it("refuses to mint for an agent that owns no page", async () => {
    const env = await setup();
    await expect(env.mint("agent-4")).rejects.toThrow("does not own a dashboard page");
  });

  it("survives a client aborting during a large read reply and keeps serving", async () => {
    const env = await setup();
    // 256,000 three-byte characters produce a ~768 KB JSON reply, larger than common socket buffers.
    const big = "€".repeat(DASHBOARD_PAGE_LIMITS.html);
    await Effect.runPromise(
      env.store.mutate({
        type: "write",
        page: { id: "page-1", agentId: "agent-1", title: "Status", html: big },
      }),
    );
    const minted = await env.mint();
    const socket = createConnection(minted.socketPath);
    const closed = Promise.withResolvers<void>();
    const firstChunk = Promise.withResolvers<void>();
    socket.on("error", () => undefined);
    socket.once("close", () => closed.resolve());
    socket.once("data", () => {
      socket.destroy();
      firstChunk.resolve();
    });
    socket.on("connect", () => {
      socket.write(
        `${JSON.stringify({
          action: "read",
          token: minted.token,
          routineId: ROUTINE_ID,
          scheduledFor: SCHEDULED_FOR,
          pageId: "page-1",
        })}\n`,
      );
    });
    await firstChunk.promise;
    await closed.promise;
    const tick = Promise.withResolvers<void>();
    setImmediate(() => tick.resolve());
    await tick.promise;

    expect(
      await call(minted.socketPath, {
        action: "read",
        token: minted.token,
        routineId: ROUTINE_ID,
        scheduledFor: SCHEDULED_FOR,
        pageId: "page-1",
      }),
    ).toMatchObject({ ok: true, page: { pageId: "page-1", html: big } });
    const nextRun = await env.mint("agent-1", "routine-2", "2027-01-01T20:00:01.000Z");
    expect(
      await call(nextRun.socketPath, {
        action: "read",
        token: nextRun.token,
        routineId: "routine-2",
        scheduledFor: "2027-01-01T20:00:01.000Z",
        pageId: "page-1",
      }),
    ).toMatchObject({ ok: true, page: { pageId: "page-1", html: big } });
  });

  it("refuses capability content or reads whose JSON reply would exceed the owner adapter reply limit", async () => {
    const env = await setup();
    const minted = await env.mint();
    const base = {
      routineId: ROUTINE_ID,
      scheduledFor: SCHEDULED_FOR,
      token: minted.token,
      pageId: "page-1",
    };
    const controls = `${"\u0001".repeat(200_007)}x`;
    const loneSurrogates = `${"\ud800".repeat(199_999)}x`;
    for (const html of [controls, loneSurrogates]) {
      expect(
        await env.host.handle({
          action: "compareAndSwap",
          ...base,
          ifRevision: env.revision,
          html,
        }),
      ).toEqual({ ok: false, error: "content-too-large" });
    }
    expect(await call(minted.socketPath, { action: "read", ...base })).toMatchObject({
      ok: true,
      page: { html: BASELINE, revision: env.revision },
    });

    await Effect.runPromise(
      env.store.mutate({
        type: "write",
        page: { id: "page-controls", agentId: "agent-1", title: "Controls", html: controls },
      }),
    );
    await Effect.runPromise(
      env.store.mutate({
        type: "write",
        page: { id: "page-surrogates", agentId: "agent-1", title: "Surrogates", html: loneSurrogates },
      }),
    );
    for (const pageId of ["page-controls", "page-surrogates"]) {
      expect(
        await env.host.handle({
          action: "read",
          token: minted.token,
          routineId: ROUTINE_ID,
          scheduledFor: SCHEDULED_FOR,
          pageId,
        }),
      ).toEqual({ ok: false, error: "content-too-large" });
      const raw = await rawLine(
        minted.socketPath,
        `${JSON.stringify({
          action: "read",
          token: minted.token,
          routineId: ROUTINE_ID,
          scheduledFor: SCHEDULED_FOR,
          pageId,
        })}\n`,
      );
      expect(Buffer.byteLength(raw, "utf8")).toBeLessThanOrEqual(DASHBOARD_PAGE_CAPABILITY_MAX_REPLY_BYTES);
      expect(JSON.parse(raw.split("\n")[0] ?? "null")).toEqual({ ok: false, error: "content-too-large" });
    }

    const normal = `<p>${"a".repeat(255_993)}</p>`;
    expect(normal.length).toBe(DASHBOARD_PAGE_LIMITS.html);
    expect(
      await call(minted.socketPath, {
        action: "compareAndSwap",
        ...base,
        ifRevision: env.revision,
        html: normal,
      }),
    ).toMatchObject({ ok: true, updated: true, revision: "rev-000002" });
    const normalRaw = await rawLine(minted.socketPath, `${JSON.stringify({ action: "read", ...base })}\n`);
    expect(Buffer.byteLength(normalRaw, "utf8")).toBeLessThanOrEqual(DASHBOARD_PAGE_CAPABILITY_MAX_REPLY_BYTES);
    expect(JSON.parse(normalRaw.split("\n")[0] ?? "null")).toMatchObject({
      ok: true,
      page: { html: normal, revision: "rev-000002" },
    });
  });
});
