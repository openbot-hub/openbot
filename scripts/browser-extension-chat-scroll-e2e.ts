import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import solidPlugin from "@solidjs/vite-plugin";
import tailwindcss from "@tailwindcss/vite";
import { type Browser, chromium, type Page } from "playwright-core";
import { build } from "vite";
import type { ChatScrollView } from "../apps/browser-extension/src/stories/chat-scroll-e2e-scene";
import { lazyLanguageCatalogs } from "../packages/i18n/src/vite-plugin";

const projectRoot = path.resolve(import.meta.dirname, "..");
const outputDirectory = path.join(projectRoot, ".openbot-build/browser-extension-chat-scroll-e2e");
const browserExecutable = process.argv
  .find((argument) => argument.startsWith("--browser-executable="))
  ?.slice("--browser-executable=".length);

const PAGE_URL = "http://localhost/";
const PAGE_HTML =
  '<!doctype html><html lang="en"><head><link rel="stylesheet" href="/page.css"></head><body></body><script type="module" src="/page.js"></script></html>';
const LIST = ".ch-list";
const AT_END_PX = 30;
const AWAY_PX = 300;
const TURNS = 5;
const SWITCHES = 40;
const LINE = "This is a line of a message that has some words in it. ";
const STREAMED_PARTS = 8;

async function buildPage(directory: string): Promise<void> {
  await build({
    configFile: false,
    root: projectRoot,
    logLevel: "error",
    plugins: [lazyLanguageCatalogs(), tailwindcss(), solidPlugin({ performanceTracks: false })],
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
      "import.meta.env.VITE_OPENBOT_API_URL": JSON.stringify(PAGE_URL),
      "import.meta.env.VITE_OPENBOT_WEB_URL": JSON.stringify(PAGE_URL),
      "import.meta.env.VITE_OPENBOT_ANALYTICS_URL": JSON.stringify(""),
      "import.meta.env.VITE_OPENBOT_X_RULES_URL": JSON.stringify(PAGE_URL),
    },
    resolve: { dedupe: ["solid-js", "@solidjs/web", "@solidjs/signals"] },
    build: {
      outDir: directory,
      emptyOutDir: false,
      minify: false,
      copyPublicDir: false,
      reportCompressedSize: false,
      lib: {
        entry: path.join(projectRoot, "apps/browser-extension/src/stories/chat-scroll-e2e-page.tsx"),
        formats: ["es"],
        fileName: () => "page.js",
        cssFileName: "page",
      },
    },
  });
}

function pixelsFromEnd(page: Page): Promise<number> {
  return page.locator(LIST).evaluate((list) => Math.round(list.scrollHeight - list.scrollTop - list.clientHeight));
}

function frames(page: Page): Promise<void> {
  return page.evaluate(
    () =>
      new Promise<void>((done) =>
        requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
      ),
  );
}

async function turn(page: Page, view: ChatScrollView, during?: () => Promise<void>): Promise<number> {
  await page.evaluate(() => window.chatScroll.addMessage(true, "Next question"));
  await frames(page);
  if (view === "chat") {
    const messageId = crypto.randomUUID();
    for (let part = 0; part < STREAMED_PARTS; part += 1) {
      await page.evaluate(({ id, text }) => window.chatScroll.streamText(id, text), {
        id: messageId,
        text: LINE.repeat(2),
      });
      await frames(page);
    }
  }
  await during?.();
  await page.evaluate((text) => window.chatScroll.addMessage(false, text), LINE.repeat(16));
  await frames(page);
  return pixelsFromEnd(page);
}

async function pointAtList(page: Page): Promise<{ x: number; y: number; height: number }> {
  const box = await page.locator(LIST).boundingBox();
  assert.ok(box);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  return box;
}

async function wheel(page: Page, distance: number): Promise<void> {
  await pointAtList(page);
  await page.mouse.wheel(0, distance);
  await page.waitForFunction(
    ({ selector, away, up }) => {
      const list = document.querySelector(selector);
      if (!list) return false;
      const fromEnd = list.scrollHeight - list.scrollTop - list.clientHeight;
      return up ? fromEnd > away : fromEnd < 1;
    },
    { selector: LIST, away: AWAY_PX, up: distance < 0 },
  );
  await frames(page);
}

async function swipeDown(page: Page, distance: number): Promise<void> {
  const box = await pointAtList(page);
  const session = await page.context().newCDPSession(page);
  const x = box.x + 100;
  const start = box.y + box.height / 2;
  await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: start }] });
  for (let moved = 10; moved <= distance; moved += 10) {
    await session.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: start + moved }] });
    await frames(page);
  }
  await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}

async function whileStreaming(page: Page, action: () => Promise<void>): Promise<void> {
  const messageId = crypto.randomUUID();
  await page.evaluate(({ id, text }) => window.chatScroll.streamText(id, text), {
    id: messageId,
    text: LINE.repeat(12),
  });
  await frames(page);
  const timer = await page.evaluate(
    (id) => window.setInterval(() => window.chatScroll.streamText(id, "more words "), 16),
    messageId,
  );
  await action();
  await page.evaluate((id) => window.clearInterval(id), timer);
  await frames(page);
}

const follows = (values: number[]) => values.every((value) => value <= AT_END_PX);
const staysAway = (values: number[]) => values.every((value) => value > AWAY_PX);

interface Case {
  name: string;
  views: ChatScrollView[];
  run: (page: Page, view: ChatScrollView) => Promise<number[]>;
  passes: (values: number[]) => boolean;
}

