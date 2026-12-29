import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import type { ClientBrowserCommand } from "@openbot/contracts/team-protocol/client-browser-v1";
import { Effect } from "effect";
import { chromium, type Worker } from "playwright-core";
import {
  type ClientBrowser,
  ClientBrowserFailed,
  runClientBrowserTool,
  withClientTabs,
} from "../src/backend/agent/client-browser-tools";
import { buildTestExtension, extensionFlags, extensionTabId, htmlPage } from "./browser-extension-fixture";

const NAME = "browser-extension-frames-e2e";
const OUT = resolve(import.meta.dirname, `../.openbot-build/${NAME}`);
const EXECUTOR = resolve(import.meta.dirname, "../apps/browser-extension/src/client-browser-executor.ts");
const run = crypto.randomUUID().slice(0, 6);

const EXTENSION = await buildTestExtension(
  OUT,
  "OpenBot frames test",
  `import { installExecutor, runCommand } from ${JSON.stringify(EXECUTOR)};
installExecutor();
const asks = [];
let whileAsked = async () => undefined;
let answerPassword = () => undefined;
Object.assign(globalThis, {
  asks,
  holdPassword: () => {
    whileAsked = async (kind) => {
      if (kind !== "password") return;
      whileAsked = async () => undefined;
      await new Promise((done) => { answerPassword = done; });
    };
  },
  answerPassword: () => answerPassword(),
  moveWhileAsked: (tabId, url) => {
    whileAsked = async () => {
      whileAsked = async () => undefined;
      await chrome.tabs.update(Number(tabId), { url });
      while ((await chrome.tabs.get(Number(tabId))).url !== url) await new Promise((done) => setTimeout(done, 25));
    };
  },
  run: (command) =>
    runCommand(command, {
      groupId: null,
      allow: async (kind, url, detail) => { asks.push({ kind, url, detail, action: command.kind }); await whileAsked(kind); },
      addToGroup: async () => undefined,
      watchDownloads: async (_url, _allowed, action) => ({ value: await action(), downloads: [] }),
      labels: { working: "Frames test", takeOver: "Take over", userControl: "You control this page", done: "Done" },
    }),
});
`,
);

