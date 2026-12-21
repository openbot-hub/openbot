import assert from "node:assert/strict";
import { createServer, type ServerResponse } from "node:http";
import { join } from "node:path";
import { redactText } from "@openbot/logging";
import { app, BrowserWindow, webContents } from "electron";
import { BrowserHost } from "../src/backend/browser-host";
import { runCauseEffect } from "../src/backend/effect-boundary";
import {
  argument,
  fixturePaths,
  fixtureProgress,
  hiddenFixtureWindow,
  launchFixture,
  listenOnLoopback,
  writeFixtureReport,
} from "./browser-electron-fixture";

const AGENT_LOAD_DEADLINE_MS = 100_000;
const CLEANUP_WAIT_MS = 10_000;

const { fixtureRoot, reportPath } = fixturePaths();
const runId = argument("run-id");
const { cases, phase, recordCases, currentPhase } = fixtureProgress(runId);
const statePath = join(fixtureRoot, "tabs.json");

let savedPageStalls = false;
const stalledResponses: ServerResponse[] = [];
const server = createServer((request, response) => {
  if (request.url === "/saved" && savedPageStalls) {
    stalledResponses.push(response);
    return;
  }
  response.setHeader("Content-Type", "text/html; charset=utf-8");
  response.end(`<!doctype html><meta charset="utf-8"><title>${request.url}</title><p>${request.url}</p>`);
});

let browser: BrowserHost | undefined;

void launchFixture(fixtureRoot, main);

async function main(): Promise<void> {
  phase("entry-start");
  try {
    const port = await listenOnLoopback(server);
    const page = (name: string) => `http://127.0.0.1:${port}/${name}`;
    await app.whenReady();

    phase("save-tab");
    const first = new BrowserHost(hiddenFixtureWindow(), join(fixtureRoot, "downloads"), statePath);
    browser = first;
    const tab = await runCauseEffect(first.open(page("saved"), "thread-a", "agent-a"));
    await runCauseEffect(first.destroy());
    browser = undefined;

    phase("restore-stalled-page");
    savedPageStalls = true;
    const second = new BrowserHost(hiddenFixtureWindow(), join(fixtureRoot, "downloads"), statePath);
    browser = second;
    await runCauseEffect(second.restore());
    assert(
      second.listTabs().some((candidate) => candidate.id === tab.id),
      "The saved tab did not come back after the restart.",
    );

    const started = Date.now();
    const load = runCauseEffect(second.loadUrl(tab.id, page("after")));
    let deadline: NodeJS.Timeout | undefined;
    const expired = new Promise<never>((_resolve, reject) => {
      deadline = setTimeout(
        () => reject(new Error("The agent load waited behind the stalled restore of the saved page.")),
        AGENT_LOAD_DEADLINE_MS,
      );
    });
    try {
      await Promise.race([load, expired]);
    } finally {
      clearTimeout(deadline);
    }
    assert(stalledResponses.length > 0, "The restore did not request the saved page.");
    recordCases("restore-requested-stalled-saved-page");
    const loaded = webContents.getAllWebContents().some((contents) => contents.getURL() === page("after"));
    assert(loaded, "The tab did not show the page that the agent loaded.");
    recordCases("agent-load-runs-after-stalled-restore");

    await writeFixtureReport(reportPath, {
      status: "passed",
      runId,
      sourceSha: argument("source-sha"),
      harnessRuntime: argument("harness-runtime"),
      bunVersion: argument("bun-version"),
      electron: process.versions.electron,
      agentLoadMs: Date.now() - started,
      cases,
      scope:
        "Owned hidden native process, temporary profile, and a loopback page that stops answering after the restart. BrowserHost restart from the saved tab file, then an agent load on the restored tab. No provider calls, no agent service, no Team API transport.",
    });
  } catch (error) {
    await writeFixtureReport(reportPath, {
      status: "failed",
      runId,
      sourceSha: argument("source-sha"),
      phase: currentPhase(),
      cases,
      reason: redactText(String(error)),
    });
    process.exitCode = 1;
  } finally {
    phase("native-cleanup");
    for (const response of stalledResponses) response.destroy();
    if (browser) {
      const destroyed = runCauseEffect(browser.destroy()).catch(() => undefined);
      await Promise.race([destroyed, new Promise((resolve) => setTimeout(resolve, CLEANUP_WAIT_MS))]);
    }
    for (const window of BrowserWindow.getAllWindows()) window.destroy();
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    app.exit(Number(process.exitCode ?? 0));
  }
}