const both: ChatScrollView[] = ["chat", "channel"];
const cases: Case[] = [
  {
    name: "follows replies while old messages leave a full window",
    views: both,
    run: async (page, view) => {
      const values = [await pixelsFromEnd(page)];
      for (let index = 0; index < TURNS; index += 1) values.push(await turn(page, view));
      return values;
    },
    passes: follows,
  },
  {
    name: "follows replies after the panel changes its size",
    views: both,
    run: async (page, view) => {
      const values: number[] = [];
      for (const [width, height] of [
        [380, 560],
        [300, 640],
        [380, 400],
        [500, 360],
      ] as const) {
        await page.setViewportSize({ width, height });
        await frames(page);
        values.push(await pixelsFromEnd(page), await turn(page, view));
      }
      return values;
    },
    passes: follows,
  },
  {
    name: "follows replies while the message box holds a long draft",
    views: both,
    run: async (page, view) => {
      await page.getByRole("textbox").fill("one\ntwo\nthree\nfour\nfive");
      await frames(page);
      const values = [await pixelsFromEnd(page)];
      for (let index = 0; index < TURNS; index += 1) values.push(await turn(page, view));
      return values;
    },
    passes: follows,
  },
  {
    name: "stays where the wheel moved it while the agent writes",
    views: both,
    run: async (page, view) => [await turn(page, view, () => wheel(page, -900)), await turn(page, view)],
    passes: staysAway,
  },
  {
    name: "stays where the keyboard moved it while the agent writes",
    views: both,
    run: async (page, view) => [
      await turn(page, view, async () => {
        await page.locator(LIST).click();
        await page.keyboard.press("PageUp");
        await page.waitForFunction(
          ({ selector, away }) => {
            const list = document.querySelector(selector);
            return list !== null && list.scrollHeight - list.scrollTop - list.clientHeight > away;
          },
          { selector: LIST, away: AWAY_PX },
        );
      }),
    ],
    passes: staysAway,
  },
  {
    name: "stays where a finger on the streamed reply moved it",
    views: ["chat"],
    run: async (page) => {
      await whileStreaming(page, () => swipeDown(page, 200));
      return [await pixelsFromEnd(page)];
    },
    passes: staysAway,
  },
  {
    name: "follows a reply that comes after Shift+Tab in the message box",
    views: both,
    run: async (page, view) => {
      await page.getByRole("textbox").click();
      await page.keyboard.press("Shift+Tab");
      return [await turn(page, view), await turn(page, view)];
    },
    passes: follows,
  },
  {
    name: "follows again after a return to the end",
    views: both,
    run: async (page, view) => {
      await wheel(page, -900);
      await wheel(page, 5000);
      return [await turn(page, view)];
    },
    passes: follows,
  },
  {
    name: "opens at the end when a scrolled chat changes to another agent",
    views: ["chat"],
    run: async (page) => {
      const values: number[] = [];
      for (let index = 0; index < SWITCHES; index += 1) {
        if (index % 2 === 0) await wheel(page, -900);
        await page.evaluate(
          (agentId) =>
            new Promise<void>((done) =>
              setTimeout(() => {
                window.chatScroll.openChat(agentId);
                done();
              }, 7),
            ),
          index % 2 === 0 ? "launch" : "chief",
        );
        await frames(page);
        await page.locator(`${LIST} .ch-bubble`).nth(10).waitFor();
        await frames(page);
        values.push(await pixelsFromEnd(page));
      }
      return values;
    },
    passes: follows,
  },
];

async function openPage(browser: Browser, directory: string, view: ChatScrollView): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 380, height: 640 }, hasTouch: true });
  await page.route(`${PAGE_URL}**`, (route) => {
    const { pathname } = new URL(route.request().url());
    return pathname === "/"
      ? route.fulfill({ contentType: "text/html", body: PAGE_HTML })
      : route.fulfill({ path: path.join(directory, path.basename(pathname)) });
  });
  await page.goto(view === "channel" ? `${PAGE_URL}#channel` : PAGE_URL);
  await page.waitForFunction((selector) => document.querySelectorAll(selector).length > 40, `${LIST} .ch-bubble`);
  await frames(page);
  return page;
}

const workspace = await mkdtemp(path.join(tmpdir(), "openbot-extension-chat-scroll-"));
const results: { name: string; view: ChatScrollView; pixelsFromEnd: number[]; errors: string[]; passed: boolean }[] =
  [];
try {
  await mkdir(outputDirectory, { recursive: true });
  await buildPage(workspace);
  const browser = await chromium.launch(
    browserExecutable ? { executablePath: browserExecutable, args: ["--no-sandbox"] } : { channel: "chrome" },
  );
  try {
    await Promise.all(
      cases.flatMap(({ name, views, run, passes }) =>
        views.map(async (view) => {
          const page = await openPage(browser, workspace, view);
          const errors: string[] = [];
          page.on("pageerror", (error) => errors.push(error.message));
          const values = await run(page, view);
          results.push({ name, view, pixelsFromEnd: values, errors, passed: passes(values) && errors.length === 0 });
          await page.close();
        }),
      ),
    );
  } finally {
    await browser.close();
  }
} finally {
  await rm(workspace, { recursive: true, force: true });
}

const failed = results.filter((result) => !result.passed).map((result) => `${result.view}: ${result.name}`);
const report = { status: failed.length === 0 ? "passed" : "failed", results };
await writeFile(path.join(outputDirectory, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
process.stdout.write(`${JSON.stringify(report)}\n`);
assert.deepEqual(failed, [], "The extension chat left the reader's place, or stopped following new replies.");
