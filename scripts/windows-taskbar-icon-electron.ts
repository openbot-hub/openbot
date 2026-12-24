import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { Effect } from "effect";
import { app, BrowserWindow } from "electron";
import { refreshTaskbarButtons, setWindowTaskbarIdentity } from "../src/main/windows-taskbar-icon";
import { argument, fixturePaths, launchFixture } from "./browser-electron-fixture";

const APP_ID = "app.openbot.desktop.taskbar-fixture";
const { fixtureRoot, reportPath } = fixturePaths();
const cases: string[] = [];

interface Button {
  window: BrowserWindow;
  shown: boolean;
  drawnIcon: string;
  windowIcon: string;
}

let emptyMoments = 0;
const buttons = new Map<BrowserWindow, Button>();

function trackedWindow(show: boolean): Button {
  const window = new BrowserWindow({ width: 320, height: 240, show });
  const button: Button = { window, shown: show, drawnIcon: "old", windowIcon: "old" };
  buttons.set(window, button);
  const setSkipTaskbar = window.setSkipTaskbar.bind(window);
  window.setSkipTaskbar = (skip) => {
    setSkipTaskbar(skip);
    const groupWasShown = [...buttons.values()].some((entry) => entry.shown);
    button.shown = !skip;
    if (skip && [...buttons.values()].every((entry) => !entry.shown)) emptyMoments += 1;
    if (!skip && !groupWasShown) for (const entry of buttons.values()) entry.drawnIcon = entry.windowIcon;
  };
  const setAppDetails = process.platform === "win32" ? window.setAppDetails.bind(window) : undefined;
  window.setAppDetails = (details) => {
    setAppDetails?.(details);
    if (details.appIconPath) button.windowIcon = details.appIconPath;
  };
  return button;
}

function identitySetter(iconPath: string): () => void {
  return () => {
    for (const { window } of buttons.values())
      setWindowTaskbarIdentity(window, { appId: APP_ID, executablePath: process.execPath, iconPath });
  };
}

function minimize(window: BrowserWindow): void {
  window.minimize();
  if (process.platform === "win32") return;
  window.isVisible = () => false;
  window.isMinimized = () => true;
}

function closeAll(): void {
  for (const { window } of buttons.values()) if (!window.isDestroyed()) window.destroy();
  buttons.clear();
  emptyMoments = 0;
}

async function run(): Promise<void> {
  await app.whenReady();
  app.on("window-all-closed", () => undefined);

  const main = trackedWindow(true);
  const chat = trackedWindow(true);
  identitySetter("green.ico")();
  assert.deepEqual([main.drawnIcon, chat.drawnIcon], ["old", "old"]);
  cases.push("without a refresh, open windows keep the old icon");

  const overlay = trackedWindow(true);
  overlay.shown = false;
  const refreshed = [main.window, chat.window];
  await Effect.runPromise(refreshTaskbarButtons(refreshed, identitySetter("blue.ico")));
  assert.equal(emptyMoments, 1, "All buttons must be gone at the same time, or Windows keeps the icon of the group.");
  assert.deepEqual([main.shown, chat.shown], [true, true]);
  assert.deepEqual([main.drawnIcon, chat.drawnIcon], ["blue.ico", "blue.ico"]);
  assert.equal(overlay.shown, false, "A helper window must not get a taskbar button.");
  assert.equal(overlay.windowIcon, "blue.ico");
  cases.push("a refresh gives all open windows the new icon and gives no button to a helper window");
  closeAll();

  const open = trackedWindow(true);
  const minimized = trackedWindow(true);
  minimize(minimized.window);
  await Effect.runPromise(
    refreshTaskbarButtons([open.window, minimized.window], () => {
      identitySetter("gold.ico")();
      minimize(open.window);
    }),
  );
  assert.equal(emptyMoments, 1, "The button of a minimized window must go with the others.");
  assert.deepEqual([open.shown, minimized.shown], [true, true]);
  assert.deepEqual([open.drawnIcon, minimized.drawnIcon], ["gold.ico", "gold.ico"]);
  cases.push("a window that is minimized before or during the refresh takes the icon and keeps its button");
  closeAll();

  const hidden = trackedWindow(false);
  await Effect.runPromise(refreshTaskbarButtons([hidden.window], identitySetter("green.ico")));
  assert.equal(hidden.shown, false, "A window in the tray must not get a taskbar button.");
  assert.equal(hidden.windowIcon, "green.ico");
  cases.push("a hidden window takes the icon and gets no button");
  closeAll();

  const closing = trackedWindow(true);
  const hiding = trackedWindow(true);
  await Effect.runPromise(
    refreshTaskbarButtons([closing.window, hiding.window], () => {
      closing.window.destroy();
      hiding.window.hide();
    }),
  );
  assert.equal(hiding.shown, false, "A window that hides during the refresh must not get a button while it is hidden.");
  hiding.window.show();
  assert.equal(hiding.shown, true, "A window that shows again must get its button back.");
  cases.push("a window that closes or hides during the refresh leaves no button and gets it back when it shows");
  closeAll();

  const failing = trackedWindow(true);
  const failure = await Effect.runPromiseExit(
    refreshTaskbarButtons([failing.window], () => {
      throw new Error("fixture failure");
    }),
  );
  assert.equal(failure._tag, "Failure");
  assert.equal(failing.shown, true, "A failure must not leave the window without a taskbar button.");
  cases.push("a failure puts the button back");
  closeAll();
}

void launchFixture(fixtureRoot, async () => {
  let error: string | undefined;
  try {
    await run();
  } catch (cause) {
    error = String(cause);
  }
  const report = {
    status: error === undefined ? "passed" : "failed",
    runId: argument("run-id"),
    sourceSha: argument("source-sha"),
    platform: process.platform,
    electron: process.versions.electron,
    cases,
    error,
  };
  await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  if (error !== undefined) throw new Error(error);
  app.exit(0);
});
