import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { translateFor } from "@openbot/i18n";
import { chromium, type Page } from "playwright-core";

declare global {
  interface Window {
    openFileE2e: { received: number; channels: RTCDataChannel[] };
  }
}

const OUT = resolve(import.meta.dirname, "../.openbot-build/web-client-open-file-e2e");
const WAIT_MS = 60_000;
const VIDEO_BYTES = 16 * 1024 * 1024;
const english = translateFor("en");
const option = (name: string) =>
  process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
const authApi = option("auth-api")?.replace(/\/$/, "");
const agentName = option("agent-name");
const executablePath = option("browser-executable");
assert.ok(authApi, "Pass --auth-api=<url> from the bun run dev log.");
assert.ok(agentName, "Pass --agent-name=<name>. The script sends that agent one message with a video.");
assert.ok(process.argv.includes("--allow-mutations"), "Pass --allow-mutations: the script sends a message.");
const email = option("email") ?? "openbot-dev-host@example.com";
const fileName = `open-file-${crypto.randomUUID().slice(0, 6)}.mp4`;
mkdirSync(OUT, { recursive: true });

const report: { passed: boolean; checks: { name: string; detail: unknown }[]; pageErrors: string[]; error?: string } = {
  passed: false,
  checks: [],
  pageErrors: [],
};
const check = (name: string, passed: boolean, detail: unknown) => {
  assert.ok(passed, `${name}: ${JSON.stringify(detail)}`);
  report.checks.push({ name, detail });
  process.stdout.write(`PASS ${name} ${JSON.stringify(detail)}\n`);
};

const browser = await chromium.launch(executablePath ? { executablePath } : { channel: "chrome" });
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
page.setDefaultTimeout(WAIT_MS);
page.on("pageerror", (error) => report.pageErrors.push(error.stack ?? error.message));
await page.addInitScript(() => {
  const seen: Window["openFileE2e"] = { received: 0, channels: [] };
  window.openFileE2e = seen;
  const watch = (channel: RTCDataChannel) => {
    seen.channels.push(channel);
    channel.addEventListener("message", ({ data }) => {
      seen.received += typeof data === "string" ? data.length : (data.byteLength ?? data.size ?? 0);
    });
  };
  const create = RTCPeerConnection.prototype.createDataChannel;
  RTCPeerConnection.prototype.createDataChannel = function (...input) {
    const channel = create.apply(this, input);
    watch(channel);
    return channel;
  };
  window.RTCPeerConnection = class extends RTCPeerConnection {
    constructor(configuration?: RTCConfiguration) {
      super(configuration);
      this.addEventListener("datachannel", ({ channel }) => watch(channel));
    }
  };
});

const card = page.locator(".message-attachment").filter({ hasText: fileName }).first();
const openFile = card.getByRole("button", { name: english("attachment.open", { name: fileName }), exact: true });
const fileButton = card.getByRole("button", { name: english("attachment.preview", { name: fileName }), exact: true });
const progress = card.getByRole("progressbar");
const panelTab = page.getByRole("tab", { name: new RegExp(fileName) });
const received = () => page.evaluate(() => window.openFileE2e.received);

async function videoFile(source: Page): Promise<Buffer> {
  const base = Buffer.from(
    await source.evaluate(async () => {
      const canvas = document.createElement("canvas");
      canvas.width = 320;
      canvas.height = 180;
      const context = canvas.getContext("2d");
      const recorder = new MediaRecorder(canvas.captureStream(25), { mimeType: "video/mp4" });
      const parts: Blob[] = [];
      recorder.addEventListener("dataavailable", ({ data }) => parts.push(data));
      const stopped = new Promise((done) => recorder.addEventListener("stop", done, { once: true }));
      recorder.start();
      for (let frame = 0; frame < 50; frame += 1) {
        if (context) context.fillStyle = `hsl(${frame * 7} 80% 50%)`;
        context?.fillRect(0, 0, 320, 180);
        await new Promise(requestAnimationFrame);
      }
      recorder.stop();
      await stopped;
      return Array.from(new Uint8Array(await new Blob(parts).arrayBuffer()));
    }),
  );
  const padding = Buffer.alloc(VIDEO_BYTES - base.length);
  padding.writeUInt32BE(padding.length, 0);
  padding.write("free", 4);
  return Buffer.concat([base, padding]);
}

