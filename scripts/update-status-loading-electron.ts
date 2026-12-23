import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { createServer, type ServerResponse } from "node:http";
import { join } from "node:path";
import { type AgentEvent, type AgentSummary, IPC_ENDPOINTS, LOCAL_SERVER_ID } from "@openbot/contracts/ipc";
import { AGENTS_SYNC_COLLECTION } from "@openbot/contracts/team-protocol/sync-collections";
import { createFormat, translateFor } from "@openbot/i18n";
import { Effect } from "effect";
import { app, BrowserWindow, ipcMain } from "electron";
import { createRendererForwarders } from "../src/main/renderer-forwarders";
import { type UpdateAdapter, type UpdateCheckOutcome, UpdateService } from "../src/main/update-service";
import { until } from "./desktop-probe";
import { configureProbeProfile } from "./electron-probe-profile";

const { argument, userDataPath } = configureProbeProfile();
const HELD_PICTURE = `document.body.append(Object.assign(new Image(), { src: "/held-picture?" + Math.random() }));`;
const PAGE = `<!doctype html><body><script>
window.phases = [];
probe.onStatus((status) => { phases.push(status.phase); document.title = status.phase; });
probe.getStatus().then((status) => { document.title = status.phase; });
${HELD_PICTURE}
</script></body>`;

const LISTS_PAGE = `<!doctype html><body><script>
window.received = [];
probe.onAgentEvent((event) => { received.push(event); document.title = "received"; });
document.title = "listening";
${HELD_PICTURE}
</script></body>`;

const LAST_MESSAGE = "last message";

const PRELOAD = `const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("probe", {
  getStatus: () => ipcRenderer.invoke(${JSON.stringify(IPC_ENDPOINTS.update.getStatus.channel)}),
  onStatus: (listener) => {
    ipcRenderer.on(${JSON.stringify(IPC_ENDPOINTS.update.event.channel)}, (_event, status) => listener(status));
  },
  onAgentEvent: (listener) => {
    ipcRenderer.on(${JSON.stringify(IPC_ENDPOINTS.agent.scopedEvent.channel)}, (_event, scoped) => listener(scoped));
    ipcRenderer.on(${JSON.stringify(IPC_ENDPOINTS.agent.syncChanged.channel)}, (_event, change) => listener(change));
  },
});`;

const steps: string[] = [];
const windows: BrowserWindow[] = [];
const heldPictures: ServerResponse[] = [];
const heldChecks: ((outcome: UpdateCheckOutcome) => void)[] = [];

const adapter: UpdateAdapter = {
  allowPrerelease: false,
  autoDownload: false,
  autoInstallOnAppQuit: false,
  checkForUpdates: () => new Promise((resolve) => heldChecks.push(resolve)),
  downloadUpdate: async () => [],
  quitAndInstall: () => undefined,
  on: () => undefined,
};
const updater = new UpdateService(adapter, {
  currentVersion: "1.0.0",
  enabled: true,
  autoDownload: false,
  beforeInstall: async () => undefined,
});

const forwarders = createRendererForwarders({
  getMainWindow: () => windows[0] ?? null,
  getSecondaryWindows: () => windows.slice(1),
  chatWindowTarget: () => null,
  getAgentService: () => null,
  getHostService: () => null,
  getHostAnalytics: () => null,
  getRemoteServerManager: () => null,
  showMainWindow: () => undefined,
  getTranslate: () => translateFor("en"),
  getFormat: () => createFormat("en"),
  desktopNotificationsEnabled: () => false,
  notificationPreviewEnabled: () => false,
  ownAgentNotificationLevels: () => new Map(),
  ownNotificationRules: () => null,
});
updater.on("status", forwarders.forwardUpdateStatus);

const everyTitleIs = (phase: string) => windows.every((window) => window.webContents.getTitle() === phase);
const readPhases = (window: BrowserWindow) => window.webContents.executeJavaScript("phases");

function finishCheck(): void {
  const finish = heldChecks.shift();
  assert.ok(finish, "a check runs");
  finish({ isUpdateAvailable: false, updateInfo: { version: "1.0.0" } });
}

function agent(id: string, name: string): AgentSummary {
  return {
    id,
    name,
    title: "Agent",
    description: "",
    avatarSeed: id,
    avatarHue: null,
    avatarUrl: null,
    workspacePath: "",
    provider: "codex",
    model: "gpt-6-luna",
    reasoningEffort: "medium",
    threadId: null,
    preview: "",
    notifications: true,
    updatedAt: new Date(0).toISOString(),
  };
}

function layout(revision: number): AgentEvent {
  return {
    type: "sidebar-layout-changed",
    layout: { revision, sections: [], order: [], agentAssignments: {}, agentOrder: [] },
  };
}

async function embedPage(window: BrowserWindow): Promise<void> {
  const stopped = new Promise<void>((resolve) => window.webContents.once("did-stop-loading", resolve));
  await window.webContents.executeJavaScript(
    "document.body.append(Object.assign(document.createElement('iframe'), { src: '/embedded' })); 0",
  );
  await stopped;
}

async function assertReceived(window: BrowserWindow, expected: readonly object[], message?: string): Promise<void> {
  window.webContents.send(IPC_ENDPOINTS.agent.scopedEvent.channel, LAST_MESSAGE);
  await until(
    () => window.webContents.executeJavaScript(`received.at(-1) === ${JSON.stringify(LAST_MESSAGE)}`),
    "the window has all messages",
  );
  assert.deepEqual(await window.webContents.executeJavaScript("received.pop(); received"), expected, message);
}

