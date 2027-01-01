import { chmod, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyDashboardPageChange,
  DASHBOARD_PAGE_ICONS,
  DASHBOARD_PAGE_INITIAL_REVISION,
  type DashboardPage,
  type DashboardPageChange,
  type DashboardPageDraft,
  DashboardPageRefusal,
  type DashboardPagesSnapshot,
  dashboardPageView,
  decodeDashboardPagesSnapshot,
  decodeDashboardPageView,
  EMPTY_DASHBOARD_PAGES,
  isDashboardPageRevision,
  nextDashboardPageRevision,
} from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { DASHBOARD_PAGES_FILE, DashboardPageChangeRefused, DashboardPagesStore } from "./dashboard-pages-store";
import { StoredStateFailure } from "./stored-state-effects";

const NOW = "2027-01-01T00:00:00.000Z";

function firstPage(snapshot: DashboardPagesSnapshot): DashboardPage {
  const page = snapshot.pages[0];
  if (!page) throw new Error("Expected a page in the snapshot.");
  return page;
}

function draft(html: string, title = "Report"): DashboardPageDraft {
  return { id: "page-1", agentId: "agent-1", title, html };
}

function write(html: string, ifRevision?: string, title?: string): Extract<DashboardPageChange, { type: "write" }> {
  return { type: "write", page: draft(html, title), ...(ifRevision === undefined ? {} : { ifRevision }) };
}

function refusal(run: () => DashboardPagesSnapshot): string | undefined {
  try {
    run();
    return undefined;
  } catch (error) {
    return error instanceof DashboardPageRefusal ? error.reason : String(error);
  }
}

async function mutateReason(operation: Promise<DashboardPagesSnapshot>): Promise<string | undefined> {
  try {
    await operation;
    return undefined;
  } catch (error) {
    const cause = error instanceof StoredStateFailure ? error.cause : error;
    return cause instanceof DashboardPageChangeRefused ? cause.reason : String(error);
  }
}

