import { createHash } from "node:crypto";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  applyDashboardPageChange,
  DASHBOARD_PAGE_LIMITS,
  DashboardPageRefusal,
  type DashboardPagesSnapshot,
  EMPTY_DASHBOARD_PAGES,
} from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { afterEach, describe, expect, it } from "vitest";
import { DashboardPageChangeRefused } from "../dashboard-pages-store";
import { StoredStateFailure } from "../stored-state-effects";
import {
  DASHBOARD_PAGE_FILE_MAX_BYTES,
  DashboardPageFileError,
  readDashboardPageHtmlFile,
} from "./dashboard-page-files";
import {
  type AgentDashboardPages,
  DASHBOARD_PAGE_TOOL_DESCRIPTION,
  type DashboardPageToolArguments,
  runDashboardPageTool,
} from "./dashboard-page-tools";

class MemoryPages implements AgentDashboardPages {
  snapshot: DashboardPagesSnapshot = structuredClone(EMPTY_DASHBOARD_PAGES);

  getSnapshot() {
    return structuredClone(this.snapshot);
  }

  mutate(change: Parameters<typeof applyDashboardPageChange>[1]) {
    return Effect.suspend(() => {
      try {
        this.snapshot = applyDashboardPageChange(this.snapshot, change, new Date().toISOString());
        return Effect.succeed(structuredClone(this.snapshot));
      } catch (error) {
        if (error instanceof DashboardPageRefusal) {
          return Effect.fail(new StoredStateFailure({ cause: new DashboardPageChangeRefused(error.reason) }));
        }
        throw error;
      }
    });
  }

  removeAgent() {
    return Effect.succeed(structuredClone(this.snapshot));
  }

  canPublish() {
    return false;
  }

  publish() {
    return Effect.void;
  }

  unpublish() {
    return Effect.void;
  }
}

function responseBody(response: { contentItems: Array<{ text: string }> }) {
  return JSON.parse(response.contentItems[0]?.text ?? "null");
}

function sha256(text: string): string {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

async function fileError(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
    return "ok";
  } catch (error) {
    return error instanceof DashboardPageFileError ? error.code : String(error);
  }
}

