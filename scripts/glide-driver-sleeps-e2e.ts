import { type ChildProcess, execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { RemoteComputerUse } from "../src/main/client-computer-use";
import { type DriverWindow, readWindows } from "../src/main/computer-use-target-window";
import { CuaDriverDaemonClient } from "../src/main/cua-driver-daemon-client";
import { writeReport } from "./channel-e2e-support";
import {
  median,
  message,
  PINNED_DRIVER,
  pause,
  testDriverOptions,
  testDriverRuntime,
} from "./glide-driver-e2e-support";

const DRIVER = process.argv.find((arg) => arg.startsWith("--driver="))?.slice(9) ?? PINNED_DRIVER;
const ROUNDS = Number(process.argv.find((arg) => arg.startsWith("--rounds="))?.slice(9) ?? 6);
const ONLY = process.argv
  .find((arg) => arg.startsWith("--settings="))
  ?.slice(11)
  .split(",");
const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const DOCUMENT = "Glide driver sleeps.txt";
const SEED = "seed";
const PAGE_TITLE = /^GS (\d+) ?(Z*)$/u;
const run = promisify(execFile);

const ALL_SETTINGS: { name: string; env: Record<string, string> }[] = [
  { name: "default", env: {} },
  { name: "noPrepare", env: { CUA_DRIVER_BG_PREPARE_MS: "0" } },
  { name: "gap16", env: { CUA_DRIVER_CHROMIUM_PRIMER_GAP_MS: "16" } },
  { name: "gap0", env: { CUA_DRIVER_CHROMIUM_PRIMER_GAP_MS: "0", CUA_DRIVER_CHROMIUM_MOVE_SETTLE_MS: "0" } },
  {
    name: "frame16",
    env: {
      CUA_DRIVER_BG_PREPARE_MS: "16",
      CUA_DRIVER_CHROMIUM_MOVE_SETTLE_MS: "16",
      CUA_DRIVER_CHROMIUM_PRIMER_GAP_MS: "16",
      CUA_DRIVER_BG_RESTORE_MS: "16",
    },
  },
  {
    name: "allZero",
    env: {
      CUA_DRIVER_BG_PREPARE_MS: "0",
      CUA_DRIVER_CHROMIUM_MOVE_SETTLE_MS: "0",
      CUA_DRIVER_CHROMIUM_PRIMER_GAP_MS: "0",
      CUA_DRIVER_BG_RESTORE_MS: "0",
    },
  },
];
const SETTINGS = ALL_SETTINGS.filter((setting) => !ONLY || ONLY.includes(setting.name));
const ALL_CASES = ["textEditFront", "chromeFront", "chromeFrontSettled", "chromeBehind"] as const;
const ONLY_CASES = process.argv
  .find((arg) => arg.startsWith("--cases="))
  ?.slice(8)
  .split(",");
const CASES = ALL_CASES.filter((name) => !ONLY_CASES || ONLY_CASES.includes(name));
type Case = (typeof ALL_CASES)[number];

const PAGE = `<!doctype html><html><head><meta charset="utf-8"><title>GS 0 </title><style>
body{margin:0;background:#fff}
#field{position:fixed;left:10%;top:5%;width:80%;height:40%;font-size:40px;box-sizing:border-box}
#pad{position:fixed;left:10%;top:55%;width:80%;height:40%;background:#ddd}
</style></head><body><input id="field" autocomplete="off"><div id="pad"></div><script>
let clicks = 0;
const field = document.getElementById("field");
const show = () => { document.title = "GS " + clicks + " " + field.value; };
document.addEventListener("click", () => { clicks += 1; show(); }, true);
field.addEventListener("input", () => { show(); setTimeout(() => field.blur(), 0); });
</script></body></html>`;

interface Sample {
  setting: string;
  case: Case;
  round: number;
  clickMs: number;
  landedMs?: number;
  ok: boolean;
  detail: string;
  error?: string;
}

async function textEdit(script: string): Promise<string> {
  const { stdout } = await run("osascript", ["-e", `tell application "TextEdit" to ${script}`]);
  return stdout.replace(/\r/gu, "\n").replace(/\n$/u, "");
}

async function main(): Promise<void> {
  if (process.platform !== "darwin") throw new Error("This E2E drives TextEdit and Chrome and runs on macOS only.");
  if (!existsSync(DRIVER)) throw new Error(`The driver is missing: ${DRIVER}.`);
  if (!existsSync(CHROME)) throw new Error("Google Chrome is not installed.");
  const directory = await mkdtemp(join(tmpdir(), "obgds-"));
  writeFileSync(join(directory, DOCUMENT), SEED);
  const page = join(directory, "page.html");
  writeFileSync(page, PAGE);
  const samples: Sample[] = [];
  let chrome: ChildProcess | null = null;
  try {
    await run("open", ["-a", "TextEdit", join(directory, DOCUMENT)]);
    await pause(1_000);
    await textEdit(`set bounds of (first window whose name starts with "Glide driver sleeps") to {40, 80, 640, 580}`);
    chrome = spawn(
      CHROME,
      [
        `--user-data-dir=${join(directory, "chrome")}`,
        "--no-first-run",
        "--no-default-browser-check",
        "--disable-session-crashed-bubble",
        "--window-position=700,80",
        "--window-size=600,500",
        "--new-window",
        pathToFileURL(page).href,
      ],
      { stdio: "ignore" },
    );
    for (const setting of SETTINGS) await measureSetting(setting, directory, samples, chrome);
    const summary = SETTINGS.flatMap((setting) =>
      CASES.map((name) => {
        const rows = samples.filter((row) => row.setting === setting.name && row.case === name);
        return {
          setting: setting.name,
          case: name,
          passed: rows.filter((row) => row.ok).length,
          total: rows.length,
          medianMs: median(rows.map((row) => row.clickMs)),
          landedMedianMs: median(rows.flatMap((row) => (row.landedMs === undefined ? [] : [row.landedMs]))),
        };
      }),
    );
    const report = {
      createdAt: new Date().toISOString(),
      driver: DRIVER,
      rounds: ROUNDS,
      settings: SETTINGS,
      summary,
      samples,
    };
    const file = writeReport("glide-driver-sleeps", report);
    process.stdout.write(`${JSON.stringify(summary)}\nWrote ${file}\n`);
  } finally {
    if (chrome) await closeChrome(chrome);
    await textEdit(`close document "${DOCUMENT}" saving no`).catch(() => undefined);
    await rm(directory, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

async function closeChrome(chrome: ChildProcess): Promise<void> {
  if (chrome.pid === undefined || chrome.exitCode !== null || chrome.signalCode !== null) return;
  const exited = once(chrome, "exit");
  chrome.kill();
  await exited;
}

async function measureSetting(
  setting: { name: string; env: Record<string, string> },
  directory: string,
  samples: Sample[],
  chrome: ChildProcess,
) {
  const previous = Object.fromEntries(Object.keys(setting.env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, setting.env);
  const runtime = testDriverRuntime({
    executable: DRIVER,
    directory: join(directory, setting.name),
    hostBundleId: "run.openbot.glide-driver-sleeps-e2e",
  });
  const driver = new RemoteComputerUse(testDriverOptions(runtime));
  const agent = {
    serverId: `sleeps-${setting.name}`,
    agentId: "glide-sleeps",
    agentName: "Test",
    serverName: "Test",
    agentColor: null,
  };
  const reads = new CuaDriverDaemonClient(() => runtime.socketPath());
  const windows = async () => readWindows(await Effect.runPromise(reads.listWindows()));
  const waitFor = async <T>(find: (rows: DriverWindow[]) => T | null | undefined, ms: number) => {
    const deadline = performance.now() + ms;
    for (;;) {
      const found = find(await windows());
      if (found || performance.now() > deadline) return found ?? null;
      await pause(30);
    }
  };
  const call = (tool: string, args: DynamicRecord) => Effect.runPromise(driver.call(agent, tool, args));
  try {
    await Effect.runPromise(runtime.start());
    const note = await waitFor((rows) => rows.find((row) => row.title.startsWith(DOCUMENT)), 5_000);
    const page = await waitFor(
      (rows) =>
        rows.find((row) => row.pid === chrome.pid || (PAGE_TITLE.test(row.title) && row.appName.includes("Chrome"))),
      15_000,
    );
    if (!note || !page) throw new Error("The test windows did not open.");
    const scaleOf = async (window: DriverWindow) =>
      (await Effect.runPromise(driver.windowWidth(agent, window.pid, window.windowId))) / window.bounds.width;
    const noteScale = await scaleOf(note);
    const pageScale = await scaleOf(page);
    const at = (window: DriverWindow, scale: number, x: number, y: number) => ({
      pid: window.pid,
      window_id: window.windowId,
      x: Math.round(window.bounds.width * x * scale),
      y: Math.round(window.bounds.height * y * scale),
    });
    const pageState = async () => {
      const row = (await windows()).find((item) => item.windowId === page.windowId);
      const match = row && PAGE_TITLE.exec(row.title);
      return match ? { clicks: Number(match[1]), typed: match[2]?.length ?? 0 } : null;
    };
    const click = async (args: DynamicRecord) => {
      const begin = performance.now();
      await call("click", { ...args, count: 1, button: "left", delivery_mode: "background", post_action_wait: "none" });
      return Math.round(performance.now() - begin);
    };
    for (let round = 0; round < ROUNDS; round += 1) {
      for (const name of round % 2 ? [...CASES].reverse() : CASES) {
        let clickMs = 0;
        let landedMs: number | undefined;
        let ok = false;
        let detail = "";
        let error: string | undefined;
        try {
          if (name === "textEditFront") {
            await textEdit(`set text of document "${DOCUMENT}" to "${SEED}"`);
            await call("bring_to_front", { pid: note.pid, window_id: note.windowId });
            await pause(150);
            clickMs = await click(at(note, noteScale, 0.5, 0.7));
            await call("type_text", {
              pid: note.pid,
              window_id: note.windowId,
              text: "Z",
              literal: true,
              delivery_mode: "foreground",
              post_action_wait: "none",
            });
            await pause(150);
            detail = await textEdit(`get text of document "${DOCUMENT}"`);
            ok = detail === `${SEED}Z`;
          } else if (name === "chromeFront" || name === "chromeFrontSettled") {
            const before = await pageState();
            if (!before) throw new Error("The test page has no title.");
            await call("bring_to_front", { pid: page.pid, window_id: page.windowId });
            await pause(150);
            const begin = performance.now();
            clickMs = await click(at(page, pageScale, 0.5, 0.4));
            if (name === "chromeFrontSettled") {
              const until = performance.now() + 1_500;
              while (performance.now() < until && (await pageState())?.clicks !== before.clicks + 1) await pause(5);
              landedMs = Math.round(performance.now() - begin);
            }
            await call("type_text", {
              pid: page.pid,
              window_id: page.windowId,
              text: "Z",
              literal: true,
              delivery_mode: "foreground",
              post_action_wait: "none",
            });
            const expected = { clicks: before.clicks + 1, typed: before.typed + 1 };
            const deadline = performance.now() + 1_500;
            let after = await pageState();
            while (
              performance.now() < deadline &&
              (after?.clicks !== expected.clicks || after?.typed !== expected.typed)
            ) {
              await pause(30);
              after = await pageState();
            }
            detail = JSON.stringify({ before, after });
            ok = after?.clicks === expected.clicks && after?.typed === expected.typed;
          } else {
            const before = await pageState();
            if (!before) throw new Error("The test page has no title.");
            await call("bring_to_front", { pid: note.pid, window_id: note.windowId });
            await pause(150);
            clickMs = await click(at(page, pageScale, 0.5, 0.8));
            const deadline = performance.now() + 1_500;
            let after = await pageState();
            while (performance.now() < deadline && after?.clicks !== before.clicks + 1) {
              await pause(30);
              after = await pageState();
            }
            await pause(300);
            const front = [...(await windows())]
              .filter(
                (row) =>
                  row.onScreen &&
                  row.appName !== "UserNotificationCenter" &&
                  row.bounds.width > 40 &&
                  row.bounds.height > 32,
              )
              .sort((a, b) => b.zIndex - a.zIndex)[0];
            const final = await pageState();
            detail = JSON.stringify({ before, after: final, front: front?.appName });
            ok = final?.clicks === before.clicks + 1 && final.typed === before.typed && front?.pid === note.pid;
          }
        } catch (cause) {
          error = message(cause);
        }
        samples.push({
          setting: setting.name,
          case: name,
          round,
          clickMs,
          ...(landedMs === undefined ? {} : { landedMs }),
          ok,
          detail,
          ...(error ? { error } : {}),
        });
        process.stdout.write(
          `${setting.name.padEnd(10)} ${name.padEnd(14)} r${round} ${String(clickMs).padStart(4)} ms ok=${ok} ${error ?? (ok ? "" : detail)}\n`,
        );
      }
    }
  } finally {
    await Effect.runPromise(runtime.stop()).catch(() => undefined);
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
}

await main();
