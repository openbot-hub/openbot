/**
 * OB-8 regression harness: dashboard-store-write-silent-revert.
 *
 * Run from the openbot-src checkout root:
 *   node --import tsx scripts/dashboard-pages-store-revert.ts
 *
 * Store-level reproduction of the production incident (2026-12-22/23):
 * an out-of-band edit of the dashboard store file is silently reverted by the
 * next whole-store flush from stale in-memory state.
 *
 * Never touches production. All fixtures live in a temp directory.
 */
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DashboardPage, DashboardPageChange } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { DashboardPagesStore } from "../src/backend/dashboard-pages-store";

const AGENT = "ob8-agent";
const checks: { name: string; ok: boolean; detail?: string }[] = [];

function record(name: string, ok: boolean, detail?: string) {
  checks.push({ name, ok, detail });
  process.stdout.write(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` :: ${detail}` : ""}\n`);
}

function writeChange(
  id: string,
  title: string,
  html: string,
  edit?: { title: boolean; content: boolean },
): DashboardPageChange {
  return { type: "write", page: { id, agentId: AGENT, title, html }, edit };
}

interface StoredFile {
  version: number;
  revision: number;
  pages: DashboardPage[];
  pendingDeletes?: string[];
}

async function readStore(path: string): Promise<StoredFile> {
  const parsed: StoredFile = JSON.parse(await readFile(path, "utf8"));
  return parsed;
}

function pageOf(file: StoredFile, id: string): DashboardPage | undefined {
  return file.pages.find((page) => page.id === id);
}

/** Simulates an out-of-band direct store-file edit (the OB-2-forced transport). */
async function outOfBandEdit(path: string, mutateFile: (file: StoredFile) => void) {
  const file = await readStore(path);
  mutateFile(file);
  await writeFile(path, `${JSON.stringify(file)}\n`, "utf8");
}

async function withStore<T>(body: (store: DashboardPagesStore, path: string) => Promise<T>): Promise<T> {
  const dir = await mkdtemp(join(tmpdir(), "ob8-store-"));
  const path = join(dir, "openbot-dashboard-pages-v1.json");
  const store = new DashboardPagesStore(path);
  try {
    await Effect.runPromise(store.initialize());
    return await body(store, path);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function run<T, E>(effect: Effect.Effect<T, E>): Promise<T> {
  return Effect.runPromise(effect);
}

async function main() {
  // S2 (control): plain sequential writes never lose data. Must pass before AND after the fix.
  await withStore(async (store, path) => {
    await run(store.mutate(writeChange("page-a", "Page A", "<p>A-original</p>")));
    await run(store.mutate(writeChange("page-b", "Page B", "<p>B-original</p>")));
    await run(store.mutate(writeChange("page-b", "Page B", "<p>B-edited</p>", { title: false, content: true })));
    const file = await readStore(path);
    const a = pageOf(file, "page-a");
    const b = pageOf(file, "page-b");
    record(
      "S2 control: sequential writes keep all pages",
      a?.html === "<p>A-original</p>" && b?.html === "<p>B-edited</p>",
      `a=${String(a?.html)} b=${String(b?.html)}`,
    );
    record("S2 control: revision advanced per effective change", file.revision === 3, `revision=${file.revision}`);
  });

  // S1 (incident shape): out-of-band page edit, then a write to ANOTHER page.
  // Before fix: page A reverts to the in-memory copy. After fix: out-of-band content survives.
  await withStore(async (store, path) => {
    await run(store.mutate(writeChange("job-explorer", "Job explorer", "<p>A-original</p>")));
    await run(store.mutate(writeChange("other-page", "Other", "<p>B-original</p>")));
    // Out-of-band "publish": replace content, keep updatedAt (matches the incident).
    await outOfBandEdit(path, (file) => {
      const page = pageOf(file, "job-explorer");
      if (page) page.html = "<p>A-published</p>";
    });
    // Another agent's dashboard_page write to a different page triggers the whole-store flush.
    await run(store.mutate(writeChange("other-page", "Other", "<p>B-edited</p>", { title: false, content: true })));
    const file = await readStore(path);
    const a = pageOf(file, "job-explorer");
    const snapshot = store.getSnapshot();
    const snapA = snapshot.pages.find((page) => page.id === "job-explorer");
    record(
      "S1 incident: out-of-band edit survives another page's write (file)",
      a?.html === "<p>A-published</p>",
      `html=${String(a?.html)}`,
    );
    record(
      "S1 incident: triggering write still applied",
      pageOf(file, "other-page")?.html === "<p>B-edited</p>",
      `html=${String(pageOf(file, "other-page")?.html)}`,
    );
    record(
      "S1 incident: in-memory snapshot and UI list show the out-of-band content",
      snapA?.html === "<p>A-published</p>",
      `html=${String(snapA?.html)}`,
    );
  });

  // S3: out-of-band ADDED page survives a later write.
  await withStore(async (store, path) => {
    await run(store.mutate(writeChange("page-a", "Page A", "<p>A-original</p>")));
    await outOfBandEdit(path, (file) => {
      file.pages.push({
        id: "page-new",
        agentId: AGENT,
        title: "New page",
        markdown: "<p>out-of-band new</p>",
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      file.revision += 1;
    });
    await run(store.mutate(writeChange("page-a", "Page A", "<p>A-edited</p>", { title: false, content: true })));
    const file = await readStore(path);
    record("S3: out-of-band added page survives", pageOf(file, "page-new") !== undefined);
    record("S3: local write still applied", pageOf(file, "page-a")?.html === "<p>A-edited</p>");
  });

  // S4: out-of-band DELETED page stays deleted after a later write.
  await withStore(async (store, path) => {
    await run(store.mutate(writeChange("page-a", "Page A", "<p>A-original</p>")));
    await run(store.mutate(writeChange("page-b", "Page B", "<p>B-original</p>")));
    await outOfBandEdit(path, (file) => {
      file.pages = file.pages.filter((page) => page.id !== "page-a");
      file.revision += 1;
    });
    await run(store.mutate(writeChange("page-b", "Page B", "<p>B-edited</p>", { title: false, content: true })));
    const file = await readStore(path);
    record("S4: out-of-band deletion is not undone", pageOf(file, "page-a") === undefined);
    record("S4: local write still applied", pageOf(file, "page-b")?.html === "<p>B-edited</p>");
  });

  // S8: pendingDeletes survive an out-of-band content edit plus a later write.
  await withStore(async (store, path) => {
    await run(store.mutate(writeChange("page-a", "Page A", "<p>A-original</p>")));
    await run(store.updatePendingDelete("site-1", true));
    await outOfBandEdit(path, (file) => {
      const page = pageOf(file, "page-a");
      if (page) page.html = "<p>A-published</p>";
    });
    await run(store.mutate(writeChange("page-a", "Page A", "<p>A-edited</p>", { title: false, content: true })));
    const file = await readStore(path);
    record(
      "S8: pendingDeletes preserved",
      Array.isArray(file.pendingDeletes) && file.pendingDeletes.includes("site-1"),
      `pendingDeletes=${JSON.stringify(file.pendingDeletes)}`,
    );
    record("S8: write applied on adopted state", pageOf(file, "page-a")?.html === "<p>A-edited</p>");
  });

  // S7 (lifecycle guard): a fresh store picks up an out-of-band edit made after startup.
  await withStore(async (_store, path) => {
    const first = new DashboardPagesStore(path);
    await run(first.initialize());
    await run(first.mutate(writeChange("page-a", "Page A", "<p>A-original</p>")));
    await outOfBandEdit(path, (file) => {
      const page = pageOf(file, "page-a");
      if (page) page.html = "<p>A-published</p>";
    });
    const second = new DashboardPagesStore(path);
    await run(second.initialize());
    const snapshot = second.getSnapshot();
    record(
      "S7 lifecycle: fresh initialize sees out-of-band content",
      snapshot.pages.find((page) => page.id === "page-a")?.html === "<p>A-published</p>",
    );
  });

  // S9 (negative): a damaged store file must not crash the next write.
  await withStore(async (store, path) => {
    await run(store.mutate(writeChange("page-a", "Page A", "<p>A-original</p>")));
    await writeFile(path, "{ this is not json", "utf8");
    let threw = false;
    try {
      await run(store.mutate(writeChange("page-a", "Page A", "<p>A-recovered</p>", { title: false, content: true })));
    } catch {
      threw = true;
    }
    const file = threw ? null : await readStore(path);
    record("S9: damaged external file does not crash the next write", !threw);
    record(
      "S9: store keeps working after damage (file rewritten)",
      file !== null && pageOf(file, "page-a")?.html === "<p>A-recovered</p>",
      file ? `html=${String(pageOf(file, "page-a")?.html)}` : "write threw",
    );
  });

  const failed = checks.filter((check) => !check.ok);
  process.stdout.write(`\n${checks.length - failed.length}/${checks.length} checks passed\n`);
  if (failed.length > 0) {
    process.stdout.write(`FAILED: ${failed.map((check) => check.name).join(";")}\n`);
    process.exitCode = 1;
  }
}

await main();
