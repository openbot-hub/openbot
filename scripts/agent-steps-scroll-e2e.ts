import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type Page } from "playwright-core";

const OUT = resolve(import.meta.dirname, "../.openbot-build/agent-steps-scroll-e2e");
const STORY = "conversation-agentsteps--running-long";
const VIEWPORT = ".agent-steps-viewport";
const GROWTH = 100;
const TOLERANCE = 1;
const storybook = option("storybook");
const browserExecutable = option("browser");
assert.ok(storybook, "Pass --storybook=<url> with the URL that `bun run storybook` reports.");

function option(name: string): string | undefined {
  return process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
}

interface Position {
  scrollTop: number;
  scrollHeight: number;
  firstStepVisible: boolean;
  newestStepVisible: boolean;
}

interface Report {
  followsNewest?: Position;
  afterScrollUp?: Position;
  heldWhileStepsArrive?: Position;
  firstStep?: Position;
  followsAgain?: Position;
  passed: boolean;
  error?: string;
}

function position(page: Page): Promise<Position> {
  return page.locator(VIEWPORT).evaluate((viewport) => {
    const steps = viewport.querySelectorAll("[data-step-id]");
    const view = viewport.getBoundingClientRect();
    const visible = (step: Element | null) => {
      const box = step?.getBoundingClientRect();
      return box !== undefined && box.top >= view.top - 1 && box.bottom <= view.bottom + 1;
    };
    return {
      scrollTop: viewport.scrollTop,
      scrollHeight: viewport.scrollHeight,
      firstStepVisible: visible(steps.item(0)),
      newestStepVisible: visible(steps.item(steps.length - 1)),
    };
  });
}

async function afterGrowth(page: Page): Promise<Position> {
  const { scrollHeight } = await position(page);
  await page.waitForFunction(([selector, height]) => (document.querySelector(selector)?.scrollHeight ?? 0) >= height, [
    VIEWPORT,
    scrollHeight + GROWTH,
  ] as const);
  await page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(undefined)))),
  );
  return position(page);
}

async function wheelUntil(page: Page, deltaY: number, reached: (now: Position) => boolean): Promise<Position> {
  for (let turn = 0; turn < 60; turn += 1) {
    await page.mouse.wheel(0, deltaY);
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(() => done(undefined)))),
    );
    const now = await position(page);
    if (reached(now)) return now;
  }
  throw new Error(`The wheel did not move the steps: ${JSON.stringify(await position(page))}`);
}

async function check(page: Page, report: Report): Promise<void> {
  await page.goto(`${storybook}/iframe.html?id=${STORY}&viewMode=story`, { timeout: 60_000 });
  await page.locator(VIEWPORT).waitFor({ timeout: 60_000 });
  await page.waitForFunction((selector) => {
    const viewport = document.querySelector(selector);
    return viewport !== null && viewport.scrollHeight > viewport.clientHeight;
  }, VIEWPORT);
  await page.locator(VIEWPORT).hover();

  report.followsNewest = await afterGrowth(page);
  assert.ok(report.followsNewest.newestStepVisible, "The steps do not follow the newest step.");

  const start = report.followsNewest.scrollTop;
  report.afterScrollUp = await wheelUntil(page, -60, (now) => now.scrollTop < start);
  report.heldWhileStepsArrive = await afterGrowth(page);
  assert.ok(
    Math.abs(report.heldWhileStepsArrive.scrollTop - report.afterScrollUp.scrollTop) <= TOLERANCE,
    "A new step moved the steps after a scroll up.",
  );

  report.firstStep = await wheelUntil(page, -400, (now) => now.scrollTop === 0);
  assert.ok(report.firstStep.firstStepVisible, "The first step is not visible at the start of the list.");
  await page.screenshot({ path: resolve(OUT, "first-step.png") });

  await wheelUntil(page, 400, (now) => now.newestStepVisible);
  report.followsAgain = await afterGrowth(page);
  assert.ok(report.followsAgain.newestStepVisible, "The steps do not follow again after a scroll down.");
}

mkdirSync(OUT, { recursive: true });
const report: Report = { passed: false };
const browser = await chromium.launch(
  browserExecutable
    ? { executablePath: resolve(browserExecutable), args: ["--disable-smooth-scrolling", "--no-sandbox"] }
    : { channel: "chrome", args: ["--disable-smooth-scrolling"] },
);
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 500 } });
  page.setDefaultTimeout(15_000);
  await check(page, report);
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
  process.exitCode = 1;
} finally {
  await browser.close();
  writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report)}\n`);
}
