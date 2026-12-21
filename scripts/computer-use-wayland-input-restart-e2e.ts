import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { CuaDriverRuntime } from "../src/main/cua-driver-runtime";

const OUT = resolve(import.meta.dirname, "../.openbot-build/computer-use-wayland-input-restart");
const LOSS_DIAGNOSTIC = "Wayland input of the Computer Use driver stopped";
const RESTART_DIAGNOSTIC = "restarting the Computer Use driver";
const NO_GRANT_DIAGNOSTIC = "no saved Remote Desktop grant";
const LOST_TEXT =
  "foreground_timeout: desktop click did not complete within 12s; the X server or the target application may be wedged. Take a screenshot before retrying";

const FAKE_DRIVER = `
const { createServer } = require("node:net");
const { rmSync } = require("node:fs");
const socketPath = process.argv[process.argv.indexOf("--socket") + 1];
rmSync(socketPath, { force: true });
const answer = (request) => {
  if (request.method === "list") return { ok: true, result: { tools: [] } };
  const outcome = request.args && request.args.fake;
  const text = "pid " + process.pid;
  if (outcome === "lost") return { ok: false, error: ${JSON.stringify(LOST_TEXT)} + " " + text };
  if (outcome === "lost-steps")
    return {
      ok: true,
      result: {
        isError: true,
        content: [{ type: "text", text: "run_steps: step 1 of 1 failed. click ERROR (action): " + ${JSON.stringify(LOST_TEXT)} + " " + text }],
      },
    };
  if (outcome === "refused") return { ok: false, error: "target window is not on this desktop " + text };
  return { ok: true, result: { content: [{ type: "text", text }] } };
};
const server = createServer((socket) => {
  let pending = "";
  socket.on("error", () => {});
  socket.on("data", (chunk) => {
    pending += chunk.toString("utf8");
    let newline = pending.indexOf("\\n");
    while (newline >= 0) {
      const line = pending.slice(0, newline);
      pending = pending.slice(newline + 1);
      newline = pending.indexOf("\\n");
      let request = {};
      try { request = JSON.parse(line); } catch {}
      if (request.method === "shutdown") { process.exit(0); }
      socket.write(JSON.stringify(answer(request)) + "\\n");
    }
  });
});
server.listen(socketPath);
process.stdin.on("end", () => process.exit(0));
process.stdin.resume();
`;

interface DriverRequest {
  method: "call";
  name: string;
  args: {
    fake: string;
    x?: number;
    y?: number;
    pid?: number;
    element_index?: number;
    steps?: { tool: string; args: { x: number; y: number } }[];
  };
}

interface RestartChecks {
  noRestartBeforeAnyInputWorked?: boolean;
  noRestartWithoutSavedGrant?: boolean;
  noRestartOnOtherErrors?: boolean;
  restartAfterLostInputInRunSteps?: { oldPid: number; newPid: number };
  oneRestartUntilInputWorksAgain?: boolean;
  noRestartOnX11?: boolean;
}

interface CallResult {
  pid: number;
  text: string;
}

function call(address: string, request: DriverRequest): Promise<CallResult> {
  return new Promise((done, fail) => {
    const socket = connect(address);
    let received = "";
    socket.on("error", fail);
    socket.on("data", (chunk: Buffer) => {
      received += chunk.toString("utf8");
      const newline = received.indexOf("\n");
      if (newline < 0) return;
      socket.destroy();
      const text = received.slice(0, newline);
      const pid = Number(/pid (\d+)/.exec(text)?.[1] ?? Number.NaN);
      done({ pid, text });
    });
    socket.write(`${JSON.stringify(request)}\n`);
  });
}

const elementClick = (fake: string): DriverRequest => ({
  method: "call",
  name: "click",
  args: { element_index: 3, fake },
});
const click = (fake: string): DriverRequest => ({ method: "call", name: "click", args: { x: 10, y: 10, fake } });
const screenshot = (fake: string): DriverRequest => ({
  method: "call",
  name: "get_window_state",
  args: { pid: 1, fake },
});
const clickSteps = (fake: string): DriverRequest => ({
  method: "call",
  name: "run_steps",
  args: { fake, steps: [{ tool: "click", args: { x: 10, y: 10 } }] },
});

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

