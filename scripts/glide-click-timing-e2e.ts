import { execFile, spawnSync } from "node:child_process";
import { existsSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { Effect } from "effect";
import { RemoteComputerUse } from "../src/main/client-computer-use";
import { readWindows } from "../src/main/computer-use-target-window";
import { CuaDriverDaemonClient } from "../src/main/cua-driver-daemon-client";
import { type AssistantDesktopOptions, ScreenAssistantDesktop } from "../src/main/screen-assistant-desktop";
import { writeReport } from "./channel-e2e-support";
import {
  median,
  message,
  PINNED_DRIVER,
  pause,
  testDriverOptions,
  testDriverRuntime,
} from "./glide-driver-e2e-support";

const APP = "TextEdit";
const DOCUMENT = "Glide click timing.txt";
const SEED = "seed";
const ROUNDS = Number(process.argv.find((arg) => arg.startsWith("--rounds="))?.slice(9) ?? 6);
const VARIANTS = ["driverOnly", "glideSameWindow", "glideNewBounds"] as const;
const run = promisify(execFile);

type Variant = (typeof VARIANTS)[number] | "glideLostFrame";

interface Sample {
  variant: Variant;
  round: number;
  clickMs: number;
  widthReads: number;
  refusals: number;
  ok: boolean;
  text: string;
  error?: string;
}

const documentWindow = `(first window whose name starts with "${DOCUMENT.replace(/\.txt$/u, "")}")`;

async function documentText(): Promise<string> {
  const { stdout } = await run("osascript", ["-e", `tell application "${APP}" to get text of document "${DOCUMENT}"`]);
  return stdout.replace(/\r/gu, "\n").replace(/\n$/u, "");
}

async function resetDocument(): Promise<void> {
  await run("osascript", [
    "-e",
    `tell application "${APP}" to set text of document "${DOCUMENT}" to "${SEED}"`,
    "-e",
    `tell application "${APP}" to activate`,
  ]);
  await pause(200);
}

async function setWidth(width: number, reads: CuaDriverDaemonClient): Promise<void> {
  const { stdout } = await run("osascript", ["-e", `tell application "${APP}" to get bounds of ${documentWindow}`]);
  const [left = 0, top = 0, , bottom = 0] = stdout.trim().split(/,\s*/u).map(Number);
  await run("osascript", [
    "-e",
    `tell application "${APP}" to set bounds of ${documentWindow} to {${left}, ${top}, ${left + width}, ${bottom}}`,
  ]);
  const deadline = performance.now() + 5_000;
  while (performance.now() < deadline) {
    const row = readWindows(await Effect.runPromise(reads.listWindows())).find((item) =>
      item.title.startsWith(DOCUMENT),
    );
    if (row && Math.round(row.bounds.width) === width) return;
  }
  throw new Error(`The test window did not take the width ${width}.`);
}

async function main(): Promise<void> {
  if (process.platform !== "darwin") throw new Error("This E2E drives TextEdit and runs on macOS only.");
  if (!existsSync(PINNED_DRIVER))
    throw new Error(`The pinned driver is missing: ${PINNED_DRIVER}. Run bun run prepare:cua-driver.`);
  const directory = await mkdtemp(join(tmpdir(), "obgct-"));
  writeFileSync(join(directory, DOCUMENT), SEED);
  const runtime = testDriverRuntime({
    executable: PINNED_DRIVER,
    directory,
    hostBundleId: "run.openbot.glide-click-timing-e2e",
  });
  const driver = new RemoteComputerUse(testDriverOptions(runtime));
  const reads = new CuaDriverDaemonClient(() => runtime.socketPath());
  const counts = { widthReads: 0, refusals: 0 };
  const counted: AssistantDesktopOptions["driver"] = {
    available: () => driver.available(),
    stopped: (serverId, agentId) => driver.stopped(serverId, agentId),
    windowElements: (agent, pid, windowId) => driver.windowElements(agent, pid, windowId),
    windowWidth: (agent, pid, windowId) => {
      counts.widthReads += 1;
      return driver.windowWidth(agent, pid, windowId);
    },
    call: (agent, tool, args) =>
      driver.call(agent, tool, args).pipe(
        Effect.tapError(() =>
          Effect.sync(() => {
            counts.refusals += 1;
          }),
        ),
      ),
    launchApp: (agent, name) => driver.launchApp(agent, name),
    stop: (id) => driver.stop(id),
    releaseSession: (serverId, agentId) => driver.releaseSession(serverId, agentId),
    finishActions: (id) => driver.finishActions(id),
  };
  let readTree = false;
  const samples: Sample[] = [];
  try {
    const opened = spawnSync("open", ["-a", APP, join(directory, DOCUMENT)]);
    if (opened.status !== 0) throw new Error(`${APP} did not open the test document.`);
    await pause(1_000);
    await Effect.runPromise(runtime.start());
    await resetDocument();
    const first = readWindows(await Effect.runPromise(reads.listWindows())).find((row) =>
      row.title.startsWith(DOCUMENT),
    );
    if (!first) throw new Error("The test document has no window.");
    const baseWidth = Math.round(first.bounds.width);
    const desktop = new ScreenAssistantDesktop({
      driver: counted,
      nativeButtons: () => readTree,
      windows: () => reads.listWindows(),
      permitted: () => true,
      display: first.bounds,
      target: { agentId: "glide-click", serverId: "local" },
      serverName: "Test",
      agentName: "Test",
      coveringWindows: () => new Set(),
      toDesktop: (rect) => rect,
    });
    const glideClick = async () =>
      Effect.runPromise(desktop.perform({ kind: "click", x: 500, y: 700 }, await Effect.runPromise(desktop.front())));
    const agent = {
      serverId: "driver-only",
      agentId: "glide-click",
      agentName: "Test",
      serverName: "Test",
      agentColor: null,
    };
    const width = await Effect.runPromise(driver.windowWidth(agent, first.pid, first.windowId));
    const scale = width / first.bounds.width;
    const rawPoint = {
      x: Math.round(first.bounds.width * 0.5 * scale),
      y: Math.round(first.bounds.height * 0.7 * scale),
    };
    const measure = async (variant: Variant, round: number, before?: () => Promise<void>) => {
      await resetDocument();
      await before?.();
      counts.widthReads = 0;
      counts.refusals = 0;
      let error: string | undefined;
      const begin = performance.now();
      try {
        if (variant === "driverOnly")
          await Effect.runPromise(
            driver.call(agent, "click", {
              pid: first.pid,
              window_id: first.windowId,
              ...rawPoint,
              count: 1,
              button: "left",
              delivery_mode: "background",
              post_action_wait: "none",
            }),
          );
        else await glideClick();
      } catch (cause) {
        error = message(cause);
      }
      const clickMs = Math.round(performance.now() - begin);
      const sample = { widthReads: counts.widthReads, refusals: counts.refusals };
      if (!error)
        await Effect.runPromise(
          driver.call(agent, "type_text", {
            pid: first.pid,
            window_id: first.windowId,
            text: "Z",
            literal: true,
            delivery_mode: "foreground",
            post_action_wait: "none",
          }),
        ).catch((cause: unknown) => {
          error = `type_text: ${message(cause)}`;
        });
      await pause(200);
      const text = await documentText();
      const ok = !error && text === `${SEED}Z`;
      samples.push({ variant, round, clickMs, ...sample, ok, text, ...(error ? { error } : {}) });
      process.stdout.write(
        `${variant.padEnd(16)} r${round} ${String(clickMs).padStart(4)} ms reads=${sample.widthReads} refusals=${sample.refusals} ok=${ok}${error ? ` ${error.slice(0, 100)}` : ""}\n`,
      );
    };
    await measure("glideSameWindow", -1);
    for (let round = 0; round < ROUNDS; round += 1) {
      for (const variant of round % 2 ? [...VARIANTS].reverse() : VARIANTS) {
        if (variant !== "glideNewBounds") {
          await measure(variant, round);
          continue;
        }
        await measure(variant, round, () => setWidth(baseWidth - 10 * (1 + (round % 2)), reads));
        await setWidth(baseWidth, reads);
        await glideClick();
      }
    }
    for (let round = 0; round < 2; round += 1)
      await measure("glideLostFrame", round, async () => {
        await glideClick();
        await setWidth(baseWidth - 40, reads);
        readTree = true;
        const front = await Effect.runPromise(desktop.front());
        if (!front) throw new Error("The test document is not in front.");
        await Effect.runPromise(desktop.buttons(front));
        readTree = false;
        await setWidth(baseWidth, reads);
        await resetDocument();
      });
    const rowsOf = (variant: Variant) => samples.filter((row) => row.variant === variant && row.round >= 0);
    const summary = [...VARIANTS, "glideLostFrame" as const].map((variant) => {
      const rows = rowsOf(variant);
      return {
        variant,
        passed: rows.filter((row) => row.ok).length,
        total: rows.length,
        medianMs: median(rows.filter((row) => row.ok).map((row) => row.clickMs)),
        widthReads: rows.map((row) => row.widthReads),
        refusals: rows.map((row) => row.refusals),
      };
    });
    const checks = {
      allClicksLanded: samples.every((row) => row.ok),
      sameWindowSkipsRead: rowsOf("glideSameWindow").every((row) => row.widthReads === 0 && row.refusals === 0),
      newBoundsReads: rowsOf("glideNewBounds").every((row) => row.widthReads === 1 && row.refusals === 0),
      lostFrameReadsAgain: rowsOf("glideLostFrame").every((row) => row.widthReads === 1 && row.refusals === 1),
    };
    const report = { createdAt: new Date().toISOString(), app: APP, rounds: ROUNDS, checks, summary, samples };
    const file = writeReport("glide-click-timing", report);
    process.stdout.write(`${JSON.stringify({ checks, summary }, null, 2)}\nWrote ${file}\n`);
    if (!Object.values(checks).every(Boolean)) process.exitCode = 1;
  } finally {
    await Effect.runPromise(runtime.stop()).catch(() => undefined);
    await run("osascript", ["-e", `tell application "${APP}" to close document "${DOCUMENT}" saving no`]).catch(
      () => undefined,
    );
    await rm(directory, { recursive: true, force: true });
  }
}

await main();