async function openChat() {
  await page.goto(`${authApi}/app`);
  await page
    .getByRole("button", { name: new RegExp(`^${agentName}[,.]`) })
    .first()
    .click();
}

async function freshCard(): Promise<number> {
  await openChat();
  await openFile.waitFor();
  return received();
}

try {
  await page.goto(`${authApi}/app`);
  const emailField = page.getByRole("textbox", { name: english("account.login.email") });
  await emailField.click();
  await emailField.pressSequentially(email);
  await page.getByRole("button", { name: english("account.login.sendCode") }).click();
  const codeLine = page.getByText(/^Development code: /);
  await codeLine.waitFor();
  const code = (await codeLine.innerText()).replace(/^Development code: /, "").replace(/[^A-Za-z0-9]/g, "");
  await page
    .getByRole("textbox")
    .first()
    .evaluate((field, text) => {
      const clipboardData = new DataTransfer();
      clipboardData.setData("text/plain", text);
      if (field instanceof HTMLElement) field.focus();
      field.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
    }, code);
  await page
    .getByRole("button", { name: new RegExp(`^${agentName}[,.]`) })
    .first()
    .click();
  const buffer = await videoFile(page);
  await page
    .getByRole("button", { name: english("composer.add.label") })
    .last()
    .click();
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("menuitem", { name: english("composer.add.files") }).click();
  await (await chooser).setFiles({ name: fileName, mimeType: "video/mp4", buffer });
  await page
    .getByText(fileName.replace(/\.mp4$/, ""))
    .first()
    .waitFor();
  await page.locator(".composer [contenteditable='true']").first().click();
  await page.keyboard.type("Reply with the single word done. Do not use tools.");
  const send = page.getByRole("button", { name: english("composer.send.message"), exact: true }).first();
  await send.click();
  await openFile.waitFor();

  let start = await freshCard();
  await openFile.click();
  await progress.waitFor();
  check("Open file shows the progress before the panel opens", (await panelTab.count()) === 0, {
    progress: await progress.getAttribute("aria-valuenow"),
  });
  await page.screenshot({ path: join(OUT, "progress.png") });
  await panelTab.waitFor();
  await progress.waitFor({ state: "detached" });
  await page.screenshot({ path: join(OUT, "panel.png") });
  const single = (await received()) - start;
  check("One click opens the video", single >= VIDEO_BYTES, { single });

  start = await freshCard();
  await fileButton.evaluate((button) => {
    for (let click = 0; click < 3; click += 1) button.dispatchEvent(new MouseEvent("click", { bubbles: true }));
  });
  await panelTab.waitFor();
  await progress.waitFor({ state: "detached" });
  const repeated = (await received()) - start;
  check("Three clicks during the download use one download", repeated < single * 1.5, { single, repeated });

  await freshCard();
  await openFile.click();
  await progress.waitFor();
  await page.evaluate(() => {
    for (const channel of window.openFileE2e.channels) channel.close();
  });
  const retry = card.getByRole("button", { name: english("attachment.retryDownload", { name: fileName }) });
  await retry.waitFor();
  await page.screenshot({ path: join(OUT, "failed.png") });
  check("A lost connection shows Retry", (await panelTab.count()) === 0, { status: await card.innerText() });
  for (let attempt = 0; attempt < 10 && (await panelTab.count()) === 0; attempt += 1) {
    await retry.click();
    await Promise.race([panelTab.waitFor(), progress.waitFor().then(() => retry.waitFor())]).catch(() => undefined);
  }
  check("Retry opens the video", (await panelTab.count()) === 1, { tab: await panelTab.innerText() });
  assert.deepEqual(report.pageErrors, []);
  report.passed = true;
} catch (error) {
  report.error = error instanceof Error ? (error.stack ?? error.message) : String(error);
  await page.screenshot({ path: join(OUT, "error.png") });
  process.stdout.write(`FAIL ${report.error}\n`);
  process.exitCode = 1;
} finally {
  await browser.close();
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`Report: ${join(OUT, "report.json")}\n`);
}
