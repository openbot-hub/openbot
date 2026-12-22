import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import { resolve } from "node:path";
import type { AttachmentSummary, ConversationSnapshot, DraftAttachment } from "@openbot/contracts/ipc";
import { translateFor } from "@openbot/i18n";
import { chromium, type Locator, type Page } from "playwright-core";
import { argument, connectChannelE2e, waitFor, writeReport } from "./channel-e2e-support";

const NAME = "browser-extension-message-pictures-e2e";
const before = process.argv.includes("--before");
const OUT = resolve(import.meta.dirname, `../.openbot-build/${NAME}/${before ? "before" : "after"}`);
const EXTENSION = resolve(import.meta.dirname, "../apps/browser-extension");
mkdirSync(OUT, { recursive: true });
const UI_WAIT_MS = 60_000;
const english = translateFor("en");
const authApi = argument("auth-api")?.replace(/\/$/, "");
assert.ok(authApi, "Pass --auth-api=<url> from the dev stack log.");
const email = argument("email") ?? "openbot-dev-host@example.com";
const run = crypto.randomUUID().slice(0, 6);
const chipPicture = `chart-${run}.png`;
const noteFile = `notes-${run}.txt`;
const namedFile = `plan-${run}.txt`;
const galleryPictures = [`left-${run}.png`, `right-${run}.png`];
const sharedPath = `Shared/projects/brief-${run}.md`;
const chipText = `Reply with the single word ok. Do not use tools. Here is the chart @[${chipPicture}](attachment:ID) and the plan @[${namedFile}](attachment:PLAN) for ${run}. See ${sharedPath} too.`;
const brokenPicture = `broken-${run}.png`;
const brokenText = `Reply with the single word ok. Do not use tools. Broken picture for ${run}.`;
const galleryText = `Reply with the single word ok. Do not use tools. Two pictures for ${run}.`;
const channelName = `Pictures ${run}`;
const channelText = `Channel chart @[${chipPicture}](attachment:ID) for ${run}.`;

interface MessageCheck {
  rawMarkerShown: boolean;
  chipShown: boolean;
  chipOpensFile: boolean | null;
  largePictureLoaded: boolean;
  pictureCardShown: boolean;
  otherFileCardShown: boolean | null;
  namedFileChipOnly?: boolean;
  sharedPathKept?: boolean;
}

interface Report {
  mode: "before" | "after";
  agentId: string;
  chat?: MessageCheck;
  gallery?: { tilesLoaded: number; pictureCardsShown: number };
  brokenPicture?: { cardShown: boolean; largeShown: boolean };
  channel?: MessageCheck;
  panelWidth?: number;
  horizontalScroll?: boolean;
  pageErrors: string[];
  screenshots: string[];
  passed: boolean;
  evidenceOnly: boolean;
}

const host = await connectChannelE2e(NAME);
const agentId =
  argument("agent") ?? (await host.page.evaluate(async () => (await window.openbot.agent.listAgents())[0]?.id ?? ""));