const groupForm = `<title>New group</title>
<input aria-label="Group name">
<div role="combobox" aria-label="Members picker"><input type="hidden" value=""><input aria-label="Search members"></div>
<div role="textbox" aria-label="Owner box">No owner</div>
<input aria-label="Locked by script" onbeforeinput="event.preventDefault()">
<textarea aria-label="Command line" oninput="document.body.dataset.sent = this.value; this.value = ''"></textarea>`;
const lockedPage = `<title>Locked</title><body style="position:fixed;top:-1500px;left:0;width:100%;margin:0">
<input id="above"><div style="height:1600px"></div><input id="shown">
<div style="position:relative;overflow:hidden;width:300px;height:40px"><div style="position:absolute;left:-1200px;width:2000px"><input id="slide" style="margin-left:1210px"></div></div>
<canvas id="lockedDrawing" width="60" height="30"></canvas></body>`;
const editorsPage = `<title>Editors</title><input id="before"><input id="other">
<input id="late" readonly onfocus="this.removeAttribute('readonly')"><input id="fixed" readonly>
<div id="context" role="textbox" tabindex="0" style="width:200px;height:30px"></div><canvas id="contextCanvas" tabindex="0" width="200" height="30"></canvas>
<div id="drawn" contenteditable="true" style="min-height:20px"></div><outer-field id="nested"></outer-field>
<div id="layer" style="width:200px;height:30px"></div><textarea id="layerInput" style="position:absolute;left:-9999px"></textarea>
<button id="picker">Choose member</button><button id="bold" onmousedown="event.preventDefault()">Bold</button><button id="assign">Assign</button><div id="cell2" style="width:150px;height:24px">b</div><input id="message"><canvas id="chart" width="60" height="30"></canvas>
<div style="width:0;height:0;overflow:hidden"><div style="position:fixed;right:0;bottom:80px"><input id="dialogField"></div><div style="position:absolute;right:0;top:0"><input id="menuField"></div></div><input id="from">
<div id="code" style="position:relative;width:200px;height:60px"><div style="position:absolute;overflow:hidden;width:3px;height:0"><textarea id="codeInput" style="width:1000px;height:20px"></textarea></div><div id="one" style="height:30px">one</div><div id="three" style="height:30px">three</div></div>
<iframe id="layerFrame" srcdoc="<div id=pad role=button aria-label=Pad style='width:80px;height:30px'></div><textarea id=padInput style='position:absolute;left:-9999px'></textarea><script>pad.onmousedown = (event) => { event.preventDefault(); padInput.focus(); };</script>" style="width:200px;height:60px"></iframe><canvas id="sheet" width="200" height="30"></canvas>
<script>
const show = (node) => { const context = new EditContext(); node.editContext = context; context.addEventListener("textupdate", () => { node.dataset.text = context.text; }); };
show(document.getElementById("context")); show(contextCanvas);
drawn.addEventListener("beforeinput", (event) => { event.preventDefault(); const { data } = event; requestAnimationFrame(() => setTimeout(() => { drawn.textContent = data; }, 30)); });
const define = (name, html) => customElements.define(name, class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: "open", delegatesFocus: true }).innerHTML = html; } });
define("inner-field", '<input type="password">'); define("outer-field", "<inner-field></inner-field>");
layer.onmousedown = (event) => { event.preventDefault(); layerInput.focus(); };
const popup = (id) => { if (!document.getElementById(id)) document.body.append(Object.assign(document.createElement("input"), { id })); return document.getElementById(id); };
code.onmousedown = (event) => { event.preventDefault(); codeInput.focus(); };
cell2.onmousedown = (event) => { event.preventDefault(); popup("cellKeys").style.cssText = "position:absolute;left:-9999px"; cellKeys.focus(); };
addEventListener("keydown", (event) => { if (event.key !== "Enter" || event.target.id !== "cellKeys") return; event.preventDefault(); const box = cell2.getBoundingClientRect(); popup("cellEditor").style.cssText = "position:absolute;margin:0;padding:0;border:0;left:" + (box.left + scrollX) + "px;top:" + (box.top + scrollY) + "px;width:" + box.width + "px;height:" + box.height + "px"; cellEditor.focus(); });
assign.onclick = () => { const person = popup("person"); person.focus(); person.onkeydown = (event) => { if (event.key === "Enter") message.focus(); }; };
from.onfocus = () => popup("place").focus();
picker.onclick = () => { const search = popup("search"); search.focus(); search.onblur = () => setTimeout(() => { if (document.activeElement?.tagName !== "IFRAME") search.focus(); }); };
sheet.onmousedown = (event) => { event.preventDefault(); popup("cell").focus(); };
</script><div style="height:200px;width:300px;overflow:auto"><div style="height:600px"></div><h2 id="title" style="height:30px">Title</h2><div style="height:600px"></div><div id="summary" style="height:30px">Summary</div><div style="height:600px"></div></div>
<script>title.onclick = () => { const field = Object.assign(document.createElement("input"), { id: "titleInput" }); title.replaceWith(field); field.focus(); };</script>
<div style="height:2000px"></div><input id="email"><div style="height:900px"></div><div id="note" style="width:180px;height:30px">Note</div><div style="height:2000px"></div>`;
const framed = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: (request) =>
    new URL(request.url).pathname === "/group"
      ? htmlPage(groupForm)
      : htmlPage(`<title>Report</title><table><tr><td>Quarterly report ${run}</td><td>42</td></tr></table>
<button type="button" onclick="document.body.dataset.clicked='yes'">Export</button>
<input aria-label="Card number" autocomplete="cc-number">
<div contenteditable="true" aria-label="Comment" style="min-height:30px;border:1px solid #999"></div>
<iframe title="Inner editor" srcdoc="<body contenteditable=true aria-label=Inner></body>" style="width:300px;height:60px"></iframe>`),
});
const framedOrigin = `http://localhost:${framed.port}`;
const editor = "<body contenteditable=true style=min-height:80px></body>";
const top = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: (request) =>
    new URL(request.url).pathname === "/editors"
      ? htmlPage(editorsPage)
      : new URL(request.url).pathname === "/locked"
        ? htmlPage(lockedPage)
        : new URL(request.url).pathname === "/groups"
          ? htmlPage(
              `<title>Groups ${run}</title><input id="note"><input id="secret" type="password"><plain-box>Plain</plain-box>
<canvas id="drawing" width="60" height="30"></canvas><div id="sink" contenteditable style="position:absolute;left:-5000px;width:20px;height:20px"></div>
<script>drawing.onmousedown = (event) => { event.preventDefault(); sink.focus(); };</script><iframe src="${framedOrigin}/group" style="width:600px;height:400px"></iframe>
<div style="height:100px;overflow:auto"><input id="paneNote"><div style="height:2000px"></div><canvas id="paneDrawing" width="60" height="30"></canvas></div>
<scroll-pane><input id="slotNote"><div style="height:2000px"></div><canvas id="slotDrawing" width="60" height="30"></canvas></scroll-pane>
<div style="height:100px;overflow:auto;display:flex;flex-direction:column-reverse"><canvas id="reverseDrawing" width="60" height="30" style="flex:none"></canvas><div style="height:2000px;flex:none"></div><input id="reverseNote" style="flex:none"></div>
<script>document.querySelector("scroll-pane").attachShadow({ mode: "open" }).innerHTML = '<div style="height:100px;overflow:auto"><slot></slot></div>';</script>
<div style="position:relative;overflow:hidden;width:300px;height:40px"><div style="position:absolute;left:-1200px;width:2000px"><input id="slideNote" style="margin-left:1210px"></div></div>
<div style="position:relative;overflow:hidden;width:300px;height:40px"><div style="position:absolute;top:-1200px"><input id="reelNote" style="margin-top:1210px"></div></div>
<div style="position:relative;overflow:auto;width:300px;height:60px"><div style="position:absolute;top:-1200px"><input id="paneReelNote" style="margin-top:1210px"></div><div style="height:2000px"></div><canvas id="paneReelDrawing" width="60" height="30"></canvas></div>
<div dir="rtl" style="position:relative;overflow:auto;width:300px;height:60px"><div style="position:absolute;right:1500px;top:0"><input id="gridNote"></div><canvas id="gridDrawing" width="60" height="30"></canvas></div>
<div style="height:3000px"></div><canvas id="farDrawing" width="60" height="30"></canvas><div id="topSink" contenteditable style="position:absolute;top:-9999px;width:20px;height:20px"></div>
<script>farDrawing.onmousedown = (event) => { event.preventDefault(); topSink.focus({ preventScroll: true }); };</script>`,
            )
          : htmlPage(`<title>Outer ${run}</title><h1>Outer page</h1>
<iframe src="${framedOrigin}/report" style="width:600px;height:240px;border:4px solid #888"></iframe>
<iframe title="Text editor area" srcdoc="${editor}" style="width:600px;height:120px"></iframe>`),
});
const madePage = `<title>Made ${run}</title><p>Made report ${run}</p><button type="button" onclick="document.body.dataset.clicked='yes'">Approve</button>`;
const OPENS: Record<string, string> = {
  written: "const made = window.open(''); made.document.write(page); made.document.close();",
  filled: "window.open('').document.body.innerHTML = page;",
  blob: "window.open(URL.createObjectURL(new Blob([page], { type: 'text/html' })));",
  detached: "window.open(URL.createObjectURL(new Blob([page], { type: 'text/html' })), '_blank', 'noopener');",
};
const opener = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: (request) => {
    const how = new URL(request.url).pathname.slice(1);
    if (how === "sandboxed")
      return htmlPage(
        `<iframe sandbox="allow-scripts allow-popups" srcdoc="<button onclick=&quot;window.open('')&quot;>Open</button>"></iframe>`,
      );
    return htmlPage(
      `<title>App</title><button>Open</button><script>const page = ${JSON.stringify(madePage)};
document.querySelector("button").onclick = () => { ${OPENS[how] ?? ""} };</script>`,
    );
  },
});
const openerOrigin = `http://127.0.0.1:${opener.port}`;
const topUrl = `http://127.0.0.1:${top.port}/`;