async function verifySidebarLists(origin: string): Promise<void> {
  const joined = "joined-server";
  const before: AgentEvent = { type: "agents-changed", agents: [agent("a", "Old name"), agent("b", "Removed")] };
  const after: AgentEvent = { type: "agents-changed", agents: [agent("a", "New name")] };
  const hidden: AgentEvent = { type: "hidden-agents-changed", agents: [] };
  const pins: AgentEvent = { type: "sidebar-pins-changed", items: [], updatedAt: null };
  const newest = [
    { serverId: LOCAL_SERVER_ID, event: after },
    { serverId: LOCAL_SERVER_ID, event: layout(2) },
    { serverId: LOCAL_SERVER_ID, event: hidden },
    { serverId: LOCAL_SERVER_ID, event: pins },
    { serverId: joined, event: after },
    { serverId: joined, name: AGENTS_SYNC_COLLECTION.name },
  ];

  for (const load of ["start", "reload"]) {
    for (const window of windows) {
      if (load === "start") void window.loadURL(`${origin}/lists`);
      else window.webContents.reload();
    }
    await until(() => heldPictures.length === 2 && everyTitleIs("listening"), `both windows listen after a ${load}`);
    for (const event of [before, layout(1), after, layout(2), hidden, pins])
      forwarders.forwardAgentEvent(LOCAL_SERVER_ID, event);
    for (const event of [before, after]) forwarders.forwardAgentEvent(joined, event);
    forwarders.forwardSyncChanged(joined, AGENTS_SYNC_COLLECTION.name);
    forwarders.forwardSyncChanged(joined, AGENTS_SYNC_COLLECTION.name);
    assert.ok(windows.every((window) => window.webContents.isLoadingMainFrame()));
    assert.ok(everyTitleIs("listening"), "a window that loads gets no list");

    const stopped = windows.map(
      (window) => new Promise<void>((resolve) => window.webContents.once("did-stop-loading", resolve)),
    );
    for (const picture of heldPictures.splice(0)) picture.end();
    await Promise.all(stopped);
    for (const window of windows) await assertReceived(window, newest);
    for (const window of windows) {
      await embedPage(window);
      await assertReceived(window, newest, "an embedded page sends no list again");
    }
  }
  steps.push("After a start and a reload, each window gets the newest sidebar lists that it missed, one time.");

  forwarders.forwardAgentEvent(LOCAL_SERVER_ID, before);
  for (const window of windows) await assertReceived(window, [...newest, { serverId: LOCAL_SERVER_ID, event: before }]);
  steps.push("A loaded window gets a sidebar list at once.");
}

async function verify(): Promise<void> {
  const server = createServer((request, response) => {
    if (request.url?.startsWith("/held-picture")) {
      heldPictures.push(response);
      return;
    }
    response.setHeader("content-type", "text/html");
    response.end(request.url === "/" ? PAGE : request.url === "/lists" ? LISTS_PAGE : "<!doctype html>");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const preload = join(userDataPath, "preload.cjs");
  writeFileSync(preload, PRELOAD);
  ipcMain.handle(IPC_ENDPOINTS.update.getStatus.channel, () => updater.getStatus());

  const lostCheck = Effect.runPromise(updater.checkForUpdates());
  for (let index = 0; index < 2; index += 1) {
    const window = new BrowserWindow({ show: false, webPreferences: { preload } });
    windows.push(window);
    void window.loadURL(`http://127.0.0.1:${address.port}/`);
  }
  await until(() => everyTitleIs("checking") && heldPictures.length === 2, "both windows show the running check");
  finishCheck();
  await lostCheck;
  assert.equal(updater.getStatus().phase, "up-to-date");
  assert.ok(windows.every((window) => window.webContents.isLoadingMainFrame()));
  assert.ok(everyTitleIs("checking"), "a window that loads does not get the event");
  for (const picture of heldPictures.splice(0)) picture.end();
  await until(() => everyTitleIs("up-to-date"), "both windows show the finished check after the load", 5_000);
  steps.push("The main window and a chat window show a check that finished while they loaded.");

  for (const window of windows) {
    assert.deepEqual(await readPhases(window), ["up-to-date"]);
    await embedPage(window);
    assert.deepEqual(await readPhases(window), ["up-to-date"]);
  }
  steps.push("An embedded page that loads later sends no status again.");

  const nextCheck = Effect.runPromise(updater.checkForUpdates());
  await until(() => everyTitleIs("checking"), "both windows show the next check");
  finishCheck();
  await nextCheck;
  await until(() => everyTitleIs("up-to-date"), "both windows show the next result");
  for (const window of windows) assert.deepEqual(await readPhases(window), ["up-to-date", "checking", "up-to-date"]);
  steps.push("A check in a loaded window sends each status once.");
  await verifySidebarLists(`http://127.0.0.1:${address.port}`);
  server.closeAllConnections();
  server.close();
}

void app.whenReady().then(async () => {
  let error: string | undefined;
  try {
    await verify();
  } catch (cause) {
    error = cause instanceof Error ? cause.message : String(cause);
  }
  await Effect.runPromise(updater.stop());
  writeFileSync(argument("ready-file"), JSON.stringify({ steps, error }));
  app.quit();
});
