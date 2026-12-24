import assert from "node:assert/strict";
import { resolve } from "node:path";
import { chromium } from "playwright-core";
import { dockStoryOptions } from "./browser-fixture";
import { updateStoryArgs } from "./storybook-args";

const { storybook, browserExecutable } = dockStoryOptions();
const browser = await chromium.launch(
  browserExecutable ? { executablePath: resolve(browserExecutable) } : { channel: "chrome" },
);
try {
  const page = await browser.newPage({ viewport: { width: 840, height: 1280 }, reducedMotion: "reduce" });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const review = "conversation-messagebody--markdown-review";
  await page.goto(`${storybook}/iframe.html?id=${review}&viewMode=story`);
  await page.getByRole("heading", { name: "Import review" }).waitFor();
  const text = page.locator(".message-markdown");
  const cases = [
    { author: "user", body: "1. first\n3. third\n12. twelfth", last: "twelfth", values: ["1", "3", "12"] },
    {
      author: "user",
      body: "2) two\n   1. nested\n   9. nine\n7) seven",
      last: "seven",
      values: ["2", "1", "9", "7"],
    },
    { author: "agent", body: "1. alpha\n1. beta", last: "beta", values: [null, null] },
    { author: "user", body: "- red\n- blue", last: "blue", values: [null, null] },
  ];
  for (const { author, body, last, values } of cases) {
    await updateStoryArgs(page, review, {
      message: { id: "markdown-review", author, time: "10:00", body, attachments: [] },
    });
    await text.getByText(last, { exact: true }).waitFor();
    assert.deepEqual(
      await text.getByRole("listitem").evaluateAll((items) => items.map((item) => item.getAttribute("value"))),
      values,
      `${author}: ${body}`,
    );
    process.stdout.write(`PASS: ${author} list ending in ${last}\n`);
  }

  const file = "conversation-filepreviewpanel--markdown-review";
  await page.goto(`${storybook}/iframe.html?id=${file}&viewMode=story`);
  await page.getByRole("heading", { name: "Import review" }).waitFor();
  const bytes = new TextEncoder().encode("1. document first\n3. document third");
  await updateStoryArgs(page, file, {
    preview: { name: "list.md", mimeType: "text/markdown", size: bytes.length, previewKind: "markdown", bytes },
  });
  await text.getByText("document third", { exact: true }).waitFor();
  assert.deepEqual(
    await text.getByRole("listitem").evaluateAll((items) => items.map((item) => item.getAttribute("value"))),
    [null, null],
  );
  process.stdout.write("PASS: Markdown file keeps standard numbering\n");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