describe("dashboard page htmlFile input", () => {
  const roots: string[] = [];
  afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
  });

  async function workspace(): Promise<{ root: string; agent: string; outside: string }> {
    const root = await mkdtemp(join(tmpdir(), "openbot-page-file-"));
    roots.push(root);
    const agent = join(root, "agent");
    const outside = join(root, "outside.html");
    await mkdir(join(agent, "renders"), { recursive: true, mode: 0o700 });
    await writeFile(outside, "<html>outside</html>");
    return { root, agent, outside };
  }

  it("reads a full-size multibyte HTML file and writes it through the tool with its digest and new revision", async () => {
    const { agent } = await workspace();
    const html = `<html><body>${"Łódź 🌐 ".repeat(5300)}</body></html>`;
    expect(Buffer.byteLength(html, "utf8")).toBeGreaterThan(65_536);
    await writeFile(join(agent, "renders", "page.html"), html);
    const pages = new MemoryPages();
    const write = await Effect.runPromise(
      runDashboardPageTool(
        pages,
        "agent-1",
        { action: "write", title: "Refresh", htmlFile: "renders/page.html", htmlSha256: sha256(html) },
        [],
        () => "page-1",
        { workspacePath: agent },
      ),
    );
    expect(write.success).toBe(true);
    expect(responseBody(write)).toMatchObject({ pageId: "page-1", created: true, revision: "rev-000001" });
    expect(pages.snapshot.pages[0]?.html).toBe(html);
  });

  it("preserves a leading UTF-8 BOM so htmlSha256 matches the file bytes", async () => {
    const { agent } = await workspace();
    const bytes = Buffer.from("\uFEFF<html>bom</html>", "utf8");
    await writeFile(join(agent, "renders", "bom.html"), bytes);
    expect(await readDashboardPageHtmlFile(agent, "renders/bom.html")).toBe(bytes.toString("utf8"));
    const pages = new MemoryPages();
    const write = await Effect.runPromise(
      runDashboardPageTool(
        pages,
        "agent-1",
        {
          action: "write",
          title: "BOM",
          htmlFile: "renders/bom.html",
          htmlSha256: createHash("sha256").update(bytes).digest("hex"),
        },
        [],
        () => "page-1",
        { workspacePath: agent },
      ),
    );
    expect(write.success).toBe(true);
    expect(pages.snapshot.pages[0]?.html).toBe(bytes.toString("utf8"));
  });

  it("uses htmlFile with ifRevision: refuses a stale token, accepts a matching token, and advances on identical bytes", async () => {
    const { agent } = await workspace();
    const first = "<html><body>one</body></html>";
    const second = "<html><body>two</body></html>";
    await writeFile(join(agent, "renders", "one.html"), first);
    await writeFile(join(agent, "renders", "two.html"), second);
    const pages = new MemoryPages();
    const options = { workspacePath: agent };
    const created = await Effect.runPromise(
      runDashboardPageTool(
        pages,
        "agent-1",
        { action: "write", title: "Report", htmlFile: "renders/one.html" },
        [],
        () => "page-1",
        options,
      ),
    );
    expect(created.success).toBe(true);
    const stale = await Effect.runPromise(
      runDashboardPageTool(
        pages,
        "agent-1",
        { action: "write", pageId: "page-1", htmlFile: "renders/two.html", ifRevision: "rev-000000" },
        [],
        () => "page-2",
        options,
      ),
    );
    expect(stale.success).toBe(false);
    expect(pages.snapshot.pages[0]?.html).toBe(first);
    expect(pages.snapshot.pages[0]?.revision).toBe("rev-000001");

    const updated = await Effect.runPromise(
      runDashboardPageTool(
        pages,
        "agent-1",
        { action: "write", pageId: "page-1", htmlFile: "renders/two.html", ifRevision: "rev-000001" },
        [],
        () => "page-2",
        options,
      ),
    );
    expect(updated.success).toBe(true);
    expect(responseBody(updated)).toMatchObject({ revision: "rev-000002" });
    expect(pages.snapshot.pages[0]?.html).toBe(second);

    const identical = await Effect.runPromise(
      runDashboardPageTool(
        pages,
        "agent-1",
        { action: "write", pageId: "page-1", htmlFile: "renders/two.html", ifRevision: "rev-000002" },
        [],
        () => "page-2",
        options,
      ),
    );
    expect(identical.success).toBe(true);
    expect(responseBody(identical)).toMatchObject({ revision: "rev-000003" });
    const read = await Effect.runPromise(
      runDashboardPageTool(pages, "agent-1", { action: "read", pageId: "page-1" }, [], () => "page-2", options),
    );
    expect(responseBody(read).page).toMatchObject({ revision: "rev-000003", html: second });
  });

  it("refuses mixed inputs, missing workspace and a digest mismatch without changing the page", async () => {
    const { agent } = await workspace();
    const html = "<html>body</html>";
    await writeFile(join(agent, "renders", "page.html"), html);
    const pages = new MemoryPages();
    const create = (args: DashboardPageToolArguments, workspacePath: string | null = agent) =>
      Effect.runPromise(
        runDashboardPageTool(pages, "agent-1", args, [], () => "page-1", {
          ...(workspacePath === null ? {} : { workspacePath }),
        }),
      );

    expect(
      (await create({ action: "write", title: "X", htmlFile: "renders/page.html", html: "<p>x</p>" })).success,
    ).toBe(false);
    expect((await create({ action: "write", title: "X", htmlFile: "renders/page.html" }, null)).success).toBe(false);
    expect(
      (await create({ action: "write", title: "X", htmlFile: "renders/page.html", htmlSha256: "0".repeat(64) }))
        .success,
    ).toBe(false);
    expect((await create({ action: "write", title: "X", html: html, htmlSha256: "0".repeat(64) })).success).toBe(false);
    expect((await create({ action: "write", title: "X", html: "<p>x</p>", ifRevision: "rev-٠٠٠٠٠١" })).success).toBe(
      false,
    );
    expect(pages.snapshot.pages).toHaveLength(0);
  });

  it("reports every file bound and containment refusal without writing", async () => {
    const { agent, outside } = await workspace();
    await mkdir(join(agent, "adir"));
    await writeFile(join(agent, "renders", "invalid.html"), Buffer.from([0x3c, 0x68, 0xff, 0xfe]));
    await writeFile(join(agent, "renders", "empty.html"), "   \n");
    await writeFile(join(agent, "renders", "redacted.html"), "<p>[redacted]</p>");
    await writeFile(join(agent, "renders", "huge.html"), Buffer.alloc(DASHBOARD_PAGE_FILE_MAX_BYTES + 1, "a"));
    await writeFile(join(agent, "renders", "long.html"), "a".repeat(DASHBOARD_PAGE_LIMITS.html + 1));
    await symlink(outside, join(agent, "renders", "link.html"));
    await symlink(join(agent, "..", "outside.html"), join(agent, "renders", "link2.html"));

    expect(await fileError(readDashboardPageHtmlFile(agent, "renders/missing.html"))).toBe("file-missing");
    expect(await fileError(readDashboardPageHtmlFile(agent, "../outside.html"))).toBe("file-outside-workspace");
    expect(await fileError(readDashboardPageHtmlFile(agent, outside))).toBe("file-outside-workspace");
    expect(await fileError(readDashboardPageHtmlFile(agent, "renders/link.html"))).toBe("file-outside-workspace");
    expect(await fileError(readDashboardPageHtmlFile(agent, "renders/link2.html"))).toBe("file-outside-workspace");
    expect(await fileError(readDashboardPageHtmlFile(agent, "adir"))).toBe("not-regular-file");
    expect(await fileError(readDashboardPageHtmlFile(agent, "renders/invalid.html"))).toBe("invalid-utf8");
    expect(await fileError(readDashboardPageHtmlFile(agent, "renders/huge.html"))).toBe("file-too-large");
    expect(await fileError(readDashboardPageHtmlFile(agent, "renders/long.html"))).toBe("content-too-large");
    expect(await fileError(readDashboardPageHtmlFile(agent, ""))).toBe("bad-file-path");
    expect(await fileError(readDashboardPageHtmlFile(agent, "renders/\0x.html"))).toBe("bad-file-path");
    expect(await fileError(readDashboardPageHtmlFile(join(agent, "missing-workspace"), "x.html"))).toBe("no-workspace");
    expect(await readDashboardPageHtmlFile(agent, join(agent, "adir", "..", "renders", "empty.html"))).toContain(" ");
    expect(await readDashboardPageHtmlFile(agent, join(agent, "..", "agent", "renders", "empty.html"))).toContain(" ");

    const pages = new MemoryPages();
    const options = { workspacePath: agent };
    for (const [file, expected] of [
      ["renders/empty.html", "htmlFile is empty"],
      ["renders/redacted.html", "hidden text [redacted]"],
      ["renders/link.html", "inside your workspace"],
      ["renders/huge.html", "too large"],
      ["renders/missing.html", "not found"],
    ] as const) {
      const result = await Effect.runPromise(
        runDashboardPageTool(
          pages,
          "agent-1",
          { action: "write", title: "X", htmlFile: file },
          [],
          () => "page-1",
          options,
        ),
      );
      expect(result.success).toBe(false);
      expect(result.contentItems[0]?.text).toContain(expected);
    }
    expect(pages.snapshot.pages).toHaveLength(0);
  });

  it("accepts an absolute path inside the workspace and the exact 256,000 ASCII character boundary", async () => {
    const { agent } = await workspace();
    const html = "a".repeat(DASHBOARD_PAGE_LIMITS.html);
    const file = join(agent, "renders", "boundary.html");
    await writeFile(file, html);
    expect(await readDashboardPageHtmlFile(agent, file)).toBe(html);
  });

  it("keeps the Send guidance: the button hint shows for Markdown with actions, not for HTML or plain Markdown", async () => {
    expect(DASHBOARD_PAGE_TOOL_DESCRIPTION).toContain("htmlFile");
    expect(DASHBOARD_PAGE_TOOL_DESCRIPTION).toContain("ifRevision for a conditional write");
    expect(DASHBOARD_PAGE_TOOL_DESCRIPTION).toContain("routineId");
    expect(DASHBOARD_PAGE_TOOL_DESCRIPTION).toContain("HTML: preview first.");
    const pages = new MemoryPages();
    let nextId = 0;
    const run = (args: DashboardPageToolArguments) =>
      Effect.runPromise(runDashboardPageTool(pages, "agent-1", args, [], () => `page-${++nextId}`));

    const markdown = await run({
      action: "write",
      title: "Choice",
      markdown: '## Pick\n\n[Approve](action:approve "primary")',
    });
    expect(markdown.success).toBe(true);
    expect(responseBody(markdown).next).toContain("A click on a page button only selects it.");
    expect(responseBody(markdown).next).toContain("You get the choice after the user presses Send on the page.");

    const html = await run({ action: "write", title: "Plain", html: "<html><body>plain</body></html>" });
    expect(html.success).toBe(true);
    expect(responseBody(html).next ?? "").not.toContain("only selects it");

    const plainMarkdown = await run({ action: "write", title: "Note", markdown: "## Note\n\nJust text." });
    expect(plainMarkdown.success).toBe(true);
    expect(responseBody(plainMarkdown).next ?? "").not.toContain("only selects it");
  });
});
