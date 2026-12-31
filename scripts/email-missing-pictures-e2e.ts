import assert from "node:assert/strict";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { chromium, type Page } from "playwright-core";
import { dockStoryOptions } from "./browser-fixture";

const OUT = resolve(import.meta.dirname, "../.openbot-build/email-missing-pictures-e2e");
const { storybook, browserExecutable } = dockStoryOptions();
const STORY = "features-email--missing-pictures";
const PICTURE_SITE = "https://pictures.example.com/";
const PICTURE =
  '<svg xmlns="http://www.w3.org/2000/svg" width="180" height="44"><rect width="180" height="44" rx="6" fill="#2563eb"/></svg>';
const LABELS = ["Acme Security", "View the incident", "News", "Help"];
const checks: string[] = [];
const requests: string[] = [];

const mailOf = (page: Page) => page.frameLocator("iframe.email-html-frame");

function brokenPictures(page: Page) {
  return mailOf(page)
    .locator("img")
    .evaluateAll((images) =>
      images
        .filter((image) => image instanceof (image.ownerDocument.defaultView ?? window).HTMLImageElement)
        .filter((image) => image.checkVisibility() && !(image.complete && image.naturalWidth > 0))
        .map((image) => image.alt),
    );
}

async function checkBlocked(page: Page) {
  const mail = mailOf(page);
  await mail.getByText("Check the key and replace it.").waitFor();
  const badge = mail.getByRole("img", { name: "Attached badge" });
  await badge.and(mail.locator('img[src^="data:"]')).waitFor();
  await mail
    .getByText("Signature logo", { exact: true })
    .or(mail.getByRole("img", { name: "Signature logo" }))
    .waitFor();
  await page.screenshot({ path: resolve(OUT, "blocked.png") });
  assert.deepEqual(await brokenPictures(page), [], "A blocked picture shows as a broken picture.");
  for (const name of ["example/website", "example-branch"]) {
    const row = await mail.getByRole("cell", { name, exact: true }).boundingBox();
    assert.ok(row && row.height <= 32, `The row "${name}" with a small icon is ${row?.height} px high.`);
  }
  assert.equal(await mail.getByText("-icon-icon").count(), 0);
  checks.push("Blocked pictures show no broken picture, and a small icon does not stretch its row.");

  for (const label of [...LABELS, "Signature logo"]) {
    const text = mail.getByText(label, { exact: true });
    const box = await text.boundingBox();
    assert.ok(box && box.height >= 13 && box.height <= 32, `"${label}" is not one readable line.`);
  }
  assert.equal(await mail.getByText("Attached badge").count(), 1);
  assert.equal(await mail.getByText("Attached badge").isVisible(), false);
  assert.equal(
    await mail.getByText("Acme Security dark").count(),
    0,
    "A picture that the sender hides shows its text.",
  );
  assert.deepEqual(requests, [], "A blocked picture was requested.");
  checks.push("The text of a logo, of links with only a picture and of an attached picture that fails is on one line.");
  checks.push("No blocked picture was requested.");
}

async function checkLink(page: Page) {
  await page.evaluate(() => {
    window.openbot.openUrl = async (url) => {
      document.documentElement.dataset.openedUrl = url;
    };
  });
  await mailOf(page).getByRole("link", { name: "View the incident" }).click();
  await page.locator('html[data-opened-url="https://example.com/incident/1"]').waitFor({ state: "attached" });
  checks.push("A link with only a blocked picture opens its address.");
}

async function checkShown(page: Page) {
  await page.getByRole("button", { name: "Show pictures" }).click();
  const mail = mailOf(page);
  for (const name of ["repository-icon-icon", "branch-icon-icon", "Attached badge", ...LABELS])
    await mail.getByRole("img", { name, exact: true }).waitFor();
  await page.waitForFunction(() =>
    [...(document.querySelector<HTMLIFrameElement>("iframe.email-html-frame")?.contentDocument?.images ?? [])].every(
      (image) => !image.src || (image.complete && image.naturalWidth > 0),
    ),
  );
  await page.screenshot({ path: resolve(OUT, "shown.png") });
  assert.deepEqual(
    [...new Set(requests)].sort(),
    ["arrow", "branch", "button", "help", "logo-dark", "logo", "news", "pixel", "repo"].map(
      (name) => `${PICTURE_SITE}${name}.png`,
    ),
  );
  for (const label of LABELS) assert.equal(await mail.getByText(label, { exact: true }).count(), 0);
  checks.push("Show pictures loads each picture and removes its text.");
}

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch({
  headless: true,
  ...(browserExecutable ? { executablePath: browserExecutable } : { channel: "chrome" }),
});
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 1300 } });
  page.setDefaultTimeout(15_000);
  await page.route(`${PICTURE_SITE}**`, (route) => {
    requests.push(route.request().url());
    return route.fulfill({ contentType: "image/svg+xml", body: PICTURE });
  });
  await page.goto(`${storybook}/iframe.html?id=${STORY}&viewMode=story&globals=colorScheme:dark`);
  await page.getByText("A key was found in your code").first().click();
  await checkBlocked(page);
  await checkLink(page);
  await checkShown(page);
  writeFileSync(resolve(OUT, "report.json"), JSON.stringify({ passed: true, checks }, null, 2));
  process.stdout.write(`${checks.join("\n")}\n`);
} finally {
  await browser.close();
}
