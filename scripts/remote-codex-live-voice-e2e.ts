import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { LOCAL_SERVER_ID, type OpenBotDesktopApi } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { sourceText } from "@openbot/i18n/source";
import { createOpenBotLogger } from "@openbot/logging";
import type { Page } from "playwright-core";
import { type AutomationSession, assertMutationAllowed, connectToDevApp } from "./dev-automation/cdp-client";
import { type DevInstanceRecord, readDevInstanceRecords } from "./dev-automation/instance-registry";

declare global {
  interface Window {
    openbot: OpenBotDesktopApi;
    remoteCodexLiveE2E?: { connectedAudioPeers: () => number };
    remoteCodexLiveToasts?: string[];
  }
}

const OUT = resolve(import.meta.dirname, "../.openbot-build/remote-codex-live-voice-e2e");
const AGENT = "Chief";
const PHASE_TIMEOUT_MS = 90_000;
const t = translateFor("en");
const serverSignIn = process.argv.includes("--server-sign-in");
const deleteClientServer = process.argv.includes("--delete-test-client-server");
const caseName = serverSignIn ? "server-sign-in" : "signed-in";
const logger = createOpenBotLogger("remote-codex-live-voice-e2e");

interface Check {
  name: string;
  passed: boolean;
  detail: unknown;
}

const checks: Check[] = [];
const check = (name: string, passed: boolean, detail: unknown = null) => {
  checks.push({ name, passed, detail });
  logger.info(`${passed ? "Passed" : "Failed"}: ${name}.`);
};

function records(): { host: DevInstanceRecord; client: DevInstanceRecord } {
  const own = readDevInstanceRecords().filter((record) => resolve(record.projectRoot) === resolve(process.cwd()));
  const host = own.find((record) => record.service === "app");
  const client = own.find((record) => record.service === "test-client");
  assert.ok(
    host && client,
    "Start `OPENBOT_DEV_CLIENT_TRANSPORT=webrtc bun run dev:test-client` for this worktree first.",
  );
  for (const record of [host, client])
    assertMutationAllowed({
      command: "remote-codex-live-voice-e2e",
      allowMutations: process.argv.includes("--allow-mutations"),
      instanceNamed: true,
      target: record.instanceId,
    });
  return { host, client };
}

const connect = (record: DevInstanceRecord) =>
  connectToDevApp(record.remoteDebuggingPort, logger, {
    expectedRendererPort: record.rendererPort,
    ownerPid: record.pid,
  });

async function connectWhenReady(service: "app" | "test-client"): Promise<AutomationSession> {
  const deadline = Date.now() + 180_000;
  for (;;) {
    try {
      const record = records()[service === "app" ? "host" : "client"];
      const session = await connect(record);
      await session.page.waitForFunction(() => Boolean(window.openbot), undefined, { timeout: 30_000 });
      return session;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((done) => setTimeout(done, 2_000));
    }
  }
}

const notHereText = sourceText("error.remote.localServerNotFound");

async function watchToasts(page: Page): Promise<void> {
  await page.evaluate(() => {
    if (window.remoteCodexLiveToasts) {
      window.remoteCodexLiveToasts.length = 0;
      return;
    }
    const seen: string[] = [];
    window.remoteCodexLiveToasts = seen;
    const read = () => {
      for (const toast of document.querySelectorAll("[data-sonner-toast]")) {
        const text = toast.textContent?.trim() ?? "";
        if (text && !seen.includes(text)) seen.push(text);
      }
    };
    new MutationObserver(read).observe(document.body, { childList: true, subtree: true, characterData: true });
    read();
  });
}

async function notHereToasts(page: Page): Promise<string[]> {
  const seen = await page.evaluate(() => window.remoteCodexLiveToasts ?? []);
  return seen.filter((text) => text.includes(notHereText));
}

function settingsTitle(page: Page) {
  return page.getByRole("heading", { level: 1, name: t("app.settingsPage.title"), exact: true });
}

function codexLiveSwitch(page: Page) {
  return page.getByRole("switch", { name: t("settings.voice.speech.codexLive.title"), exact: true });
}

async function openVoiceSettings(page: Page): Promise<void> {
  if (!(await settingsTitle(page).isVisible()))
    await page
      .getByRole("navigation", { name: t("app.rail.label") })
      .getByRole("button", { name: t("app.rail.settings"), exact: true })
      .click();
  await settingsTitle(page).waitFor();
  await page.getByRole("tab", { name: t("settings.tab.voice.title"), exact: true }).click();
  await page.locator('[data-settings-row="settings.voice.speech.codexLive.title"]').first().waitFor();
}

