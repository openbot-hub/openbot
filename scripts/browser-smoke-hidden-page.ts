import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import type { ServerResponse } from "node:http";
import { type WebContents, webContents } from "electron";
import { z } from "zod";
import type { BrowserHost } from "../src/backend/browser-host";
import { runCauseEffect } from "../src/backend/effect-boundary";
import type { DynamicToolCallParams } from "../src/backend/protocol";
import { waitForPresentedFrame } from "./browser-smoke-frames";
import { parseBrowserToolText } from "./browser-snapshot-text";

const ROOT = "/hidden-page/";
const MARK = "hidden-by-page:true";
const DIALOG_MARK = "aria-hidden:true";
const TEXT = "This meeting is scheduled";
const BUTTON = "Add to calendar";
const DETAILS = `<h2>${TEXT}</h2><p>We sent an email with the meeting details to every attendee.</p>`;
const CONTENT = `${DETAILS}<button id="calendar" onclick="window.clicks = (window.clicks ?? 0) + 1">${BUTTON}</button><input id="email" aria-label="Email">`;
const TITLE = '<p style="position:absolute;width:1px;height:1px;overflow:hidden">Booking Confirmed</p>';

const hidden = (content: string) => `<main aria-hidden="true">${content}</main>`;
const PAGES: Record<string, string> = {
  title: `${hidden(CONTENT)}${TITLE}`,
  header: `<header><p>Acme scheduling</p></header>${hidden(CONTENT)}`,
  "open-dialog": `${hidden(`${CONTENT}<button style="opacity:0">Hidden menu</button>`)}<dialog open>Cookies keep you signed in</dialog>`,
  upload: `${hidden(CONTENT)}${TITLE}<label for="file">Resume</label><input id="file" type="file" style="opacity:0">`,
  "below-fold": `<main aria-hidden="true"><div style="height:3000px"></div>${CONTENT}</main>${TITLE}`,
  scroller: `<main aria-hidden="true" style="height:200px;overflow:auto"><div style="height:900px"></div>${CONTENT}</main>${TITLE}`,
  card: `<main aria-hidden="true"><div style="position:relative;height:200px"><div style="position:absolute;inset:0"></div>${DETAILS}<button id="calendar" onclick="window.clicks = 1" style="position:relative">${BUTTON}</button></div></main>${TITLE}`,
  hero: `<main aria-hidden="true"><section style="position:relative;height:100vh"><div style="position:absolute;inset:0;background:#246">Welcome</div></section>${CONTENT}</main>${TITLE}`,
  "body-scroller": `<style>html{height:100%;overflow:hidden}body{height:100%;margin:0;overflow:auto}</style><main aria-hidden="true"><div style="height:3000px"></div>${CONTENT}</main>${TITLE}`,
  "chat-history": `<main aria-hidden="true" style="display:flex;flex-direction:column-reverse;height:200px;overflow:auto"><div style="flex:none;height:900px"></div><div style="flex:none">${CONTENT}</div></main>${TITLE}`,
  booking: `<a href="#bookings">Back to bookings</a><main><div style="overflow-y:auto"><div aria-hidden="true"><div role="dialog" aria-modal="true" style="overflow:hidden">${CONTENT}</div></div></div></main>`,
  "field-names": `<form aria-hidden="true" onsubmit="return false"><input name="parentElement"><input name="getRootNode"><input name="scrollHeight"><input name="getBoundingClientRect">${CONTENT}</form>${TITLE}`,
  inert: `<main inert>${CONTENT}</main>${TITLE}`,
  modal: `${hidden(CONTENT)}<div role="dialog" aria-modal="true" style="position:fixed;inset:0;background:#fff">Processing</div>`,
  "dialog-role": `${hidden(CONTENT)}<div style="position:fixed;inset:0;background:#000c"></div><div role="dialog" style="position:fixed;left:40%;top:40%;background:#fff">Processing your payment</div>`,
  "small-dialog": `${hidden(CONTENT)}<div role="alertdialog" style="position:fixed;right:0;bottom:0">Processing your payment</div>`,
  splash: `${hidden(CONTENT)}<div style="position:fixed;inset:0;background:#fff">Loading</div>`,
  "splash-inside": `${TITLE}<main aria-hidden="true">${CONTENT}<div style="position:fixed;inset:0;background:#fff">Loading</div></main>`,
  "splash-below-fold": `<main aria-hidden="true"><div style="height:3000px"></div>${CONTENT}</main><div style="position:fixed;inset:0;background:#fff">Loading</div>`,
  "layer-in-scroller": `<style>html{height:100%;overflow:hidden}body{height:100%;margin:0;overflow:auto}</style><main aria-hidden="true"><div style="height:3000px"></div>${CONTENT}</main><div style="position:absolute;inset:0;background:#fff">Loading</div>`,
  "off-screen": `<div aria-hidden="true" style="position:absolute;left:-3000px">${CONTENT}</div>${TITLE}`,
  "zero-height": `<div aria-hidden="true" style="height:0;overflow:hidden">${CONTENT}</div>${TITLE}`,
  "aria-modal-dialog": `${hidden(CONTENT)}${TITLE}<dialog open aria-modal="true">Sign in to continue</dialog>`,
  overlay: `${hidden(CONTENT)}${TITLE}<div role="dialog" aria-hidden="true" style="position:fixed;left:0;right:0;bottom:0;height:120px;background:#eee"><button>Cancel</button></div>`,
  frame: `${hidden(CONTENT)}${TITLE}<iframe srcdoc="<button>Chat with us</button>"></iframe>`,
  "cross-origin-frame": `${hidden(CONTENT)}${TITLE}<iframe></iframe><script>const frame = document.querySelector("iframe"); frame.src = location.href.replace("127.0.0.1", "localhost").replace(/[^/]+$/u, "chat");</script>`,
  chat: "<button>Chat with us</button>",
  "many-controls": hidden(`${CONTENT}${"<button>Row</button>".repeat(400)}<button>${BUTTON}</button>`) + TITLE,
  controls: `<button>Next slide</button><div aria-hidden="true" style="position:absolute;left:-3000px">${CONTENT}</div>`,
  plain: `<main>${CONTENT}</main>${TITLE}`,
  only: hidden(CONTENT),
  code: '<p>Enter the code from your authenticator app</p><input aria-label="Code" aria-hidden="true">',
};
const READ_PAGES = [
  "title",
  "header",
  "open-dialog",
  "upload",
  "below-fold",
  "scroller",
  "card",
  "hero",
  "body-scroller",
  "chat-history",
  "booking",
  "field-names",
];
const KEPT_OUT = [
  "modal",
  "dialog-role",
  "small-dialog",
  "splash",
  "splash-inside",
  "splash-below-fold",
  "layer-in-scroller",
  "off-screen",
  "zero-height",
  "aria-modal-dialog",
  "overlay",
  "frame",
  "cross-origin-frame",
  "controls",
];

