import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import type { ComputerUseState } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { cuaDriverNeedsNewerWindows } from "../src/main/cua-driver-artifact";
import { CuaDriverRuntime } from "../src/main/cua-driver-runtime";

const OUT = resolve(import.meta.dirname, "../.openbot-build/computer-use-driver-start-exit");
const EARLY_EXIT_LIMIT_MS = 10_000;
const STOPPED_TEXT = "The Computer Use driver stopped before it could answer.";
const WINDOWS_TEXT = "Computer Use needs Windows 10 version 1809 or newer.";

const FAKE_DRIVER = `
const { createServer } = require("node:net");
const mode = process.argv[2];
if (mode === "exit") process.exit(57);
const socketPath = process.argv[process.argv.indexOf("--socket") + 1];
const server = createServer((socket) => {
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    if (chunk.toString("utf8").includes("shutdown")) process.exit(0);
  });
});
setTimeout(() => server.listen(socketPath), mode === "slow" ? 3000 : 0);
process.stdin.on("end", () => process.exit(0));
process.stdin.resume();
`;

type DriverMode = "exit" | "slow" | "normal";

interface Rig {
  runtime: CuaDriverRuntime;
  states: ComputerUseState[];
  spawned: () => number;
  use: (mode: DriverMode) => void;
}

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function createRig(directory: string, name: string, windowsVersion?: string): Rig {
  const fakeDriver = join(directory, "fake-cua-driver.cjs");
  writeFileSync(fakeDriver, FAKE_DRIVER);
  let mode: DriverMode = "normal";
  let spawned = 0;
  const needsNewerWindows = windowsVersion !== undefined && cuaDriverNeedsNewerWindows("win32", windowsVersion);
  const runtime = new CuaDriverRuntime({
    executable: fakeDriver,
    endpoint: { kind: "unix-socket", directory: join(directory, name) },
    stateDirectory: join(directory, `${name}-home`),
    supported: !needsNewerWindows,
    needsNewerWindows,
    hostBundleId: "run.openbot.computer-use-driver-start-exit-e2e",
    platform: "win32",
    drawsCursor: false,
    spawnProcess: (_command, args, options) => {
      spawned += 1;
      return spawn(process.execPath, [fakeDriver, mode, ...args], options);
    },
    readPermissions: async () => [],
  });
  const states: ComputerUseState[] = [];
  runtime.onStateChanged((state) => states.push(state));
  return {
    runtime,
    states,
    spawned: () => spawned,
    use: (next) => {
      mode = next;
    },
  };
}

async function check(rig: Rig): Promise<{ state: ComputerUseState; milliseconds: number }> {
  const startedAt = performance.now();
  const state = await Effect.runPromise(rig.runtime.state());
  return { state, milliseconds: Math.round(performance.now() - startedAt) };
}

async function main(): Promise<void> {
  if (process.platform === "win32") {
    process.stdout.write("Skipped: this check uses a Unix socket.\n");
    return;
  }
  mkdirSync(OUT, { recursive: true });
  const directory = await mkdtemp(join(tmpdir(), "obse-"));
  const current = createRig(directory, "a", "10.0.17763");
  const old = createRig(directory, "b", "10.0.16299");
  try {
    current.use("exit");
    const early = await check(current);
    assert(early.state.status === "error", `An early exit gave the state ${early.state.status}.`);
    assert(early.state.message === STOPPED_TEXT, `An early exit gave the text: ${early.state.message}`);
    assert(early.milliseconds < EARLY_EXIT_LIMIT_MS, `An early exit took ${early.milliseconds} ms.`);
    assert(current.runtime.mcpServerForProviders() === null, "Agents got a driver that stopped.");

    current.use("slow");
    const slow = await check(current);
    assert(slow.state.status === "ready", `A slow driver after an early exit gave: ${slow.state.message}`);

    const beforeStop = current.states.length;
    await Effect.runPromise(current.runtime.stop());
    assert(current.states.length === beforeStop, "A normal stop published a new state.");
    current.use("normal");
    const again = await check(current);
    assert(again.state.status === "ready", `The driver did not start again: ${again.state.message}`);

    const unsupported = await check(old);
    assert(unsupported.state.status === "unsupported", `Windows build 16299 gave ${unsupported.state.status}.`);
    assert(unsupported.state.message === WINDOWS_TEXT, `Windows build 16299 gave: ${unsupported.state.message}`);
    await Effect.runPromise(old.runtime.warmUp());
    assert(old.spawned() === 0, "OpenBot started the driver on Windows build 16299.");

    const builds = Object.fromEntries(
      ["10.0.14393", "10.0.16299", "10.0.17134", "10.0.17763", "10.0.19045", "10.0.26300", "unknown"].map((version) => [
        version,
        cuaDriverNeedsNewerWindows("win32", version),
      ]),
    );
    assert(
      Object.entries(builds).every(
        ([version, tooOld]) => tooOld === ["10.0.14393", "10.0.16299", "10.0.17134"].includes(version),
      ),
      `The Windows version check is wrong: ${JSON.stringify(builds)}`,
    );
    assert(!cuaDriverNeedsNewerWindows("darwin", "10.0.1"), "The Windows version check applied to macOS.");

    const report = { ok: true, early, slow, again, unsupported, builds };
    writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    for (const rig of [current, old]) await Effect.runPromise(rig.runtime.stop()).catch(() => undefined);
    await rm(directory, { recursive: true, force: true });
  }
}

main().catch((error: unknown) => {
  mkdirSync(OUT, { recursive: true });
  const message = error instanceof Error ? error.message : String(error);
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify({ ok: false, error: message }, null, 2)}\n`);
  process.stderr.write(`${message}\n`);
  process.exit(1);
});