describe("dashboard page revision tokens", () => {
  it("validates only ASCII-digit tokens and advances monotonically", () => {
    expect(isDashboardPageRevision("rev-000000")).toBe(true);
    expect(isDashboardPageRevision("rev-123456789012345678901234")).toBe(true);
    expect(isDashboardPageRevision("rev-1234567890123456789012345")).toBe(false);
    expect(isDashboardPageRevision("rev-٠٠٠٠٠١")).toBe(false);
    expect(isDashboardPageRevision("rev-²")).toBe(false);
    expect(isDashboardPageRevision("rev-")).toBe(false);
    expect(isDashboardPageRevision("rev-12a")).toBe(false);
    expect(nextDashboardPageRevision(DASHBOARD_PAGE_INITIAL_REVISION)).toBe("rev-000001");
    expect(nextDashboardPageRevision("rev-999999")).toBe("rev-1000000");
    expect(() => nextDashboardPageRevision("rev-²")).toThrow("Invalid Dashboard page revision");
  });

  it("persists a fresh token with every accepted write, including identical bytes, and refuses stale tokens", () => {
    const created = applyDashboardPageChange(EMPTY_DASHBOARD_PAGES, write("<p>one</p>"), NOW);
    const page = firstPage(created);
    expect(page.revision).toBe("rev-000001");
    expect(created.revision).toBe(1);
    expect(refusal(() => applyDashboardPageChange(created, write("<p>two</p>", "rev-000000"), NOW))).toBe("changed");
    expect(refusal(() => applyDashboardPageChange(created, write("<p>two</p>", "rev-000002"), NOW))).toBe("changed");

    const identical = applyDashboardPageChange(created, write("<p>one</p>", page.revision), NOW);
    expect(firstPage(identical).revision).toBe("rev-000002");
    expect(firstPage(identical).updatedAt).toBe(page.updatedAt);
    expect(identical.revision).toBe(2);
    expect(refusal(() => applyDashboardPageChange(identical, write("<p>one</p>", page.revision), NOW))).toBe("changed");
  });

  it("refuses a conditional create and keeps advancing tokens after a revert to earlier content", () => {
    const created = applyDashboardPageChange(EMPTY_DASHBOARD_PAGES, write("<p>A</p>"), NOW);
    expect(
      refusal(() =>
        applyDashboardPageChange(
          EMPTY_DASHBOARD_PAGES,
          { type: "write", page: { ...draft("<p>A</p>"), id: "page-2" }, ifRevision: "rev-000000" },
          NOW,
        ),
      ),
    ).toBe("changed");

    const b = applyDashboardPageChange(created, write("<p>B</p>", "rev-000001"), NOW);
    const backToA = applyDashboardPageChange(b, write("<p>A</p>", "rev-000002"), NOW);
    const tokens = [firstPage(created).revision, firstPage(b).revision, firstPage(backToA).revision];
    expect(tokens).toEqual(["rev-000001", "rev-000002", "rev-000003"]);
    expect(new Set(tokens).size).toBe(3);
    expect(firstPage(backToA).html).toBe("<p>A</p>");
    for (const old of [firstPage(created).revision, firstPage(b).revision]) {
      expect(refusal(() => applyDashboardPageChange(backToA, write("<p>A</p>", old), NOW))).toBe("changed");
    }
  });

  it("gives a fresh token on icon and publication changes but leaves it alone for set-main", () => {
    const created = applyDashboardPageChange(EMPTY_DASHBOARD_PAGES, write("<p>A</p>"), NOW);
    const icon = applyDashboardPageChange(
      created,
      { type: "set-icon", pageId: "page-1", icon: DASHBOARD_PAGE_ICONS[0] },
      NOW,
    );
    expect(firstPage(icon).revision).toBe("rev-000002");
    const publication = {
      siteId: "site-1",
      hostname: "example.com",
      publicUrl: "https://example.com/artifacts/page-1",
      contentHash: "hash",
      publishedAt: NOW,
    };
    const published = applyDashboardPageChange(icon, { type: "set-publication", pageId: "page-1", publication }, NOW);
    expect(firstPage(published).revision).toBe("rev-000003");
    const main = applyDashboardPageChange(published, { type: "set-main", pageId: "page-1" }, NOW);
    expect(firstPage(main).revision).toBe("rev-000003");
    expect(refusal(() => applyDashboardPageChange(main, write("<p>B</p>", "rev-000002"), NOW))).toBe("changed");
    expect(firstPage(applyDashboardPageChange(main, write("<p>B</p>", "rev-000003"), NOW)).revision).toBe("rev-000004");
  });

  it("decodes legacy snapshots at the initial token and rejects malformed stored tokens", () => {
    const legacy = decodeDashboardPagesSnapshot({
      revision: 4,
      pages: [
        {
          id: "page-1",
          agentId: "agent-1",
          title: "Legacy",
          html: "<p>old</p>",
          createdAt: NOW,
          updatedAt: NOW,
        },
      ],
    });
    expect(firstPage(legacy).revision).toBe(DASHBOARD_PAGE_INITIAL_REVISION);
    expect(() =>
      decodeDashboardPagesSnapshot({
        revision: 1,
        pages: [
          {
            id: "page-1",
            agentId: "agent-1",
            title: "Bad",
            html: "<p>x</p>",
            createdAt: NOW,
            updatedAt: NOW,
            revision: "rev-٢٠٠",
          },
        ],
      }),
    ).toThrow("Invalid dashboard page revision");
  });

  it("exposes the token on page views and keeps old views decodable", () => {
    const snapshot = applyDashboardPageChange(EMPTY_DASHBOARD_PAGES, write("<p>one</p>"), NOW);
    const view = dashboardPageView(firstPage(snapshot), undefined);
    expect(view.revision).toBe("rev-000001");
    expect(decodeDashboardPageView(view).revision).toBe("rev-000001");
    const { revision: _omitted, ...withoutRevision } = view;
    expect(decodeDashboardPageView(withoutRevision).revision).toBeUndefined();
    expect(() => decodeDashboardPageView({ ...view, revision: "rev-٠٠٠٠٠٠١" })).toThrow(
      "Invalid dashboard page revision",
    );
  });
});