assert.ok(agentId, "The host has no agent.");
const report: Report = {
  mode: before ? "before" : "after",
  agentId,
  pageErrors: [],
  screenshots: [],
  passed: false,
  evidenceOnly: before,
};
const build = spawnSync("bun", ["run", "build", "--", "--mode", "development"], {
  cwd: EXTENSION,
  env: { ...process.env, VITE_OPENBOT_API_URL: authApi },
  stdio: "inherit",
});
assert.equal(build.status, 0, "The extension build failed.");
const dist = resolve(EXTENSION, "dist");
const profile = resolve(import.meta.dirname, `../.openbot-build/${NAME}/profile`);
mkdirSync(profile, { recursive: true });
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  viewport: { width: 380, height: 720 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
let channelId: string | null = null;

async function shot(page: Page, label: string): Promise<void> {
  const path = resolve(OUT, `${label}.png`);
  await page.screenshot({ path });
  report.screenshots.push(path);
}

async function importFiles(
  files: { name: string; color?: string; text?: string; broken?: boolean }[],
): Promise<DraftAttachment[]> {
  return host.page.evaluate(async (entries) => {
    const data = await Promise.all(
      entries.map(async (entry) => {
        if (entry.broken)
          return { name: entry.name, mimeType: "image/png", bytes: new TextEncoder().encode("not a picture") };
        if (entry.text !== undefined)
          return { name: entry.name, mimeType: "text/plain", bytes: new TextEncoder().encode(entry.text) };
        const canvas = document.createElement("canvas");
        canvas.width = 480;
        canvas.height = 300;
        const drawing = canvas.getContext("2d");
        if (!drawing) throw new Error("No canvas.");
        drawing.fillStyle = entry.color ?? "#5d67ee";
        drawing.fillRect(0, 0, 480, 300);
        drawing.fillStyle = "#ffffff";
        drawing.font = "bold 40px sans-serif";
        drawing.fillText(entry.name, 24, 160);
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
        if (!blob) throw new Error("No PNG.");
        return { name: entry.name, mimeType: "image/png", bytes: new Uint8Array(await blob.arrayBuffer()) };
      }),
    );
    return window.openbot.agent.importAttachmentData(data);
  }, files);
}

const attachmentNamed = (message: { attachments?: AttachmentSummary[] | undefined } | undefined, name: string) =>
  message?.attachments?.find((attachment) => attachment.name === name);

function userBubble(page: Page, text: string): Locator {
  return page.locator(".ch-user").filter({ hasText: text });
}

async function largePictureLoaded(page: Page, name: string): Promise<boolean> {
  const picture = page
    .locator(".ch-pictures")
    .getByRole("button", { name: english("chat.image.preview", { name }) })
    .locator("img")
    .first();
  const shown = await picture
    .waitFor({ timeout: before ? 8_000 : UI_WAIT_MS })
    .then(() => true)
    .catch(() => false);
  if (!shown) return false;
  return picture.evaluate((image: HTMLImageElement) =>
    image.complete && image.naturalWidth > 0
      ? true
      : new Promise<boolean>((done) => {
          image.addEventListener("load", () => done(image.naturalWidth > 0), { once: true });
          image.addEventListener("error", () => done(false), { once: true });
        }),
  );
}

async function chipOpensFile(page: Page, chip: Locator): Promise<boolean> {
  const [opened] = await Promise.all([
    context.waitForEvent("page", { timeout: 15_000 }).catch(() => null),
    chip.click(),
  ]);
  if (!opened) return false;
  const url = opened.url();
  await opened.close().catch(() => undefined);
  await page.bringToFront();
  return url.startsWith("blob:") || url.startsWith("data:");
}

async function checkMessage(page: Page, marker: string, picture: string, otherFile: string | null) {
  const bubble = userBubble(page, marker);
  await bubble.waitFor({ timeout: UI_WAIT_MS });
  const rawMarkerShown = ((await bubble.textContent()) ?? "").includes("](attachment:");
  const chip = bubble.getByRole("button", { name: english("chat.file.openAttached", { name: picture }) });
  const chipShown = (await chip.count()) > 0;
  const largePicture = await largePictureLoaded(page, picture);
  const pictureCardShown =
    (await page
      .locator(".message-attachments")
      .getByRole("button", { name: english("attachment.preview", { name: picture }) })
      .count()) > 0;
  const otherFileCardShown =
    otherFile === null
      ? null
      : (await page
          .locator(".message-attachments")
          .getByRole("button", { name: english("attachment.preview", { name: otherFile }) })
          .count()) > 0;
  return { bubble, chip, rawMarkerShown, chipShown, largePicture, pictureCardShown, otherFileCardShown };
}

try {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker", { timeout: UI_WAIT_MS }));
  const extensionId = new URL(worker.url()).host;
  const agentName = await host.page.evaluate(
    async (id) => (await window.openbot.agent.listAgents()).find((entry) => entry.id === id)?.name ?? "",
    agentId,
  );
  assert.ok(agentName, "The host has no agent with this id.");

  const [chart, note, plan] = await importFiles([
    { name: chipPicture },
    { name: noteFile, text: `Notes ${run}` },
    { name: namedFile, text: `Plan ${run}` },
  ]);
  assert.ok(chart && note && plan, "The host did not import the files.");
  await host.page.evaluate((input) => window.openbot.agent.sendMessage(input), {
    agentId,
    text: chipText.replace("ID", chart.id).replace("PLAN", plan.id),
    attachmentDraftIds: [chart.id, note.id, plan.id],
  });
  const gallery = await importFiles([
    { name: galleryPictures[0] ?? "", color: "#e4572e" },
    { name: galleryPictures[1] ?? "", color: "#2e86e4" },
  ]);
  await host.page.evaluate((input) => window.openbot.agent.sendMessage(input), {
    agentId,
    text: galleryText,
    attachmentDraftIds: gallery.map((file) => file.id),
  });
  const [broken] = await importFiles([{ name: brokenPicture, broken: true }]);
  assert.ok(broken, "The host did not import the broken picture.");
  await host.page.evaluate((input) => window.openbot.agent.sendMessage(input), {
    agentId,
    text: brokenText,
    attachmentDraftIds: [broken.id],
  });
  const sent = await waitFor(
    host.page,
    "the host has both messages with their files",
    (): Promise<ConversationSnapshot> => host.page.evaluate((id) => window.openbot.agent.readConversation(id), agentId),
    (snapshot) =>
      attachmentNamed(
        snapshot.messages.find((message) => message.text.includes(`chart @[${chipPicture}]`)),
        chipPicture,
      ) !== undefined &&
      galleryPictures.every(
        (name) =>
          attachmentNamed(
            snapshot.messages.find((message) => message.text.includes(galleryText)),
            name,
          ) !== undefined,
      ),
  );
  assert.ok(sent);

  const page = await context.newPage();
  page.on("pageerror", (error) => report.pageErrors.push(error.stack ?? error.message));
  await page.goto(`chrome-extension://${extensionId}/sidepanel.html`);
  const serverMenu = page.getByRole("button", { name: english("extension.home.serverMenu") });
  const signIn = page.getByRole("button", { name: english("extension.signIn.withWeb") });
  await serverMenu.or(signIn).first().waitFor({ timeout: UI_WAIT_MS });
  if (await signIn.isVisible()) {
    const web = await context.newPage();
    await web.goto(`${authApi}/app`);
    const emailField = web.getByRole("textbox", { name: english("account.login.email") });
    await emailField.waitFor({ timeout: UI_WAIT_MS });
    await emailField.fill(email);
    await web.getByRole("button", { name: english("account.login.sendCode") }).click();
    const codeLine = web.getByText(/^Development code: /);
    await codeLine.waitFor({ timeout: UI_WAIT_MS });
    const code = (await codeLine.textContent())?.replace(/^Development code: /, "").replace(/[^A-Za-z0-9]/g, "");
    assert.ok(code, "The web app shows no development code.");
    await web.keyboard.type(code);
    await web.waitForFunction(() => !document.querySelector(".account-login-screen"), null, { timeout: UI_WAIT_MS });
    await web.close();
    const opened = context.waitForEvent("page", {
      predicate: (candidate) => candidate.url().includes("extension=") && !candidate.url().includes("silent=1"),
      timeout: UI_WAIT_MS,
    });
    await signIn.click();
    await (await opened)
      .getByRole("button", { name: english("webClient.extension.allow") })
      .click({ timeout: UI_WAIT_MS });
  }
  await serverMenu.waitFor({ timeout: UI_WAIT_MS });

  const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  await page
    .getByRole("button", { name: new RegExp(`^(\\d+ unread messages? )?${literal(agentName)}\\b`) })
    .first()
    .click();
  await page
    .getByRole("textbox", { name: english("extension.chat.ask", { name: agentName }) })
    .waitFor({ timeout: UI_WAIT_MS });

  const chat = await checkMessage(page, chipPicture, chipPicture, noteFile);
  await chat.bubble.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, -260);
  await shot(page, "1-chat-chip-and-picture");
  report.chat = {
    rawMarkerShown: chat.rawMarkerShown,
    chipShown: chat.chipShown,
    chipOpensFile: chat.chipShown ? await chipOpensFile(page, chat.chip.first()) : null,
    largePictureLoaded: chat.largePicture,
    pictureCardShown: chat.pictureCardShown,
    otherFileCardShown: chat.otherFileCardShown,
    namedFileChipOnly:
      (await chat.bubble
        .getByRole("button", { name: english("chat.file.openAttached", { name: namedFile }) })
        .count()) > 0 &&
      (await page
        .locator(".message-attachments")
        .getByRole("button", { name: english("attachment.preview", { name: namedFile }) })
        .count()) === 0,
    sharedPathKept:
      ((await chat.bubble.textContent()) ?? "").includes(sharedPath) &&
      (await chat.bubble.getByRole("button", { name: /brief-/ }).count()) === 0,
  };

  const galleryBubble = userBubble(page, `Two pictures for ${run}.`);
  await galleryBubble.waitFor({ timeout: UI_WAIT_MS });
  await galleryBubble.scrollIntoViewIfNeeded();
  const loadedTiles = async () => {
    let count = 0;
    for (const name of galleryPictures) if (await largePictureLoaded(page, name)) count += 1;
    return count;
  };
  report.gallery = {
    tilesLoaded: await loadedTiles(),
    pictureCardsShown: (
      await Promise.all(
        galleryPictures.map((name) =>
          page
            .locator(".message-attachments")
            .getByRole("button", { name: english("attachment.preview", { name }) })
            .count(),
        ),
      )
    ).reduce((sum, count) => sum + count, 0),
  };
  await galleryBubble.evaluate((element) => element.scrollIntoView({ block: "end" }));
  await shot(page, "2-chat-gallery");
  await userBubble(page, `Broken picture for ${run}.`).waitFor({ timeout: UI_WAIT_MS });
  const brokenCard = page
    .locator(".message-attachments")
    .getByRole("button", { name: english("attachment.preview", { name: brokenPicture }) });
  report.brokenPicture = {
    cardShown: await brokenCard
      .first()
      .waitFor({ timeout: UI_WAIT_MS })
      .then(() => true)
      .catch(() => false),
    largeShown: await largePictureLoaded(page, brokenPicture),
  };
  const layout = await page.evaluate(() => ({
    panelWidth: Math.round(document.querySelector(".ch-list")?.getBoundingClientRect().width ?? 0),
    horizontalScroll:
      document.documentElement.scrollWidth > document.documentElement.clientWidth ||
      [...document.querySelectorAll(".ch-list")].some((list) => list.scrollWidth > list.clientWidth),
  }));
  report.panelWidth = layout.panelWidth;
  report.horizontalScroll = layout.horizontalScroll;

  await page.getByRole("button", { name: english("common.back"), exact: true }).click();
  await page.getByRole("button", { name: english("sidebar.new.menuWithChannel") }).click();
  await page.getByRole("menuitem", { name: english("sidebar.new.channel") }).click();
  await page.getByRole("textbox", { name: english("channel.form.name") }).fill(channelName);
  await page.locator("label").filter({ hasText: agentName }).first().click();
  await page.getByRole("button", { name: english("common.create"), exact: true }).click();
  await page
    .getByRole("textbox", { name: english("extension.channel.ask", { name: channelName }) })
    .waitFor({ timeout: UI_WAIT_MS });
  const channels = await waitFor(
    host.page,
    "the host has the channel",
    () => host.page.evaluate(() => window.openbot.agent.listChannels()),
    (value) => value.some((channel) => channel.name === channelName),
  );
  channelId = channels.find((channel) => channel.name === channelName)?.id ?? null;
  assert.ok(channelId, "The host has no channel.");
  const [channelChart] = await importFiles([{ name: chipPicture, color: "#2a9d8f" }]);
  assert.ok(channelChart, "The host did not import the channel picture.");
  await host.page.evaluate((command) => window.openbot.agent.channelCommand(command), {
    type: "send" as const,
    operationId: crypto.randomUUID(),
    channelId,
    text: channelText.replace("ID", channelChart.id),
    recipientAgentId: null,
    replyToMessageId: null,
    attachmentDraftIds: [channelChart.id],
  });
  const inChannel = await checkMessage(page, chipPicture, chipPicture, null);
  await inChannel.bubble.scrollIntoViewIfNeeded();
  await page.mouse.wheel(0, -260);
  await shot(page, "3-channel-chip-and-picture");
  report.channel = {
    rawMarkerShown: inChannel.rawMarkerShown,
    chipShown: inChannel.chipShown,
    chipOpensFile: inChannel.chipShown ? await chipOpensFile(page, inChannel.chip.first()) : null,
    largePictureLoaded: inChannel.largePicture,
    pictureCardShown: inChannel.pictureCardShown,
    otherFileCardShown: null,
  };

  if (!before) {
    for (const [label, check] of [
      ["chat", report.chat],
      ["channel", report.channel],
    ] as const) {
      assert.equal(check.rawMarkerShown, false, `The ${label} bubble shows the raw file marker.`);
      assert.ok(check.chipShown && check.chipOpensFile, `The ${label} chip is missing or does not open the file.`);
      assert.ok(check.largePictureLoaded, `The ${label} picture is not shown large.`);
      assert.equal(check.pictureCardShown, false, `The ${label} picture also shows as a card.`);
    }
    assert.equal(report.chat.otherFileCardShown, true, "The text file is not shown as a card.");
    assert.equal(report.chat.namedFileChipOnly, true, "The file that the text names is not only a chip.");
    assert.equal(report.chat.sharedPathKept, true, "The shared path in your message is not kept as text.");
    assert.equal(report.brokenPicture.cardShown, true, "The broken picture has no file card.");
    assert.equal(report.brokenPicture.largeShown, false, "The broken picture shows as a large picture.");
    assert.equal(report.gallery.tilesLoaded, 2, "The gallery does not show both pictures.");
    assert.equal(report.gallery.pictureCardsShown, 0, "The gallery pictures also show as cards.");
    assert.equal(report.horizontalScroll, false, "The panel scrolls sideways.");
    assert.deepEqual(report.pageErrors, [], "The panel threw errors.");
    report.passed = true;
  }
} catch (error) {
  const page = context.pages().find((candidate) => candidate.url().endsWith("/sidepanel.html"));
  if (page) await shot(page, "failure").catch(() => undefined);
  throw error;
} finally {
  if (channelId)
    await host.page.evaluate((id) => window.openbot.agent.deleteChannel(id), channelId).catch(() => undefined);
  const path = writeReport(`${NAME}/${before ? "before" : "after"}`, report);
  process.stdout.write(`${path}\n`);
  await context.close().catch(() => undefined);
  await host.close().catch(() => undefined);
}
