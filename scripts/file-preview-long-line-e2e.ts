import assert from "node:assert/strict";
import { join } from "node:path";
import { storybookCheck } from "./storybook-check";

const STORY = "conversation-filepreviewpanel--text-long-line";
const FILE_TEXT = `[${'{"甲":1,"乙":2,"丙":3,"丁":4},'.repeat(38_000)}{}]`;
const WRAP_BUTTON = "Wrap long lines";
const WAIT_MS = 60_000;

const drawn: string[] = [];
const report = { browser: "", characters: FILE_TEXT.length, drawn };

await storybookCheck(
  "file-preview-long-line-e2e",
  report,
  async (browser, story, output) => {
    report.browser = browser.version();
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const stopped = new Promise<never>((_resolve, reject) => {
      page.on("crash", () => reject(new Error("The page process stopped.")));
    });
    const draw = async (name: string) => {
      await page.screenshot({ path: join(output, `${name}.png`), animations: "disabled", timeout: WAIT_MS });
      drawn.push(name);
    };
    const drive = async () => {
      await page.goto(story(STORY));
      const source = page.locator("#file-preview-panel pre");
      await source.waitFor({ timeout: WAIT_MS });
      await draw("one-line");
      const shown = await source.evaluate((element) => {
        const selection = getSelection();
        selection?.selectAllChildren(element);
        const selected = selection?.toString();
        selection?.removeAllRanges();
        return { text: element.textContent, selected };
      });
      assert(shown.text === FILE_TEXT, "The preview must show the text of the file.");
      assert(shown.selected === FILE_TEXT, "The selected text must be the text of the file.");
      for (const pressed of [true, false]) {
        await page.getByRole("button", { name: WRAP_BUTTON, exact: true }).click();
        await page.getByRole("button", { name: WRAP_BUTTON, exact: true, pressed }).waitFor({ timeout: WAIT_MS });
        await draw(pressed ? "wrapped" : "one-line-again");
      }
    };
    await Promise.race([drive(), stopped]);
  },
  true,
);
