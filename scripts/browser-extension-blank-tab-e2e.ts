import assert from "node:assert/strict";
import { rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { isBoolean, isDynamicRecord, isString } from "@openbot/contracts/runtime-values";
import type { ClientBrowserCommand } from "@openbot/contracts/team-protocol/client-browser-v1";
import { chromium, type Worker } from "playwright-core";
import { buildTestExtension, extensionFlags, htmlPage } from "./browser-extension-fixture";

const NAME = "browser-extension-blank-tab-e2e";
const OUT = resolve(import.meta.dirname, `../.openbot-build/${NAME}`);
const EXECUTOR = resolve(import.meta.dirname, "../apps/browser-extension/src/client-browser-executor.ts");
const POLL_MS = 100;
const STATE_WAIT_MS = 10_000;

const EXTENSION = await buildTestExtension(
  OUT,
  "OpenBot blank tab test",
  `import { installExecutor, runCommand } from ${JSON.stringify(EXECUTOR)};
installExecutor();
Object.assign(globalThis, {
  run: (command, agentId) =>
    runCommand(command, {
      agentId,
      groupId: null,
      allow: async () => undefined,
      addToGroup: async () => undefined,
      watchDownloads: async (_url, _allowed, action) => ({ value: await action(), downloads: [] }),
      labels: { working: "Blank tab test", takeOver: "Take over", userControl: "You control this page", done: "Done" },
    }).then(
      (answer) => ({ ok: true, text: answer.text, tabId: answer.tab?.id ?? null, url: answer.tab?.url ?? null }),
      (error) => ({ ok: false, text: String(error?.message ?? error) }),
    ),
});
`,
  { manifest: { permissions: ["debugger", "tabs", "tabGroups", "storage"] } },
);

const noPage = () => new Response(null, { status: 204 });
const answerHeldPages = Promise.withResolvers<void>();
const server = Bun.serve({
  port: 0,
  hostname: "127.0.0.1",
  idleTimeout: 0,
  fetch: async (request) => {
    const path = new URL(request.url).pathname;
    if (path === "/empty") return noPage();
    if (path === "/normal") return htmlPage("<title>Normal page</title><h1>Normal page</h1>");
    await answerHeldPages.promise;
    return path === "/slow" ? htmlPage("<title>Slow page</title><h1>Slow page</h1>") : noPage();
  },
});
const base = `http://127.0.0.1:${server.port}`;
const profile = resolve(tmpdir(), `${NAME}-${crypto.randomUUID().slice(0, 6)}`);
const context = await chromium.launchPersistentContext(profile, {
  channel: "chromium",
  headless: true,
  args: extensionFlags(EXTENSION),
});

interface Answer {
  ok: boolean;
  text: string;
  tabId: string | null;
  url: string | null;
}
interface Report {
  base: string;
  passed: boolean;
  empty?: Answer;
  slow?: Answer;
  loadingSnapshot?: Answer;
  timedWait?: Answer;
  closeWhileLoading?: Answer;
  lateSnapshot?: Answer;
  otherAgentClose?: Answer;
  openerClose?: Answer;
  movedClose?: Answer;
}
const report: Report = { base, passed: false };
try {
  const worker: Worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const run = async (command: ClientBrowserCommand, agentId = "agent-1"): Promise<Answer> => {
    const answer = await worker.evaluate<unknown>(
      `globalThis.run(${JSON.stringify(command)}, ${JSON.stringify(agentId)})`,
    );
    assert.ok(isDynamicRecord(answer) && isBoolean(answer.ok) && isString(answer.text));
    return {
      ok: answer.ok,
      text: answer.text,
      tabId: isString(answer.tabId) ? answer.tabId : null,
      url: isString(answer.url) ? answer.url : null,
    };
  };
  const tabIds = () => worker.evaluate<number[]>("chrome.tabs.query({}).then((tabs) => tabs.map((tab) => tab.id))");
  const before = await tabIds();
  const newTabs = async () => (await tabIds()).filter((id) => !before.includes(id));
  const unloadedRecords = () =>
    worker.evaluate<number>("chrome.storage.session.get(null).then((items) => Object.keys(items).length)");
  const tabAddress = (tabId: string) =>
    worker.evaluate<string>(`chrome.tabs.get(${tabId}).then((tab) => tab.url || tab.pendingUrl || "")`);
  const waitForAddress = async (tabId: string, reached: (address: string) => boolean) => {
    const deadline = Date.now() + STATE_WAIT_MS;
    while (!reached(await tabAddress(tabId))) {
      assert.ok(Date.now() < deadline, "The tab did not reach the expected address in time.");
      await Bun.sleep(POLL_MS);
    }
  };
  const openHeld = async (path: string): Promise<Answer & { tabId: string }> => {
    const answer = await run({ kind: "open", url: base + path });
    assert.ok(answer.ok && answer.tabId, "A page that is still loading opens.");
    assert.match(answer.text, /is still loading/u);
    assert.equal(answer.url, base + path, "The agent gets the address that is loading.");
    return { ...answer, tabId: answer.tabId };
  };

  const normal = await run({ kind: "open", url: `${base}/normal` });
  assert.ok(normal.ok && normal.tabId, "A normal page opens.");
  assert.match(normal.text, /^Opened /u);
  assert.ok((await run({ kind: "close_tab", tabId: normal.tabId })).ok, "The agent closes a normal tab.");

  report.empty = await run({ kind: "open", url: `${base}/empty` });
  assert.equal(report.empty.ok, false, "An address with no page fails.");
  assert.match(report.empty.text, /closed the empty tab/u);
  assert.deepEqual(await newTabs(), [], "OpenBot closes the empty tab.");

  const [slow, loading, late, moved] = await Promise.all(
    ["/slow", "/closed-while-loading", "/late-empty", "/late-empty-moved"].map(openHeld),
  );
  assert.ok(slow && loading && late && moved);
  report.slow = slow;
  report.loadingSnapshot = await run({ kind: "snapshot", tabId: slow.tabId });
  assert.equal(report.loadingSnapshot.ok, false);
  assert.match(report.loadingSnapshot.text, /still loading/u);
  report.timedWait = await run({ kind: "wait_for", tabId: slow.tabId, ms: POLL_MS });
  assert.ok(report.timedWait.ok, "The agent can wait on a tab that is loading.");
  report.closeWhileLoading = await run({ kind: "close_tab", tabId: loading.tabId }, "agent-2");
  assert.ok(report.closeWhileLoading.ok, "An agent can close a tab that is loading a web page.");

  await worker.evaluate(`chrome.tabs.update(${slow.tabId}, { active: true })`);
  answerHeldPages.resolve();
  await waitForAddress(late.tabId, (address) => address === "");
  await waitForAddress(moved.tabId, (address) => address === "");
  const loadedSnapshot = await run({ kind: "snapshot", tabId: slow.tabId });
  assert.ok(loadedSnapshot.ok, "The agent uses the tab after the page loads.");
  assert.match(loadedSnapshot.text, /Slow page/u);
  assert.equal(await unloadedRecords(), 2, "Only the two empty tabs keep a record.");
  assert.ok((await run({ kind: "close_tab", tabId: slow.tabId })).ok);

  report.lateSnapshot = await run({ kind: "snapshot", tabId: late.tabId });
  assert.equal(report.lateSnapshot.ok, false);
  assert.match(report.lateSnapshot.text, /did not load/u);
  report.otherAgentClose = await run({ kind: "close_tab", tabId: late.tabId }, "agent-2");
  assert.equal(report.otherAgentClose.ok, false, "Only the agent that opened an empty tab can close it.");
  report.openerClose = await run({ kind: "close_tab", tabId: late.tabId });
  assert.ok(report.openerClose.ok, "The agent that opened the empty tab can close it.");

  await worker.evaluate(`chrome.tabs.update(${moved.tabId}, { url: "chrome://version" })`);
  await waitForAddress(moved.tabId, (address) => address.startsWith("chrome:"));
  report.movedClose = await run({ kind: "close_tab", tabId: moved.tabId });
  assert.equal(report.movedClose.ok, false, "The agent cannot close a tab that the person moved to a non-web page.");
  await worker.evaluate(`chrome.tabs.remove(${moved.tabId})`);

  assert.deepEqual(await newTabs(), [], "No test tab stays open.");
  assert.equal(await unloadedRecords(), 0, "No record stays.");
  report.passed = true;
} finally {
  answerHeldPages.resolve();
  writeFileSync(resolve(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  await context.close();
  server.stop(true);
  rmSync(profile, { recursive: true, force: true });
}
process.stdout.write(`${NAME}: passed. Report: ${resolve(OUT, "report.json")}\n`);
