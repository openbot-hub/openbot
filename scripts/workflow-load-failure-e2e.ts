import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { translateFor } from "@openbot/i18n";
import { chromium, type Page } from "playwright-core";

import { dockStoryOptions } from "./browser-fixture";

const OUT = resolve(import.meta.dirname, "../.openbot-build/workflow-load-failure-e2e");
const STORY_ID = "workflows--in-app-load-failed";
const START_WAIT_MS = 180_000;
const REASON = "The server did not answer in time.";
const { storybook, browserExecutable } = dockStoryOptions();
const english = translateFor("en");

interface Report {
  cases: string[];
  pageErrors: string[];
  error?: string;
  passed: boolean;
}

const report: Report = { cases: [], pageErrors: [], passed: false };
const loadError = (page: Page) => page.getByRole("alert").filter({ hasText: english("workflow.page.loadFailed") });
const canvas = (page: Page) => page.getByRole("main", { name: english("workflow.canvas.label", { name: "" }) });

async function openFailedPage(): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: 1100, height: 720 } });
  page.on("pageerror", (error) => report.pageErrors.push(error.message));
  await page.goto(`${storybook}/iframe.html?id=${STORY_ID}&viewMode=story`, { timeout: START_WAIT_MS });
  await page
    .getByRole("navigation", { name: english("app.rail.label") })
    .getByRole("button", { name: english("app.rail.workflows"), exact: true })
    .click({ timeout: START_WAIT_MS });
  await loadError(page).waitFor({ timeout: START_WAIT_MS });
  return page;
}

const serverEvent = (page: Page, name: "story-server-answers" | "story-server-reconnects") =>
  page.evaluate((type) => window.dispatchEvent(new Event(type)), name);

async function failAgain(page: Page, load: () => Promise<unknown>): Promise<void> {
  const shown = await loadError(page).elementHandle();
  assert.ok(shown, "The load error is not on the page.");
  await load();
  await shown.waitForElementState("hidden");
  await loadError(page).waitFor();
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch(
  browserExecutable ? { executablePath: resolve(browserExecutable), args: ["--no-sandbox"] } : { channel: "chrome" },
);
try {
  const page = await openFailedPage();
  assert.match(await loadError(page).innerText(), new RegExp(REASON, "u"));
  assert.equal(await page.getByText(REASON).count(), 1, "The reason must show one time, with no toast.");
  await page.screenshot({ path: resolve(OUT, "failed.png") });
  report.cases.push("A failed first load shows the error, its reason and Retry on the page.");

  const retry = loadError(page).getByRole("button", { name: english("common.retry"), exact: true });
  await failAgain(page, () => retry.click());
  report.cases.push("A Retry that fails shows the error again.");

  await serverEvent(page, "story-server-answers");
  await retry.click();
  await canvas(page).waitFor();
  assert.equal(await loadError(page).count(), 0, "The error must go when a workflow opens.");
  await page.screenshot({ path: resolve(OUT, "retried.png") });
  report.cases.push("A Retry that works opens a workflow.");
  await page.close();

  const reconnecting = await openFailedPage();
  await failAgain(reconnecting, () => serverEvent(reconnecting, "story-server-reconnects"));
  await serverEvent(reconnecting, "story-server-answers");
  await serverEvent(reconnecting, "story-server-reconnects");
  await canvas(reconnecting).waitFor();
  assert.equal(await loadError(reconnecting).count(), 0, "The error must go when the server is back.");
  report.cases.push("The page loads again by itself when the server is back.");

  assert.deepEqual(report.pageErrors, []);
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
  throw error;
} finally {
  writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  await browser.close();
}