describe("DashboardPagesStore revision persistence", () => {
  const directories: string[] = [];
  afterEach(async () => {
    const dirs = directories.splice(0);
    await Promise.all(dirs.map((dir) => chmod(dir, 0o700).catch(() => undefined)));
    await Promise.all(dirs.map((dir) => rm(dir, { recursive: true, force: true })));
  });

  async function tempDir(): Promise<string> {
    const dir = await mkdtemp(join(tmpdir(), "openbot-pages-revision-"));
    directories.push(dir);
    return dir;
  }

  it("survives a restart with the same page token and refuses the token from before the restart", async () => {
    const dir = await tempDir();
    const path = join(dir, DASHBOARD_PAGES_FILE);
    const first = new DashboardPagesStore(path);
    await Effect.runPromise(first.initialize());
    const created = await Effect.runPromise(first.mutate(write("<p>one</p>")));
    expect(firstPage(created).revision).toBe("rev-000001");

    const restarted = new DashboardPagesStore(path);
    await Effect.runPromise(restarted.initialize());
    expect(firstPage(restarted.getSnapshot()).revision).toBe("rev-000001");
    expect(await mutateReason(Effect.runPromise(restarted.mutate(write("<p>x</p>", "rev-000000"))))).toBe("changed");
    const updated = await Effect.runPromise(restarted.mutate(write("<p>two</p>", "rev-000001")));
    expect(firstPage(updated).revision).toBe("rev-000002");
    expect(JSON.parse(await readFile(path, "utf8"))).toMatchObject({
      pages: [{ html: "<p>two</p>", revision: "rev-000002" }],
    });
  });

  it("leaves memory and disk unchanged when the atomic commit fails, and reloads the previous token", async () => {
    if (process.platform === "win32") return;
    const dir = await tempDir();
    const path = join(dir, DASHBOARD_PAGES_FILE);
    const store = new DashboardPagesStore(path);
    await Effect.runPromise(store.initialize());
    await Effect.runPromise(store.mutate(write("<p>one</p>")));
    await chmod(dir, 0o500);
    const failure = await mutateReason(Effect.runPromise(store.mutate(write("<p>two</p>", "rev-000001"))));
    await chmod(dir, 0o700);
    expect(failure).toBeDefined();
    expect(firstPage(store.getSnapshot()).html).toBe("<p>one</p>");
    expect(firstPage(store.getSnapshot()).revision).toBe("rev-000001");
    const reloaded = new DashboardPagesStore(path);
    await Effect.runPromise(reloaded.initialize());
    expect(firstPage(reloaded.getSnapshot()).html).toBe("<p>one</p>");
    expect(firstPage(reloaded.getSnapshot()).revision).toBe("rev-000001");
  });

  it("migrates a legacy file on the first conditional write and persists the token with the page", async () => {
    const dir = await tempDir();
    const path = join(dir, DASHBOARD_PAGES_FILE);
    await writeFile(
      path,
      JSON.stringify({
        version: 1,
        revision: 2,
        pendingDeletes: [],
        pages: [
          {
            id: "page-1",
            agentId: "agent-1",
            title: "Old",
            html: "<p>legacy</p>",
            createdAt: NOW,
            updatedAt: NOW,
          },
        ],
      }),
    );
    const store = new DashboardPagesStore(path);
    await Effect.runPromise(store.initialize());
    expect(firstPage(store.getSnapshot()).revision).toBe(DASHBOARD_PAGE_INITIAL_REVISION);
    const updated = await Effect.runPromise(store.mutate(write("<p>migrated</p>", DASHBOARD_PAGE_INITIAL_REVISION)));
    expect(firstPage(updated).revision).toBe("rev-000001");
    expect(JSON.parse(await readFile(path, "utf8"))).toMatchObject({ pages: [{ revision: "rev-000001" }] });
  });
});
