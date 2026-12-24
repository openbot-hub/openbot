import assert from "node:assert/strict";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import { CLIENT_BROWSER_EVENT } from "@openbot/contracts/team-protocol/client-browser-v1";
import { chromium, type Worker } from "playwright-core";
import {
  BROWSER_RUN_MESSAGE,
  OPENBOT_GROUP_TITLE,
  SHARING_ENABLED_KEY,
  SITES_KEY,
} from "../apps/browser-extension/src/client-browser-messages";

const NAME = "browser-extension-no-window-e2e";
const OUT = resolve(import.meta.dirname, `../.openbot-build/${NAME}`);
const EXTENSION = resolve(OUT, "extension");
const SOURCE = resolve(import.meta.dirname, "../apps/browser-extension/src");
const FORWARD = "no-window-test-forward";
const run = crypto.randomUUID().slice(0, 6);
rmSync(OUT, { recursive: true, force: true });
mkdirSync(EXTENSION, { recursive: true });

const entry = resolve(OUT, "entry.ts");
writeFileSync(
  entry,
  `import { startClientBrowser } from ${JSON.stringify(resolve(SOURCE, "client-browser-worker.ts"))};
startClientBrowser({
  panelOpen: () => true,
  panelWindows: () => [],
  ensureOffscreen: async () => undefined,
  closeOffscreenIfIdle: async () => undefined,
});
globalThis.ready = true;
`,
);
const built = await Bun.build({
  entrypoints: [entry],
  outdir: EXTENSION,
  naming: "background.js",
  target: "browser",
  define: { "import.meta.env": "{}" },
});
assert.ok(built.success, built.logs.map(String).join("\n"));
writeFileSync(
  resolve(EXTENSION, "sender.js"),
  `chrome.runtime.onMessage.addListener((message, _sender, answer) => {
  if (message.kind !== ${JSON.stringify(FORWARD)}) return undefined;
  chrome.runtime.sendMessage(message.request).then(answer);
  return true;
});`,
);
writeFileSync(resolve(EXTENSION, "sender.html"), '<!doctype html><script src="sender.js"></script>');
writeFileSync(
  resolve(EXTENSION, "manifest.json"),
  JSON.stringify({
    manifest_version: 3,
    name: "OpenBot no window test",
    version: "1.0.0",
    permissions: ["debugger", "tabs", "tabGroups", "storage", "downloads", "notifications", "offscreen"],
    action: {},
    background: { service_worker: "background.js", type: "module" },
  }),
);

const site = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  fetch: () =>
    new Response(`<!doctype html><title>Page ${run}</title><p>Opened</p>`, {
      headers: { "content-type": "text/html" },
    }),
});
const origin = `http://127.0.0.1:${site.port}`;
const context = await chromium.launchPersistentContext(resolve(tmpdir(), `${NAME}-${run}`), {
  channel: "chromium",
  headless: true,
  args: [`--disable-extensions-except=${EXTENSION}`, `--load-extension=${EXTENSION}`],
});
const report: { run: string; states: Record<string, BrowserState>; passed: boolean } = {
  run,
  states: {},
  passed: false,
};

interface BrowserState {
  answer: string;
  windows: { incognito: boolean; pages: number }[];
  groups: number;
}

async function readyWorker(): Promise<Worker> {
  const worker = context.serviceWorkers().at(-1) ?? (await context.waitForEvent("serviceworker"));
  while (!(await worker.evaluate("globalThis.ready === true"))) await Bun.sleep(25);
  await worker.evaluate(
    `chrome.offscreen.createDocument({ url: "sender.html", reasons: ["WORKERS"], justification: "Sends commands" })`,
  );
  return worker;
}

async function open(worker: Worker, state: string, page: string): Promise<BrowserState> {
  const request = {
    kind: BROWSER_RUN_MESSAGE,
    event: {
      type: CLIENT_BROWSER_EVENT,
      id: crypto.randomUUID(),
      agentId: "agent",
      agentName: "Agent",
      command: { kind: "open", url: `${origin}/${page}` },
    },
    labels: { title: "Ask", body: "Body", working: "Works", takeOver: "Take over", userControl: "You", done: "Done" },
  };
  const answer = await worker.evaluate<unknown>(
    `chrome.runtime.sendMessage(${JSON.stringify({ kind: FORWARD, request })})`,
  );
  assert.ok(isDynamicRecord(answer), `${state} gave no answer.`);
  const text = isDynamicRecord(answer.result) ? answer.result.text : answer.error;
  assert.ok(isString(text), `${state} gave no text.`);
  const windows = await worker.evaluate<BrowserState["windows"]>(
    `chrome.windows.getAll({ populate: true, windowTypes: ["normal"] }).then((windows) =>
      windows.map(({ incognito, tabs }) => ({
        incognito,
        pages: tabs.filter((tab) => tab.url.startsWith(${JSON.stringify(origin)})).length,
      })))`,
  );
  const groups = await worker.evaluate<number>(
    `chrome.tabGroups.query({ title: ${JSON.stringify(OPENBOT_GROUP_TITLE)} }).then((groups) => groups.length, () => 0)`,
  );
  const result = { answer: text, windows, groups };
  report.states[state] = result;
  return result;
}

