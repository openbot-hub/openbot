import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type Page } from "playwright-core";

const OUT = resolve(import.meta.dirname, "../.openbot-build/chat-older-messages-e2e");
const STORY = "conversation-conversation--older-messages-while-scrolling-up";
const SCROLL = ".conversation-scroll";
const OLDER_MESSAGES = 100;
const TOLERANCE = 2;

interface OlderLoad {
  messageId: string;
  topBefore: number;
  topAfter: number | null;
}

function option(name: string): string | undefined {
  return process.argv.find((argument) => argument.startsWith(`--${name}=`))?.slice(name.length + 3);
}

const storybook = option("storybook");
assert.ok(storybook, "Pass --storybook=<url> with the URL that `bun run storybook` reports.");
const executablePath = option("browser-executable");

function loadedStart(page: Page): Promise<number> {
  return page
    .locator(`${SCROLL} [data-chat-search-message]`)
    .first()
    .evaluate((message) => {
      const messageNumber = Number(message.getAttribute("data-chat-search-message")?.split("-").at(-1));
      return messageNumber - Number(message.closest("[data-index]")?.getAttribute("data-index"));
    });
}

function readingPlace(page: Page, messageId?: string): Promise<{ messageId: string; top: number } | null> {
  return page.locator(SCROLL).evaluate((scroll, id) => {
    const scrollTop = scroll.getBoundingClientRect().top;
    const message = [...scroll.querySelectorAll<HTMLElement>("[data-chat-search-message]")].find((element) =>
      id ? element.dataset.chatSearchMessage === id : element.getBoundingClientRect().top >= scrollTop,
    );
    if (!message?.dataset.chatSearchMessage) return null;
    return { messageId: message.dataset.chatSearchMessage, top: message.getBoundingClientRect().top - scrollTop };
  }, messageId);
}

async function waitForStillChat(page: Page): Promise<void> {
  await page.locator(SCROLL).evaluate(async (scroll) => {
    for (let stillFrames = 0, last = scroll.scrollTop; stillFrames < 10; ) {
      await new Promise((done) => requestAnimationFrame(done));
      stillFrames = scroll.scrollTop === last ? stillFrames + 1 : 0;
      last = scroll.scrollTop;
    }
  });
}

async function loadOlder(page: Page): Promise<OlderLoad> {
  const scroll = page.locator(SCROLL);
  const box = await scroll.boundingBox();
  assert.ok(box, "The conversation has no box.");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  const start = await loadedStart(page);
  while ((await scroll.evaluate((element) => element.scrollTop)) > 0) await page.mouse.wheel(0, -1_000);
  const before = await readingPlace(page);
  assert.ok(before, "No message is on screen at the start of the loaded messages.");
  assert.equal(await loadedStart(page), start, "Older messages loaded before the script read the place.");
  while (start - (await loadedStart(page)) < OLDER_MESSAGES) await waitForStillChat(page);
  await waitForStillChat(page);
  const after = await readingPlace(page, before.messageId);
  return { messageId: before.messageId, topBefore: before.top, topAfter: after?.top ?? null };
}

const browser = await chromium.launch(executablePath ? { executablePath } : { channel: "chrome" });
let load: OlderLoad | undefined;
let passed = false;
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 850 } });
  await page.goto(`${storybook}/iframe.html?id=${STORY}&viewMode=story`, { timeout: 120_000 });
  await page.waitForSelector(`${SCROLL} [data-index]`, { state: "attached", timeout: 120_000 });
  await page.waitForFunction((selector) => (document.querySelector(selector)?.scrollTop ?? 0) > 0, SCROLL);
  load = await loadOlder(page);
  assert.ok(load.topAfter !== null, "The message on screen left the page when older messages loaded.");
  assert.ok(
    Math.abs(load.topAfter - load.topBefore) <= TOLERANCE,
    `The message on screen moved from ${load.topBefore} to ${load.topAfter} pixels when older messages loaded.`,
  );
  passed = true;
} finally {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify({ load, passed }, null, 2)}\n`);
  await browser.close();
}