const snapshotSchema = z.object({
  revision: z.number(),
  text: z.string(),
  elements: z.array(z.object({ ref: z.string(), name: z.string(), states: z.array(z.string()).default([]) })),
});

export function answerHiddenPage(pathname: string, response: ServerResponse): boolean {
  if (!pathname.startsWith(ROOT)) return false;
  response.setHeader("content-type", "text/html; charset=utf-8");
  response.end(
    `<!doctype html><meta charset="utf-8"><title>Booking</title>${PAGES[pathname.slice(ROOT.length)] ?? ""}`,
  );
  return true;
}

export async function runHiddenPageScenario(browser: BrowserHost, origin: string): Promise<void> {
  const report: Record<string, z.infer<typeof snapshotSchema>> = {};
  const withPage = async (name: string, run: (page: HiddenPage) => Promise<void>) => {
    const url = `${origin}${ROOT}${name}`;
    const tab = await runCauseEffect(browser.open(url, "smoke-thread", "smoke-bot"));
    try {
      const contents = webContents.getAllWebContents().find((item) => item.getURL() === url);
      assert(contents, `The ${name} page has no contents.`);
      await waitForPresentedFrame(contents);
      const page = hiddenPage(browser, tab.id, contents);
      report[name] = await page.read();
      await run(page);
    } finally {
      await runCauseEffect(browser.close(tab.id));
    }
  };

  for (const name of READ_PAGES) {
    await withPage(name, async (page) => {
      const { text, elements } = await page.read();
      assert(text.includes(TEXT), `The snapshot misses the text of the ${name} page: ${text}`);
      const button = elements.find((element) => element.name === BUTTON);
      assert(
        button?.states.includes(name === "booking" ? DIALOG_MARK : MARK),
        `The button of the ${name} page is not marked.`,
      );
      assert(!elements.some((element) => element.name === "Hidden menu"), "A transparent control is listed.");
      if (name === "upload") {
        const file = elements.find((element) => element.name === "Resume");
        assert(file && !file.states.includes(MARK), "The upload field is lost or marked.");
      }
      const waited = await page.waitForText();
      assert(waited.success, `wait_for did not find the text of the ${name} page: ${waited.text}`);
      const found = await page.waitForButton();
      assert(found.success, `wait_for did not find the button of the ${name} page: ${found.text}`);
      const clicked = await page.clickButton();
      assert(clicked.success, `The button of the ${name} page was not clicked: ${clicked.text}`);
      assert.equal(await page.clicks(), 1);
    });
  }
  const keepOut = (name: string) =>
    withPage(name, async (page) => {
      const { text, elements } = await page.read();
      assert(!text.includes(TEXT), `The snapshot reads the background of the ${name} page.`);
      assert(!elements.some((element) => element.name === BUTTON), `The ${name} page lists its background.`);
      assert(!(await page.waitForText()).success, `wait_for read the background of the ${name} page.`);
      assert(!(await page.waitForButton()).success, `wait_for found a background control of the ${name} page.`);
      assert(!(await page.clickButton()).success, `A click reached the background of the ${name} page.`);
      assert.equal(await page.clicks(), 0);
    });
  const waiting = [...KEPT_OUT];
  const keepNextOut = async (): Promise<void> => {
    const name = waiting.shift();
    if (!name) return;
    await keepOut(name);
    await keepNextOut();
  };
  await Promise.all(Array.from({ length: 4 }, keepNextOut));
  await withPage("many-controls", async (page) => {
    const clicked = await page.clickButton();
    assert(!clicked.success, "A click chose the first of two buttons when the scan was not complete.");
    assert.equal(await page.clicks(), 0);
  });
  await withPage("inert", async (page) => {
    const { text, elements } = await page.read();
    assert(text.includes(TEXT), "The text of an inert page is missing.");
    assert(!elements.some((element) => element.name === BUTTON), "A control of an inert page is listed.");
    assert(!(await page.clickButton()).success, "A click reached an inert control.");
    assert.equal(await page.clicks(), 0);
  });
  for (const name of ["plain", "only"]) {
    await withPage(name, async (page) => {
      const button = (await page.read()).elements.find((element) => element.name === BUTTON);
      assert(button && !button.states.includes(MARK), `The button of the ${name} page is missing or marked.`);
    });
  }
  await withPage("code", async (page) => {
    const { elements } = await page.read();
    assert.deepEqual(elements, [], "A hidden code field is listed as a normal field.");
    const clicked = await page.call("click", { target: { kind: "role", role: "textbox", name: "Code" } });
    assert(!clicked.success, "A click reached a hidden code field.");
  });
  await withPage("title", async (page) => {
    const email = await page.ref("Email");
    const typed = await page.call("type", { target: email, text: "guest@example.com" });
    assert(typed.success, `The marked field was not filled: ${typed.text}`);
    const button = await page.ref(BUTTON);
    await page.contents.executeJavaScript("document.querySelector('#calendar').style.opacity = 0; true", true);
    assert(!(await page.call("click", { target: button })).success, "A marked ref clicked a transparent control.");
    assert.equal(await page.clicks(), 0);
  });

  await mkdir(".openbot-build", { recursive: true });
  await writeFile(".openbot-build/browser-hidden-page.json", JSON.stringify(report, null, 2));
}