async function main(): Promise<void> {
  if (process.platform !== "linux") {
    process.stdout.write("Skipped: this check runs on Linux only.\n");
    return;
  }
  mkdirSync(OUT, { recursive: true });
  const directory = await mkdtemp(join(tmpdir(), "obwi-"));
  const fakeDriver = join(directory, "fake-cua-driver.cjs");
  writeFileSync(fakeDriver, FAKE_DRIVER);
  const saved = {
    WAYLAND_DISPLAY: process.env.WAYLAND_DISPLAY,
    XDG_SESSION_TYPE: process.env.XDG_SESSION_TYPE,
    CUA_DRIVER_RS_ENABLE_WAYLAND: process.env.CUA_DRIVER_RS_ENABLE_WAYLAND,
    XDG_CONFIG_HOME: process.env.XDG_CONFIG_HOME,
  };
  const configHome = join(directory, "config");
  process.env.XDG_CONFIG_HOME = configHome;
  const useWayland = (on: boolean) => {
    delete process.env.CUA_DRIVER_RS_ENABLE_WAYLAND;
    if (on) {
      process.env.WAYLAND_DISPLAY = "wayland-openbot-e2e";
      process.env.XDG_SESSION_TYPE = "wayland";
    } else {
      delete process.env.WAYLAND_DISPLAY;
      process.env.XDG_SESSION_TYPE = "x11";
    }
  };
  useWayland(true);
  const diagnostics: string[] = [];
  const diagnosticWaits: Array<() => boolean> = [];
  const count = (text: string) => diagnostics.filter((line) => line.includes(text)).length;
  const losses = () => count(LOSS_DIAGNOSTIC);
  const waitForDiagnostic = (text: string, wanted: number) =>
    new Promise<void>((done) => {
      const check = () => {
        if (count(text) < wanted) return false;
        done();
        return true;
      };
      if (!check()) diagnosticWaits.push(check);
    });
  const runtime = new CuaDriverRuntime({
    executable: fakeDriver,
    endpoint: { kind: "unix-socket", directory: join(directory, "e") },
    stateDirectory: join(directory, "home"),
    supported: true,
    hostBundleId: "run.openbot.computer-use-wayland-input-restart-e2e",
    platform: "linux",
    drawsCursor: false,
    spawnProcess: (_command, args, options) => spawn(process.execPath, [fakeDriver, ...args], options),
    readPermissions: async () => [],
    onDiagnostic: (line) => {
      diagnostics.push(line);
      for (const wait of diagnosticWaits.splice(0)) if (!wait()) diagnosticWaits.push(wait);
    },
  });
  const nextMcpChange = () =>
    new Promise<void>((done) => {
      const stop = runtime.onMcpServerChanged(() => {
        stop();
        done();
      });
    });
  const checks: RestartChecks = {};
  try {
    const first = await Effect.runPromise(runtime.state());
    assert(first.status === "ready", `The fake driver did not become ready: ${first.status}`);
    const tap = runtime.tapAddress();

    const before = await call(tap, screenshot("ok"));
    const lostBeforeInput = await call(tap, click("lost"));
    assert(lostBeforeInput.text.includes("foreground_timeout"), "The failed click answer did not reach the agent.");
    assert(losses() === 0, "A failed first click restarted the driver while a consent dialog can be open.");
    const sameAfterGuard = await call(tap, screenshot("ok"));
    assert(sameAfterGuard.pid === before.pid, "The driver changed with no input that worked before.");
    checks.noRestartBeforeAnyInputWorked = true;

    await call(tap, elementClick("ok"));
    await call(tap, click("lost"));
    assert(losses() === 1, "A lost input after a working element click was not seen.");
    await waitForDiagnostic(NO_GRANT_DIAGNOSTIC, 1);
    assert(count(RESTART_DIAGNOSTIC) === 0, "The driver restarted with no saved Remote Desktop grant.");
    const sameWithoutGrant = await call(tap, screenshot("ok"));
    assert(sameWithoutGrant.pid === before.pid, "The driver changed with no saved Remote Desktop grant.");
    checks.noRestartWithoutSavedGrant = true;
    mkdirSync(join(configHome, "cua-driver"), { recursive: true });
    writeFileSync(join(configHome, "cua-driver", "libei-persistent.token"), "e2e-restore-token\n");

    await call(tap, click("ok"));
    const refused = await call(tap, click("refused"));
    assert(refused.text.includes("not on this desktop"), "The refused click answer did not reach the agent.");
    assert(losses() === 1, "A plain refusal restarted the driver.");
    checks.noRestartOnOtherErrors = true;

    const restarted = nextMcpChange();
    const lost = await call(tap, clickSteps("lost-steps"));
    assert(lost.text.includes("foreground_timeout"), "The failed run_steps answer did not reach the agent.");
    assert(lost.pid === before.pid, "The failed answer came from a different driver.");
    assert(losses() === 2, "A lost Wayland input after a working one did not restart the driver.");
    await waitForDiagnostic(RESTART_DIAGNOSTIC, 1);
    await restarted;
    assert(runtime.lastState.status === "ready", `The restarted driver is not ready: ${runtime.lastState.status}`);
    const afterRestart = await call(runtime.tapAddress(), click("ok"));
    assert(afterRestart.pid !== before.pid, "The click after the restart reached the old driver.");
    checks.restartAfterLostInputInRunSteps = { oldPid: before.pid, newPid: afterRestart.pid };

    const restartedAgain = nextMcpChange();
    await call(runtime.tapAddress(), click("lost"));
    assert(losses() === 3, "A lost input after a new working input did not restart the driver again.");
    await waitForDiagnostic(RESTART_DIAGNOSTIC, 2);
    await restartedAgain;
    const third = await call(runtime.tapAddress(), screenshot("ok"));
    await call(runtime.tapAddress(), click("lost"));
    assert(losses() === 3, "A lost input with no working input since the restart restarted the driver again.");
    const stillThird = await call(runtime.tapAddress(), screenshot("ok"));
    assert(stillThird.pid === third.pid, "The driver changed with no input that worked since the last restart.");
    checks.oneRestartUntilInputWorksAgain = true;

    useWayland(false);
    await call(runtime.tapAddress(), click("ok"));
    await call(runtime.tapAddress(), click("lost"));
    assert(losses() === 3, "A lost input on X11 restarted the driver.");
    checks.noRestartOnX11 = true;

    const report = { ok: true, checks, diagnostics };
    writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
    process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
  } finally {
    await Effect.runPromise(runtime.stop()).catch(() => undefined);
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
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
