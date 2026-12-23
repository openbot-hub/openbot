import assert from "node:assert/strict";
import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { join } from "node:path";
import { redactText } from "@openbot/logging";
import { app, type BrowserWindow, webContents } from "electron";
import { BrowserHost } from "../src/backend/browser-host";
import { runCauseEffect } from "../src/backend/effect-boundary";
import {
  argument,
  destroyFixture,
  fixturePaths,
  fixtureProgress,
  hiddenFixtureWindow,
  launchFixture,
  listenOnLoopback,
  writeFixtureReport,
} from "./browser-electron-fixture";

const { fixtureRoot, reportPath } = fixturePaths();
const runId = argument("run-id");
const { cases, phase, recordCases, currentPhase } = fixtureProgress(runId);
const TOKEN = "fixture-sign-in-token";
const PAGE = `<!doctype html><meta charset="utf-8"><title>vpn</title>
<a id="app" href="globalprotectcallback:${TOKEN}">Open GlobalProtect</a>
<a id="mail" href="mailto:help@example.com">Mail</a>
<a id="redirect" href="/redirect">Redirect</a>
<a id="popup" target="_blank" href="zoommtg:${TOKEN}">Popup</a>
<a id="script" href="javascript:void(document.title='script ran')">Script</a>
<iframe id="frame" src="/frame"></iframe>`;
const FRAME = `<!doctype html><title>frame</title><a id="app" href="msteams:${TOKEN}">Teams</a>`;

function site(request: IncomingMessage, response: ServerResponse): void {
  if (request.url === "/redirect") {
    response.writeHead(302, { Location: `slack:${TOKEN}` }).end();
    return;
  }
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  response.end(request.url === "/frame" ? FRAME : PAGE);
}

let browser: BrowserHost | undefined;
let window: BrowserWindow | undefined;
const server = createServer(site);

void launchFixture(fixtureRoot, main);

async function main(): Promise<void> {
  phase("entry-start");
  try {
    const origin = `http://127.0.0.1:${await listenOnLoopback(server)}`;
    await app.whenReady();
    window = hiddenFixtureWindow();
    browser = new BrowserHost(window, join(fixtureRoot, "downloads"), join(fixtureRoot, "tabs.json"));
    const host = browser;
    const opened = await runCauseEffect(host.open(`${origin}/`, "fixture-thread", "fixture-agent"));
    const tab = () => {
      const found = host.listTabs().find((entry) => entry.id === opened.id);
      assert(found, "The tab is missing.");
      return found;
    };
    const until = (test: () => boolean) =>
      new Promise<void>((resolve) => {
        if (test()) {
          resolve();
          return;
        }
        const stop = host.onChanged(() => {
          if (!test()) return;
          stop();
          resolve();
        });
      });
    const show = (visible: boolean) =>
      runCauseEffect(host.setVisible({ visible, bounds: { x: 0, y: 0, width: 800, height: 600 } }));
    const contents = webContents.getAllWebContents().find((item) => item.getURL() === `${origin}/`);
    assert(contents, "The tab contents are missing.");
    const click = (id: string) => contents.executeJavaScript(`document.getElementById("${id}").click()`, true);
    const load = async (path: string) => {
      await contents.loadURL(`${origin}${path}`);
      await until(() => !tab().loading && tab().appLink === undefined);
    };
    const notedAfter = async (id: string) => {
      const before = tab().appLink?.id;
      await click(id);
      await until(() => tab().appLink !== undefined && tab().appLink?.id !== before);
      assert.equal(contents.getURL().startsWith(origin), true);
      return tab().appLink?.id;
    };
    await runCauseEffect(host.activate(opened.id));

    phase("cases");
    await show(false);
    await click("app");
    await click("popup");
    await until(() => tab().popupFailure !== undefined);
    assert.equal(tab().appLink, undefined);
    recordCases("nobody-watches-no-note-and-popup-message-stays");

    await show(true);
    await load("/?watched");
    const first = await notedAfter("app");
    recordCases("link-in-the-tab-shows-a-note");

    await click("app");
    await click("script");
    await until(() => tab().title === "script ran");
    assert.equal(tab().appLink?.id, first);
    recordCases("same-app-again-keeps-one-note", "script-link-shows-no-note");

    await notedAfter("mail");
    recordCases("other-app-shows-a-new-note");

    await load("/?next");
    recordCases("next-page-clears-the-note");

    await notedAfter("redirect");
    recordCases("redirect-shows-a-note");

    await load("/?popup");
    const popupMessage = tab().popupFailure?.id;
    await notedAfter("popup");
    assert.equal(tab().popupFailure?.id, popupMessage);
    assert.equal(host.listTabs().length, 1);
    recordCases("popup-shows-the-note-and-no-popup-message");

    await load("/?frame");
    const frame = contents.mainFrame.frames[0];
    assert(frame, "The frame is missing.");
    await frame.executeJavaScript(`document.getElementById("app").click()`, true);
    await until(() => tab().appLink !== undefined);
    recordCases("link-in-a-frame-shows-a-note");

    assert.equal(JSON.stringify(host.listTabs()).includes(TOKEN), false);
    recordCases("tab-state-holds-no-link");
    await writeFixtureReport(reportPath, {
      status: "passed",
      runId,
      sourceSha: argument("source-sha"),
      harnessRuntime: argument("harness-runtime"),
      bunVersion: argument("bun-version"),
      electron: process.versions.electron,
      cases,
      scope:
        "Owned hidden native process, temporary profile, and a loopback HTTP fixture site. BrowserHost only: no Team API transport, no renderer, no real app.",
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
    await destroyFixture(browser, window);
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
    app.exit(Number(process.exitCode ?? 0));
  }
}