interface PageTarget {
  kind: string;
  ref?: string;
  revision?: number;
  role?: string;
  name?: string;
}

interface PageArguments {
  target?: PageTarget;
  text?: string;
  timeoutMs?: number;
  image?: string;
  full?: boolean;
}

type HiddenPage = ReturnType<typeof hiddenPage>;

function hiddenPage(browser: BrowserHost, tabId: string, contents: WebContents) {
  const call = async (tool: string, args: PageArguments) => {
    const callId = `hidden-page-${crypto.randomUUID()}`;
    const params: DynamicToolCallParams = {
      namespace: "openbot_browser",
      tool,
      arguments: { tabId, ...args },
      ownerAgentId: "smoke-bot",
      threadId: "smoke-thread",
      turnId: callId,
      callId,
    };
    const result = await runCauseEffect(browser.handleDynamicTool(params));
    const text = result.contentItems.map((item) => (item.type === "inputText" ? item.text : "")).join(" ");
    return { success: result.success, text };
  };
  const read = async () => {
    const result = await call("snapshot", { image: "never", full: true });
    assert(result.success, result.text);
    return snapshotSchema.parse(parseBrowserToolText(result.text));
  };
  return {
    contents,
    call,
    read,
    ref: async (name: string) => {
      const { revision, elements } = await read();
      const element = elements.find((item) => item.name === name);
      assert(element, `${name} has no ref.`);
      return { kind: "ref", ref: element.ref, revision };
    },
    waitForText: () => call("wait_for", { text: TEXT, timeoutMs: 1_000 }),
    waitForButton: () => call("wait_for", { target: { kind: "role", role: "button", name: BUTTON }, timeoutMs: 1_000 }),
    clickButton: () => call("click", { target: { kind: "role", role: "button", name: BUTTON } }),
    clicks: async (): Promise<unknown> => contents.executeJavaScript("window.clicks ?? 0", true),
  };
}