const closeNormalWindows = (worker: Worker) =>
  worker.evaluate(
    `chrome.windows.getAll().then((windows) =>
      Promise.all(windows.filter((window) => !window.incognito).map((window) => chrome.windows.remove(window.id))))`,
  );

try {
  const first = await readyWorker();
  await first.evaluate(
    `chrome.storage.local.set(${JSON.stringify({ [SHARING_ENABLED_KEY]: true, [SITES_KEY]: { [origin]: "always" } })})`,
  );
  await first.evaluate(`chrome.windows.create({ incognito: true })`);
  await closeNormalWindows(first);
  assert.equal(await first.evaluate("chrome.windows.getAll().then((windows) => windows.length)"), 0);

  const hidden = await open(first, "no window that the extension can see", "first");
  assert.match(hidden.answer, /^Opened /u);
  assert.deepEqual(hidden.windows, [{ incognito: false, pages: 1 }]);
  assert.equal(hidden.groups, 1);
  const second = await open(first, "second open", "second");
  assert.deepEqual(second.windows, [{ incognito: false, pages: 2 }], "A second open uses the window of the group.");

  const extensionId = new URL(first.url()).host;
  const settings = await context.newPage();
  await settings.goto("chrome://extensions/");
  await settings.evaluate("chrome.developerPrivate.updateProfileConfiguration({ inDeveloperMode: true })");
  const stopped = new Promise((done) => first.once("close", done));
  await settings.evaluate(
    `chrome.developerPrivate.updateExtensionConfiguration({ extensionId: ${JSON.stringify(extensionId)}, incognitoAccess: true })`,
  );
  await stopped;
  while (
    (await settings.evaluate(
      `chrome.developerPrivate.getExtensionInfo(${JSON.stringify(extensionId)}).then((info) => info.state)`,
    )) !== "ENABLED"
  )
    await Bun.sleep(25);
  await settings.goto(`chrome-extension://${extensionId}/sender.html`);
  await settings.evaluate("chrome.runtime.sendMessage({ kind: 'wake' }).catch(() => undefined)");
  const allowed = await readyWorker();
  assert.equal(await allowed.evaluate("chrome.extension.isAllowedIncognitoAccess()"), true);
  await allowed.evaluate(
    `chrome.windows.getAll().then((windows) =>
      Promise.all(windows.filter((window) => window.incognito).map((window) => chrome.windows.remove(window.id))))`,
  );
  await allowed.evaluate(
    `chrome.tabs.query({ url: ${JSON.stringify(`${origin}/*`)} }).then((tabs) => chrome.tabs.remove(tabs.map((tab) => tab.id)))`,
  );
  await allowed.evaluate("chrome.windows.create({ incognito: true, focused: true })");

  const front = await open(allowed, "private window in front", "third");
  assert.deepEqual(
    front.windows.toSorted((left, right) => Number(left.incognito) - Number(right.incognito)),
    [
      { incognito: false, pages: 0 },
      { incognito: true, pages: 1 },
    ],
    "The page opens in the private window that the person uses.",
  );
  await allowed.evaluate(
    `chrome.tabs.query({ url: ${JSON.stringify(`${origin}/*`)} }).then((tabs) => chrome.tabs.remove(tabs.map((tab) => tab.id)))`,
  );
  await closeNormalWindows(allowed);
  const only = await open(allowed, "only a private window", "fourth");
  assert.deepEqual(only.windows, [{ incognito: true, pages: 1 }], "No normal window opens next to a private one.");
  report.passed = true;
} finally {
  writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await context.close().catch(() => undefined);
  await site.stop(true);
}
process.stdout.write(`${NAME}: passed. Report: ${resolve(OUT, "report.json")}\n`);