async function closeSettings(page: Page): Promise<void> {
  if (!(await settingsTitle(page).isVisible())) return;
  await settingsTitle(page).focus();
  await page.keyboard.press("Escape");
  await settingsTitle(page).waitFor({ state: "hidden" });
}

const savedLiveVoice = (page: Page) =>
  page.evaluate(async () => {
    const { codexLive, geminiLive } = await window.openbot.voice.getSpeechSettings();
    return { codexLive, geminiLive };
  });

const savedCodexLive = (page: Page) =>
  page.evaluate(async () => (await window.openbot.voice.getSpeechSettings()).codexLive);

async function waitForSaved(page: Page, expected: boolean): Promise<boolean> {
  const deadline = Date.now() + 15_000;
  while (Date.now() < deadline) {
    if ((await savedCodexLive(page)) === expected) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

async function turnOnCodexLive(page: Page, label: string): Promise<void> {
  await watchToasts(page);
  await openVoiceSettings(page);
  const toggle = codexLiveSwitch(page);
  await toggle.waitFor();
  const enabled = await toggle
    .and(page.locator(":enabled"))
    .waitFor({ timeout: 10_000 })
    .then(
      () => true,
      () => false,
    );
  check(`${label}: the Codex live voice switch is enabled`, enabled);
  const flip = async (expected: boolean) => {
    if (!enabled) return false;
    await toggle.focus();
    await page.keyboard.press("Space");
    return waitForSaved(page, expected);
  };
  if (enabled && (await savedCodexLive(page))) await flip(false);
  check(`${label}: the switch turns Codex live voice on`, await flip(true));
  await page.locator('[data-settings-row="settings.voice.geminiLive.title"]').scrollIntoViewIfNeeded();
  await page.screenshot({ path: join(OUT, `${caseName}-${label}-settings.png`) });
  const toasts = await notHereToasts(page);
  check(`${label}: no "${notHereText}" toast`, toasts.length === 0, toasts);
  await closeSettings(page);
}

async function installMicrophoneAndOfferProbe(page: Page): Promise<void> {
  await page.evaluate(() => {
    const context = new AudioContext();
    navigator.mediaDevices.getUserMedia = async () => {
      await context.resume();
      return context.createMediaStreamDestination().stream;
    };
    const connections: RTCPeerConnection[] = [];
    class RecordedPeerConnection extends RTCPeerConnection {
      constructor(configuration?: RTCConfiguration) {
        super(configuration);
        connections.push(this);
      }
    }
    window.RTCPeerConnection = RecordedPeerConnection;
    window.remoteCodexLiveE2E = {
      connectedAudioPeers: () =>
        connections.filter(
          (connection) =>
            connection.connectionState === "connected" &&
            connection.getTransceivers().some((transceiver) => transceiver.receiver.track.kind === "audio"),
        ).length,
    };
  });
}

const pillState = (page: Page) =>
  page.evaluate(() => {
    const pill = document.querySelector(".voice-pill-dock");
    return {
      open: pill !== null,
      phase: pill?.querySelector(".voice-pill-phase")?.textContent?.trim() ?? null,
      error: pill?.querySelector(".voice-pill-error")?.textContent?.trim() ?? null,
      speedButton: pill?.querySelector(".voice-pill-speed") !== null && pill !== null,
      connectedAudioPeers: window.remoteCodexLiveE2E?.connectedAudioPeers() ?? 0,
    };
  });

async function openVoiceConversation(page: Page): Promise<void> {
  await page.getByRole("button", { name: new RegExp(`^${AGENT},`) }).click();
  await page.getByRole("heading", { name: AGENT, level: 1 }).waitFor();
  await page.keyboard.press("Escape");
  await closeVoiceConversation(page);
  await page.getByRole("button", { name: t("conversation.voice.start"), exact: true }).click();
  await page.locator(".voice-pill-dock").waitFor();
}

async function closeVoiceConversation(page: Page): Promise<void> {
  const pill = page.locator(".voice-pill-dock");
  if (!(await pill.count())) return;
  await page
    .getByRole("main", { name: "Conversation" })
    .getByRole("button", { name: t("conversation.voice.end"), exact: true })
    .first()
    .click();
  await pill.waitFor({ state: "detached" });
}

async function waitForLiveStart(page: Page) {
  const phases: string[] = [];
  const deadline = Date.now() + PHASE_TIMEOUT_MS;
  let state = await pillState(page);
  while (Date.now() < deadline) {
    state = await pillState(page);
    const label = `${state.phase}${state.error ? ` | ${state.error}` : ""}`;
    if (phases.at(-1) !== label) phases.push(label);
    if (state.error || state.connectedAudioPeers > 0) break;
    await page.waitForTimeout(100);
  }
  return { ...state, phases };
}

mkdirSync(OUT, { recursive: true });
const report: { case: string; checks: Check[]; local?: unknown; remote?: unknown } = { case: caseName, checks };
const host = await connectWhenReady("app");
const client = await connectWhenReady("test-client");
const original = { host: await savedLiveVoice(host.page), client: await savedLiveVoice(client.page) };
try {
  for (const page of [host.page, client.page]) page.setDefaultTimeout(30_000);
  assert.equal(await host.page.evaluate(() => document.documentElement.lang), "en", "Set the app language to English.");

  if (serverSignIn) {
    await openVoiceSettings(host.page);
    const signInRow = host.page
      .locator('[data-settings-row="settings.voice.speech.codexLive.title"]')
      .filter({ hasText: t("settings.voice.live.signIn") });
    const shown = await signInRow
      .waitFor({ timeout: 15_000 })
      .then(() => true)
      .catch(() => false);
    check("local server without Codex sign-in: the sign-in row shows, as before", shown);
    if (shown) await signInRow.scrollIntoViewIfNeeded();
    await host.page.screenshot({ path: join(OUT, `${caseName}-local-settings.png`) });
    await closeSettings(host.page);
  } else {
    await turnOnCodexLive(host.page, "local");
    await installMicrophoneAndOfferProbe(host.page);
    await openVoiceConversation(host.page);
    const local = await waitForLiveStart(host.page);
    report.local = local;
    await host.page.screenshot({ path: join(OUT, `${caseName}-local-conversation.png`) });
    check(
      "local: the voice conversation uses Codex live voice",
      local.error === null && local.connectedAudioPeers > 0 && !local.speedButton,
      local,
    );
    await closeVoiceConversation(host.page);
  }

  const servers = await client.page.evaluate(() => window.openbot.servers.list());
  if (servers.some((server) => server.id === LOCAL_SERVER_ID)) {
    assert.ok(
      deleteClientServer,
      "The test client still has its own server. Run again with --delete-test-client-server to delete it through the app.",
    );
    logger.info("Deleting the own server of the test client, as on a computer that only joins a server.");
    await client.page
      .evaluate((id) => window.openbot.localServers.delete(id), LOCAL_SERVER_ID)
      .catch((error: unknown) => logger.info("The test client quit during the delete.", { error: String(error) }));
    logger.info(
      "The dev stack stops with the test client. Start `OPENBOT_DEV_CLIENT_TRANSPORT=webrtc bun run dev:test-client` again, then run this again.",
    );
    process.exit(2);
  }
  const after = await client.page.evaluate(async () => {
    const deadline = Date.now() + 60_000;
    for (;;) {
      const list = await window.openbot.servers.list();
      if (Date.now() > deadline || list.some((server) => server.kind === "remote" && server.state === "online"))
        return list;
      await new Promise((done) => setTimeout(done, 500));
    }
  });
  check(
    "client: this computer has no own server",
    !after.some((server) => server.id === LOCAL_SERVER_ID),
    after.map((server) => ({ id: server.id, kind: server.kind })),
  );
  const remote = after.find((server) => server.kind === "remote" && server.state === "online");
  assert.ok(remote, "The test client has no online remote server.");
  await client.page.evaluate((id) => window.openbot.servers.select(id), remote.id);

  await turnOnCodexLive(client.page, "remote");
  await installMicrophoneAndOfferProbe(client.page);
  await openVoiceConversation(client.page);
  const conversation = await waitForLiveStart(client.page);
  report.remote = conversation;
  await client.page.screenshot({ path: join(OUT, `${caseName}-remote-conversation.png`) });
  if (serverSignIn)
    check(
      "remote: the voice conversation says that the server needs a Codex sign-in",
      conversation.error === t("error.voice.live.serverSignIn") && !conversation.speedButton,
      conversation,
    );
  else
    check(
      "remote: the voice conversation uses Codex live voice through the server",
      conversation.error === null && conversation.connectedAudioPeers > 0 && !conversation.speedButton,
      conversation,
    );
  await closeVoiceConversation(client.page);
} finally {
  for (const [page, live] of [
    [host.page, original.host],
    [client.page, original.client],
  ] as const)
    await page
      .evaluate(async (value) => {
        const settings = await window.openbot.voice.getSpeechSettings();
        await window.openbot.voice.setSpeechSettings({ ...settings, ...value });
      }, live)
      .catch(() => undefined);
  writeFileSync(join(OUT, `${caseName}-report.json`), `${JSON.stringify(report, null, 2)}\n`);
  await host.close().catch(() => undefined);
  await client.close().catch(() => undefined);
}

const failed = checks.filter((entry) => !entry.passed);
logger.info(`${checks.length - failed.length}/${checks.length} checks passed (${caseName}).`);
if (failed.length > 0) process.exitCode = 1;