const profile = resolve(tmpdir(), `${NAME}-${run}`);
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  headless: true,
  args: [...extensionFlags(EXTENSION), "--site-per-process"],
});
interface Ask {
  kind: string;
  url: string;
  detail: string;
  action: string;
}
interface Report {
  run: string;
  topUrl: string;
  framedOrigin: string;
  snapshot?: string;
  click?: string;
  type?: string;
  press?: string;
  card?: string;
  comment?: string;
  commentPress?: string;
  inner?: string;
  terminal?: string;
  script?: string;
  multiline?: string;
  moved?: string;
  removed?: string;
  group?: Record<string, string>;
  made?: Record<string, string>;
  asks?: Ask[];
  passed: boolean;
}
const report: Report = { run, topUrl, framedOrigin, passed: false };
try {
  const worker: Worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const page = await context.newPage();
  await page.goto(topUrl);
  await page.frameLocator("iframe").first().getByText(`Quarterly report ${run}`).waitFor();
  const tabId = await extensionTabId(worker, topUrl);
  const command = async (value: ClientBrowserCommand): Promise<string> => {
    const answer = await worker.evaluate<unknown>(`globalThis.run(${JSON.stringify(value)})`);
    assert.ok(isDynamicRecord(answer) && isString(answer.text), `The ${value.kind} command gave no text.`);
    return answer.text;
  };
  const asks = async (): Promise<Ask[]> => {
    const answer = await worker.evaluate<unknown>("globalThis.asks");
    assert.ok(Array.isArray(answer));
    return answer.flatMap((ask) =>
      isDynamicRecord(ask) && isString(ask.kind) && isString(ask.url) && isString(ask.detail) && isString(ask.action)
        ? [{ kind: ask.kind, url: ask.url, detail: ask.detail, action: ask.action }]
        : [],
    );
  };

  const snapshot = await command({ kind: "snapshot", tabId });
  report.snapshot = snapshot;
  assert.match(snapshot, new RegExp(`Quarterly report ${run}`), "The snapshot has the cross-origin frame text.");
  assert.match(snapshot, new RegExp(`Frame from ${framedOrigin} at `), "The snapshot names the frame and its place.");
  assert.match(snapshot, /\(payment field\)/, "The card field in the frame is marked.");
  const exportRef = /\[(e\d+)\] button "Export"/.exec(snapshot)?.[1];
  const cardRef = /\[(e\d+)\] input text "Card number"/.exec(snapshot)?.[1];
  const editorRef = /\[(e\d+)\] body ""/.exec(snapshot)?.[1];
  assert.ok(exportRef && cardRef && editorRef, "The snapshot gives refs for controls in both frames.");

  report.click = await command({ kind: "click", tabId, target: { ref: exportRef } });
  const reportFrame = page.frames().find((frame) => frame.url().startsWith(framedOrigin));
  assert.ok(reportFrame);
  assert.equal(
    await reportFrame.evaluate(() => document.body.dataset.clicked),
    "yes",
    "The click reached the frame button.",
  );

  const typed = `Hello frames ${run}`;
  report.type = await command({ kind: "type", tabId, target: { ref: editorRef }, text: typed, submit: false });
  report.press = await command({ kind: "press", tabId, key: "!" });
  const editorFrame = page.frames().find((frame) => frame.url() === "about:srcdoc");
  assert.ok(editorFrame);
  assert.equal(
    await editorFrame.evaluate(() => document.body.innerText.trim()),
    `${typed}!`,
    "Typing reached the frame editor.",
  );

  report.card = await command({ kind: "type", tabId, target: { ref: cardRef }, text: "4242", submit: false });
  assert.equal(
    await reportFrame.evaluate(() => document.querySelector("input")?.value),
    "4242",
    "Typing reached the card field in the cross-origin frame.",
  );

  const background = await context.newPage();
  const commentRef = /\[(e\d+)\] div "Comment"/.exec(snapshot)?.[1];
  assert.ok(commentRef, "The snapshot gives a ref for the editor in the cross-origin frame.");
  const comment = `Comment ${run}`;
  report.comment = await command({ kind: "type", tabId, target: { ref: commentRef }, text: comment, submit: false });
  report.commentPress = await command({ kind: "press", tabId, key: "?" });
  assert.equal(
    await reportFrame.evaluate(() => document.querySelector("[contenteditable]")?.textContent?.trim()),
    `${comment}?`,
    "Typing and a key press reached the editor in the cross-origin frame of a background tab.",
  );
  await background.close();

  const innerRef = /\[(e\d+)\] body "Inner"/.exec(snapshot)?.[1];
  assert.ok(innerRef, "The snapshot gives a ref for the srcdoc editor inside the cross-origin frame.");
  report.inner = await command({ kind: "type", tabId, target: { ref: innerRef }, text: "Inner text", submit: false });
  const asked = await asks();
  report.asks = asked;
  const payment = asked.filter((ask) => ask.kind === "payment");
  assert.deepEqual(
    payment.map((ask) => ask.action),
    ["type"],
    "Only the card field asks the payment approval; the editor and the key press do not.",
  );
  assert.ok(
    asked.some((ask) => ask.kind === "site" && ask.url.startsWith(framedOrigin) && ask.action === "click"),
    "Acting in the cross-origin frame asks the site approval for the frame origin.",
  );
  assert.ok(
    asked.some((ask) => ask.kind === "site" && ask.url.startsWith(framedOrigin) && ask.detail === `[${innerRef}]`),
    "Typing in a srcdoc frame inside the cross-origin frame asks the site approval for that origin.",
  );
  const innerFrame = reportFrame.childFrames()[0];
  assert.equal(await innerFrame?.evaluate(() => document.body.innerText.trim()), "Inner text");

  for (const frame of [page.mainFrame(), reportFrame]) {
    await frame.addScriptTag({ path: fileURLToPath(import.meta.resolve("@xterm/xterm")) });
    await frame.addScriptTag({
      content: `
        const terminal = new Terminal({ rows: 2, cols: 20 });
        terminal.open(document.body.appendChild(document.createElement("div")));
        terminal.textarea.setAttribute("aria-label", "Terminal " + location.hostname);
        document.body.dataset.received = "";
        terminal.onData(text => document.body.dataset.received += text);
        terminal.textarea.addEventListener("focus", () => document.body.dataset.focused = "yes");
      `,
    });
  }
  const terminalSnapshot = await command({ kind: "snapshot", tabId });
  const terminalRef = /\[(e\d+)\] textarea "Terminal localhost"/.exec(terminalSnapshot)?.[1];
  assert.ok(terminalRef, "The snapshot lists the terminal in the cross-origin frame.");
  const terminal = { kind: "type", tabId, target: { ref: terminalRef }, submit: true } as const;
  for (const text of ["alpha\nbeta", "alpha\r\nbeta", "alpha\r", "\n"]) {
    await assert.rejects(command({ ...terminal, text }), /terminal.*submit: true/i);
  }
  assert.equal(await reportFrame.evaluate(() => document.body.dataset.focused), undefined);
  assert.equal(await reportFrame.evaluate(() => document.body.dataset.received), "");

  const browser: ClientBrowser = {
    tabs: () => [{ chrome: "test", tabs: [{ id: tabId, url: topUrl, title: "Test", active: true }], commands: [] }],
    dropped: () => false,
    call: (_member, _chrome, _agent, action) =>
      Effect.tryPromise({
        try: async () => ({ text: await command(action), tab: null, image: null }),
        catch: (error) => new ClientBrowserFailed({ code: "failed", message: String(error) }),
      }),
  };
  const listed = withClientTabs({ success: true, contentItems: [] }, browser, ["member"]);
  const sharedId = /chrome:[a-f0-9]+:test:\d+/.exec(JSON.stringify(listed.contentItems))?.[0];
  assert.ok(sharedId);
  const script = await Effect.runPromise(
    runClientBrowserTool(browser, ["member"], { id: "agent", name: "Test" }, "run_script", {
      tabId: sharedId,
      script: 'await type(".xterm-helper-textarea", "alpha\\nbeta"); await press("Enter");',
      finalSnapshot: false,
    }),
  );
  report.script = JSON.stringify(script.contentItems);
  assert.equal(script.success, false);
  assert.match(report.script, /terminal.*submit: true/i);
  assert.equal(await page.evaluate(() => document.body.dataset.focused), undefined);
  assert.equal(await page.evaluate(() => document.body.dataset.received), "");

  await page.locator(".xterm-helper-textarea").focus();
  await assert.rejects(
    command({ ...terminal, target: { css: ".xterm-rows" }, text: "alpha\nbeta" }),
    /terminal.*submit: true/i,
  );
  await assert.rejects(command({ ...terminal, target: { css: "h1" }, text: "alpha\nbeta" }), /does not take text/);
  assert.equal(await page.evaluate(() => document.body.dataset.received), "");

  await command({ ...terminal, text: "alpha" });
  await assert.rejects(command({ ...terminal, target: { css: "h1" }, text: "alpha\nbeta" }), /does not take text/);
  report.terminal = await reportFrame.evaluate(() => document.body.dataset.received ?? "");
  assert.equal(report.terminal, "alpha\r");
  await page.locator(".xterm").evaluate((root) => (root.appendChild(document.createElement("textarea")).id = "notes"));
  await command({ kind: "type", tabId, target: { css: "#notes" }, text: "alpha\nbeta", submit: false });
  report.multiline = await page.locator("#notes").inputValue();
  assert.equal(report.multiline, "alpha\nbeta");
  await command({ kind: "type", tabId, target: { css: ".xterm-rows" }, text: "row", submit: false });
  assert.equal(await page.evaluate(() => document.body.dataset.received), "row", "A terminal row takes the text.");

  const groupPage = await context.newPage();
  await groupPage.goto(`${topUrl}groups`);
  const groupFrame = groupPage.frames().find((frame) => frame.url().endsWith("/group"));
  assert.ok(groupFrame);
  const groupTab = await extensionTabId(worker, `${topUrl}groups`);
  const groupSnapshot = await command({ kind: "snapshot", tabId: groupTab });
  const group: Record<string, string> = {};
  report.group = group;
  const typeInGroup = async (name: string, text: string) => {
    const ref = new RegExp(`\\[(e\\d+)\\] [^"\\n]*"${name}"`).exec(groupSnapshot)?.[1];
    assert.ok(ref, `The snapshot lists ${name}.`);
    group[name] = await command({ kind: "type", tabId: groupTab, target: { ref }, text, submit: false }).catch(String);
    return group[name];
  };
  const groupValue = (name: string) => groupFrame.getByLabel(name, { exact: true }).inputValue();
  const typeAt = (css: string, text: string) =>
    command({ kind: "type", tabId: groupTab, target: { css }, text, submit: false });
  await assert.rejects(typeAt("iframe", "Lost"), /did not take the focus/, "No field in the frame has the focus.");
  await typeAt("#note", "Note");
  await assert.rejects(typeAt("plain-box", "Lost"), /did not take the focus/);
  assert.equal(await groupPage.locator("#note").inputValue(), "Note", "The text did not go into the field before it.");
  for (const [id, canvas] of [
    ["note", "#drawing"],
    ["secret", "#drawing"],
    ["note", "#farDrawing"],
    ["slideNote", "#farDrawing"],
    ["reelNote", "#farDrawing"],
    ["paneReelNote", "#paneReelDrawing"],
    ["gridNote", "#farDrawing"],
    ["gridNote", "#gridDrawing"],
    ["paneNote", "#paneDrawing"],
    ["slotNote", "#slotDrawing"],
    ["reverseNote", "#reverseDrawing"],
  ] as const) {
    await groupPage.locator(`#${id}`).focus();
    await assert.rejects(
      typeAt(canvas, "Lost"),
      /did not take the focus/,
      "A canvas does not write into another field.",
    );
    assert.ok(
      await groupPage.locator(canvas).evaluate((drawing) => {
        const { top, bottom } = drawing.getBoundingClientRect();
        return top >= 0 && bottom <= innerHeight;
      }),
      "A refusal keeps the canvas in view.",
    );
  }
  for (const id of [
    "secret",
    "paneNote",
    "slotNote",
    "reverseNote",
    "slideNote",
    "reelNote",
    "paneReelNote",
    "gridNote",
  ])
    assert.equal(await groupPage.locator(`#${id}`).inputValue(), "");
  await command({ kind: "click", tabId: groupTab, target: { css: "#drawing" } });
  await typeAt("#drawing", "Drawn");
  assert.equal(await groupPage.locator("#sink").innerText(), "Drawn", "A drawn editor takes the text after a click.");
  await command({ kind: "click", tabId: groupTab, target: { css: "#farDrawing" } });
  await typeAt("#farDrawing", "Far");
  assert.equal(
    await groupPage.locator("#topSink").innerText(),
    "Far",
    "A drawn editor far down the page takes the text.",
  );
  assert.match(await typeInGroup("Group name", "Marketing"), /Typed 9 characters/);
  assert.match(await typeInGroup("Members picker", "Bob"), /Typed 3 characters/);
  assert.equal(
    await groupValue("Search members"),
    "Bob",
    "A box with a hidden input takes the text in its shown field.",
  );
  assert.match(await typeInGroup("Owner box", "Alice"), /does not take text/);
  assert.match(await typeInGroup("Locked by script", "Nope"), /did not reach/);
  assert.match(
    await typeInGroup("Command line", "ls"),
    /Typed 2 characters/,
    "A field that empties itself took the text.",
  );
  assert.equal(await groupFrame.evaluate(() => document.body.dataset.sent), "ls");
  const searchRef = /\[(e\d+)\] [^"\n]*"Search members"/.exec(groupSnapshot)?.[1];
  assert.ok(searchRef);
  await command({ kind: "click", tabId: groupTab, target: { ref: searchRef } });
  await command({ kind: "press", tabId: groupTab, key: "End" });
  group.frame = await typeAt("iframe", " Lee");
  assert.equal(await groupValue("Search members"), "Bob Lee", "A frame target takes the text in its focused field.");
  assert.equal(await groupValue("Group name"), "Marketing", "No text went into a field that the agent did not choose.");
  await groupFrame.evaluate(() => {
    const box = Object.assign(document.createElement("input"), { type: "checkbox" });
    document.body.append(box);
    box.focus();
  });
  await assert.rejects(typeAt("iframe", "Lost"), /did not take the focus/, "A checkbox in the frame takes no text.");
  await groupPage.close();

  const locked = await context.newPage();
  await locked.goto(`${topUrl}locked`);
  const lockedTab = await extensionTabId(worker, `${topUrl}locked`);
  for (const id of ["above", "shown", "slide"]) {
    await locked.locator(`#${id}`).focus();
    await assert.rejects(
      command({ kind: "type", tabId: lockedTab, target: { css: "#lockedDrawing" }, text: "Lost", submit: false }),
      /did not take the focus/,
      `A canvas does not write into the field ${id} of a page with a locked scroll.`,
    );
    assert.equal(await locked.locator(`#${id}`).inputValue(), "");
  }
  await locked.close();

  const editors = await context.newPage();
  const editorsTab = await editors.goto(`${topUrl}editors`).then(() => extensionTabId(worker, `${topUrl}editors`));
  const typeIn = (css: string, text: string) =>
    command({ kind: "type", tabId: editorsTab, target: { css }, text, submit: false });
  const clickOn = (css: string) => command({ kind: "click", tabId: editorsTab, target: { css } });
  const textIn = (css: string) =>
    editors.locator(css).evaluate((node) => (node instanceof HTMLElement ? (node.dataset.text ?? node.innerText) : ""));
  await typeIn("#before", "Before");
  for (const css of ["#context", "#contextCanvas"]) {
    await typeIn(css, "Edit");
    assert.equal(await textIn(css), "Edit", "An editor with its own edit context takes the text.");
  }
  await typeIn("#late", "Late");
  assert.equal(await editors.locator("#late").inputValue(), "Late", "A field that opens on focus takes the text.");
  await assert.rejects(typeIn("#fixed", "Lost"), /does not take text/, "A read-only field takes no text.");
  await typeIn("#drawn", "Drawn");
  assert.equal(await textIn("#drawn"), "Drawn", "An editor that draws the text later has the text.");
  const beforeNested = (await asks()).length;
  await typeIn("#nested", "Nested");
  assert.equal(await editors.locator("#nested input").inputValue(), "Nested");
  assert.ok(
    (await asks()).slice(beforeNested).some((ask) => ask.kind === "password"),
    "A password field in nested elements asks the password approval.",
  );
  await assert.rejects(typeIn("#layer", "Lost"), /does not take text/);
  for (const [css, field] of [
    ["#layer", "#layerInput"],
    ["#picker", "#search"],
    ["#sheet", "#cell"],
  ] as const) {
    await editors.locator("#before").focus();
    await clickOn(css);
    await typeIn(css, "Clicked");
    assert.equal(await editors.locator(field).inputValue(), "Clicked", `The click on ${css} chose the field.`);
    if (css === "#picker") await editors.locator(field).evaluate((search) => search.remove());
  }
  await typeIn("#other", "Other");
  await assert.rejects(typeIn("#sheet", "Lost"), /did not take the focus/, "A later choice ends the click.");
  assert.equal(await editors.locator("#other").inputValue(), "Other");
  assert.equal(await editors.locator("#before").inputValue(), "Before", "No text went into the first field.");
  await clickOn("#sheet");
  await editors.locator("#before").click();
  await editors.locator("openbot-agent-overlay").getByText("Done", { exact: true }).click();
  await command({ kind: "snapshot", tabId: editorsTab });
  await editors.locator("#before").focus();
  await assert.rejects(typeIn("#sheet", "Lost"), /did not take the focus/, "A click of the person ends the click.");
  assert.equal(await editors.locator("#before").inputValue(), "Before");
  await clickOn("#email");
  await assert.rejects(typeIn("#note", "Lost"), /does not take text/, "Each target scrolls to the same place.");
  assert.equal(await editors.locator("#email").inputValue(), "");
  await clickOn("#one");
  await clickOn("#three");
  await typeIn("#three", "Code");
  assert.equal(await editors.locator("#codeInput").inputValue(), "Code", "A wide input in a cut-off box is hidden.");
  await clickOn("#from");
  await typeIn("#from", "Rome");
  assert.equal(await editors.locator("#place").inputValue(), "Rome", "The click on the field chose the popup field.");
  const typeSecret = async (whileHeld: () => Promise<unknown>) => {
    const before = (await asks()).length;
    await worker.evaluate("globalThis.holdPassword()");
    const typing = typeIn("#nested", "Secret").catch(String);
    while (!(await asks()).slice(before).some((ask) => ask.kind === "password")) await editors.waitForTimeout(20);
    await whileHeld();
    await worker.evaluate("globalThis.answerPassword()");
    return typing;
  };
  report.moved = await typeSecret(() => editors.locator("#other").focus());
  assert.equal(await editors.locator("#nested input").inputValue(), "Secret", "The text goes to the allowed field.");
  report.removed = await typeSecret(() =>
    editors.locator("#nested").evaluate((node) => {
      node.replaceWith(Object.assign(document.createElement("div"), { id: "nested" }));
      document.querySelector<HTMLInputElement>("#other")?.focus();
    }),
  );
  assert.match(report.removed, /nothing was typed/, "The allowed field is gone.");
  assert.equal(await editors.locator("#other").inputValue(), "Other", "The secret does not go into another field.");
  await clickOn("#assign");
  await command({ kind: "type", tabId: editorsTab, target: { css: "#assign" }, text: "Ann", submit: true });
  assert.equal(await editors.locator("#person").inputValue(), "Ann");
  await assert.rejects(typeIn("#assign", "Lost"), /does not take text/, "Enter moved the focus to another field.");
  await clickOn("#assign");
  await command({ kind: "press", tabId: editorsTab, key: "Enter" });
  await assert.rejects(typeIn("#assign", "Lost"), /does not take text/, "A key press moved the focus.");
  assert.equal(await editors.locator("#message").inputValue(), "");
  for (const id of ["dialogField", "menuField"]) {
    await editors.locator(`#${id}`).focus();
    await assert.rejects(
      typeIn("#chart", "Lost"),
      /did not take the focus/,
      "A collapsed box does not cut off this field.",
    );
    assert.equal(await editors.locator(`#${id}`).inputValue(), "");
  }
  await clickOn("#cell2");
  await command({ kind: "press", tabId: editorsTab, key: "Enter" });
  await typeIn("#cell2", "Cell");
  assert.equal(await editors.locator("#cellEditor").inputValue(), "Cell", "The cell editor lies over the cell.");
  await editors.locator("#message").focus();
  await clickOn("#bold");
  await command({ kind: "press", tabId: editorsTab, key: "End" });
  await assert.rejects(typeIn("#bold", "Lost"), /does not take text/, "The click did not move the focus.");
  assert.equal(await editors.locator("#message").inputValue(), "");
  await clickOn("#title");
  await assert.rejects(
    typeIn("#summary", "Lost"),
    /does not take text/,
    "Each target scrolls to the same place in a pane.",
  );
  assert.equal(await editors.locator("#titleInput").inputValue(), "");
  await editors.locator("#layerFrame").scrollIntoViewIfNeeded();
  const pad = /\[(e\d+)\] button "Pad"/.exec(await command({ kind: "snapshot", tabId: editorsTab }))?.[1];
  assert.ok(pad, "The snapshot lists the pad in the frame.");
  const padTarget = { tabId: editorsTab, target: { ref: pad } };
  await command({ kind: "click", ...padTarget });
  await command({ kind: "type", ...padTarget, text: "Pad", submit: false });
  assert.equal(await editors.frameLocator("#layerFrame").locator("#padInput").inputValue(), "Pad");
  await editors.locator("#other").evaluate((field) => (field instanceof HTMLElement ? field.focus() : undefined));
  await assert.rejects(command({ kind: "type", ...padTarget, text: "Lost", submit: false }), /does not take text/);
  assert.equal(await editors.locator("#other").inputValue(), "Other", "The text does not leave the frame.");
  await clickOn("#picker");
  await editors
    .frameLocator("#layerFrame")
    .locator("#padInput")
    .evaluate((field) => (field instanceof HTMLElement ? field.focus() : undefined));
  await assert.rejects(
    typeIn("#picker", "Lost"),
    /does not take text/,
    "A frame that got the focus later is not chosen.",
  );
  assert.equal(await editors.frameLocator("#layerFrame").locator("#padInput").inputValue(), "Pad");
  await editors.close();

  const made: Record<string, string> = {};
  report.made = made;
  const openMade = async (how: string) => {
    const app = await context.newPage();
    await app.goto(`${openerOrigin}/${how}`);
    const button = how === "sandboxed" ? app.frameLocator("iframe").locator("button") : app.locator("button");
    const [popup] = await Promise.all([context.waitForEvent("page"), button.click()]);
    const id = await worker.evaluate<unknown>("chrome.tabs.query({}).then((tabs) => String(tabs.at(-1)?.id))");
    assert.ok(isString(id));
    return { popup, id };
  };
  const refused = (value: ClientBrowserCommand) =>
    command(value).then(
      () => "",
      (error: unknown) => String(error),
    );
  for (const how of Object.keys(OPENS)) {
    const { popup, id } = await openMade(how);
    const before = (await asks()).length;
    made[how] = await command({ kind: "snapshot", tabId: id });
    assert.match(made[how], new RegExp(`Made report ${run}`), `The agent reads a ${how} page.`);
    const clicked = await command({ kind: "click", tabId: id, target: { text: "Approve" } });
    assert.doesNotMatch(clicked, /The tab is now at/, `A click in a ${how} page does not report a move.`);
    assert.equal(await popup.evaluate(() => document.body.dataset.clicked), "yes", `The click reached a ${how} page.`);
    assert.match(
      await refused({ kind: "navigate", tabId: id, direction: "reload" }),
      /a reload can erase it/,
      `A reload does not erase a ${how} page.`,
    );
    const approvals = (await asks()).slice(before);
    assert.ok(approvals.length >= 2, `A ${how} page asks for approval.`);
    assert.ok(
      approvals.every((ask) => ask.kind === "site" && ask.url === openerOrigin),
      `Each approval for a ${how} page names the site that made it.`,
    );
    if (how === "written") {
      await worker.evaluate(`globalThis.moveWhileAsked(${JSON.stringify(id)}, ${JSON.stringify(topUrl)})`);
      made.moved = await refused({ kind: "snapshot", tabId: id });
      assert.match(made.moved, /went to another page while the person was asked/, "An approval holds for one site.");
      assert.match(await command({ kind: "snapshot", tabId: id }), /Outer page/, "The agent goes on in the web page.");
    } else await command({ kind: "close_tab", tabId: id });
  }
  const { id: opaque } = await openMade("sandboxed");
  const asksBefore = (await asks()).length;
  made.sandboxed = await refused({ kind: "snapshot", tabId: opaque });
  assert.match(made.sandboxed, /Agents can use only web pages/, "A page of a sandboxed frame has no site.");
  assert.equal((await asks()).length, asksBefore, "A page with no site asks for nothing.");
  report.passed = true;
} finally {
  writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await context.close();
  framed.stop(true);
  opener.stop(true);
  top.stop(true);
  rmSync(profile, { recursive: true, force: true });
}
process.stdout.write(`${NAME}: passed. Report: ${resolve(OUT, "report.json")}\n`);
