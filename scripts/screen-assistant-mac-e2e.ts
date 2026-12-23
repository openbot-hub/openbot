import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { EventEmitter, once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { imageSizeFromBytes } from "@openbot/contracts/image-size";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { redactSecrets } from "@openbot/logging";
import { Effect } from "effect";
import { load } from "koffi";
import { generateTextWithoutTools } from "../src/backend/agent/profile-generation";
import { formattedScreenAnswer } from "../src/backend/agent/screen-answer-format";
import { screenAssistantPrompt, withAssistantImage } from "../src/backend/agent/screen-assistant-model";
import { CodexAppServerClient } from "../src/backend/app-server-client";
import { resolveCodexCli } from "../src/backend/cli";
import { RemoteComputerUse } from "../src/main/client-computer-use";
import { chooseTargets, pointerOnDesktop, readWindows } from "../src/main/computer-use-target-window";
import { CuaDriverDaemonClient } from "../src/main/cua-driver-daemon-client";
import { ScreenAssistantDesktop } from "../src/main/screen-assistant-desktop";
import {
  type AssistantAction,
  assistantPlan,
  assistantPrompt,
  needsAssistantConfirmation,
} from "../src/main/screen-assistant-plan";
import { PINNED_DRIVER, testDriverOptions, testDriverRuntime } from "./glide-driver-e2e-support";
import { testCanvas } from "./screen-assistant-canvas-e2e";
import { listedAssistantModel, testForm, testLocal, testQueue } from "./screen-assistant-mac-e2e-support";
import { testPreparedInput, testTrackedInput } from "./screen-assistant-tracked-mac";

assert.equal(process.platform, "darwin");
assert.ok(process.argv.includes("--allow-mutations"), "Use --allow-mutations to send input to the test window.");
const trackedInput = process.argv.includes("--tracked-input");
const preparedInput = process.argv.includes("--prepared-input");
const searchFixture = trackedInput || preparedInput;
assert.ok(
  !searchFixture ||
    process.argv
      .slice(2)
      .every(
        (flag) => flag === (preparedInput ? "--prepared-input" : "--tracked-input") || flag === "--allow-mutations",
      ),
  "Use one of --tracked-input or --prepared-input with --allow-mutations.",
);
const canvasTest = process.argv.includes("--canvas");
const form = process.argv.includes("--form");
const navigationOnly = process.argv.includes("--navigation");
const backgroundKeys = process.argv.includes("--background-keys");
assert.ok(!backgroundKeys || navigationOnly, "Use --background-keys with --navigation.");
const localCommands = navigationOnly || process.argv.includes("--local");
if (localCommands) load("/System/Library/Frameworks/AppKit.framework/AppKit");
const single = process.argv.includes("--single");
const queue = single || process.argv.includes("--queue");
const compare = single || process.argv.includes("--compare-buttons");
assert.ok(!compare || queue, "Use --compare-buttons with --queue.");
assert.ok(!localCommands || !queue);
const haiku = process.argv.includes("--live-haiku");
assert.ok(
  !haiku || ((queue || canvasTest || form) && !process.argv.includes("--live-terra")),
  "Use --live-haiku with --queue, --single, --form or --canvas and without --live-terra.",
);
assert.ok(!form || ((haiku || process.argv.includes("--live-terra")) && !canvasTest && !localCommands && !queue));
assert.ok(!canvasTest || (!localCommands && !queue));
const output = resolve(".openbot-build/screen-assistant-mac");
mkdirSync(output, { recursive: true });
const binary = join(output, "ScreenReceiver");
execFileSync("/usr/bin/swiftc", [
  "-module-cache-path",
  join(output, "modules"),
  "scripts/screen-assistant-target.swift",
  "-o",
  binary,
]);
const directory = mkdtempSync(join(tmpdir(), "ob-scr-"));
const runtime = testDriverRuntime({
  executable: PINNED_DRIVER,
  directory,
  hostBundleId: "run.openbot.screen-assistant-e2e",
});
class TestDriver extends RemoteComputerUse {
  presses = 0;
  attempts = 0;
  trees = 0;
  trackedReceiver: { pid: number; windowId: number } | null = null;
  native = true;
  override windowElements(...args: Parameters<RemoteComputerUse["windowElements"]>) {
    const read = super.windowElements(...args);
    if (!preparedInput) return read;
    return read.pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          this.trees++;
          completed.emit("tree");
        }),
      ),
    );
  }
  override call(...[agent, tool, args]: Parameters<RemoteComputerUse["call"]>) {
    if (searchFixture) {
      this.attempts++;
      const receiver = this.trackedReceiver;
      this.trackedReceiver = null;
      assert.ok(receiver, "No Search click is authorized.");
      assert.equal(tool, "click");
      assert.equal(args.pid, receiver.pid);
      assert.equal(args.window_id, receiver.windowId);
      assert.equal(args.delivery_mode, "background");
      assert.equal(args.x, undefined);
      assert.equal(args.y, undefined);
    }
    if (navigationOnly && tool === "press_key")
      assert.equal(args.delivery_mode, backgroundKeys ? "background" : "foreground");
    if (tool === "click" && queue && !this.native) {
      assert.equal(args.element_token, undefined);
      assert.equal(typeof args.x, "number");
      assert.equal(typeof args.y, "number");
    } else if (tool === "click" && (queue || localCommands || searchFixture)) {
      assert.equal(typeof args.element_token, "string");
      assert.equal(typeof args.ui_tree_revision, "number");
      assert.equal(args.action, "press");
      this.presses++;
    }
    return super.call(agent, tool, args);
  }
}
const driver = new TestDriver(testDriverOptions(runtime));
const reads = new CuaDriverDaemonClient(() => runtime.socketPath());
const sampleImage = join(output, searchFixture ? "tracked-window" : "test-window.jpg");
const report: {
  form?: Awaited<ReturnType<typeof testForm>>;
  batches?: Awaited<ReturnType<typeof testQueue>>;
  local?: Awaited<ReturnType<typeof testLocal>>;
  tracked?: Awaited<ReturnType<typeof testTrackedInput>>;
  prepared?: Awaited<ReturnType<typeof testPreparedInput>>;
  presses?: number;
  cursor?: string[];
  cursorOnly?: string[];
  pointer?: {
    samples: number;
    maximumMovement: number;
    largestStep: number;
    hidMoves: number;
    hidDrags: number;
    matches: number;
  };
  passed: boolean;
  events: string[];
  model?: string;
  modelMs?: number;
  point?: number[];
} = {
  passed: false,
  events: [],
};
const completed = new EventEmitter();
const run = Effect.runPromise;
async function chooseButton() {
  const jpeg = readFileSync(sampleImage);
  const canvas = imageSizeFromBytes(jpeg);
  assert.ok(canvas);
  const request = "Click the Add circle button once.";
  const prompt = assistantPrompt({
    source: "typed",
    request,
    front: "ScreenReceiver",
    screen: true,
    control: true,
    canvas,
    update: null,
    memory: "",
    recent: [],
    result: "",
    view: { model: "", busy: true, title: "", error: null, confirmation: null, marks: [], reply: null },
  });
  const codex = await run(resolveCodexCli());
  const model = await listedAssistantModel(new CodexAppServerClient(codex.executable, 60000));
  const client = new CodexAppServerClient(codex.executable, 60000);
  const start = performance.now();
  let temporary: string | undefined;
  const answer = await run(
    withAssistantImage(jpeg.toString("base64"), (paths) => {
      temporary = paths[0];
      return formattedScreenAnswer(model.provider, (schema) =>
        generateTextWithoutTools(
          client,
          model,
          redactSecrets(screenAssistantPrompt(model.provider, prompt)),
          () => false,
          undefined,
          "screen",
          paths,
          schema,
        ),
      );
    }),
  );
  assert.ok(temporary && !existsSync(temporary));
  report.model = model.id;
  report.modelMs = Math.round(performance.now() - start);
  const plan = assistantPlan(redactSecrets(answer), canvas, 1);
  const click = plan?.actions?.[0];
  assert.ok(
    plan?.actions?.length === 1 &&
      !needsAssistantConfirmation(plan, request) &&
      click?.kind === "click" &&
      (click.count ?? 1) === 1 &&
      !click.modifier &&
      (click.button ?? "left") === "left",
  );
  report.point = [click.x, click.y];
  return { x: click.x, y: click.y };
}
try {
  await run(runtime.start());
  const permissions = await run(reads.call("check_permissions", { prompt: false, probe_direct_capture: false }));
  assert.ok(permissions.ok && isDynamicRecord(permissions.result));
  const status = permissions.result.structuredContent;
  assert.ok(
    isDynamicRecord(status) && status.accessibility === true && status.screen_recording === true,
    "The test needs existing Mac permissions.",
  );
  const receiverArgs = [sampleImage];
  if (searchFixture) receiverArgs.push("--tracked-input");
  if (canvasTest) receiverArgs.push("--pointer-only");
  if (form) receiverArgs.push("--form", "--observe");
  if (localCommands) receiverArgs.push("--local");
  if (navigationOnly) receiverArgs.push("--navigation", "--observe");
  if (single) receiverArgs.push("--observe");
  if (queue) receiverArgs.push("--queue");
  const child = spawn(binary, receiverArgs, {
    stdio: ["pipe", "pipe", "inherit"],
  });
  const exit = once(child, "exit");
  const ready = Promise.withResolvers<number[]>();
  const input = createInterface({ input: child.stdout });
  input.on("line", (line) => {
    if (/^\d+(?: \d+){6}$/u.test(line)) ready.resolve(line.split(" ").map(Number));
    else if (line === "sampling") completed.emit("sampling");
    else if (line.startsWith("pointer ")) {
      const [, samples, movement, step, moves, drags, matches] = line.split(" ");
      report.pointer = {
        samples: Number(samples),
        maximumMovement: Number(movement),
        largestStep: Number(step),
        hidMoves: Number(moves),
        hidDrags: Number(drags),
        matches: Number(matches),
      };
      completed.emit("sampled");
    } else if (!report.events.includes(line)) {
      report.events.push(line);
      completed.emit(line);
    }
  });
  const samplePointer = async (action: () => Promise<void>) => {
    const sampling = once(completed, "sampling", { signal: AbortSignal.timeout(6000) });
    child.stdin.write("pointer begin\n");
    await sampling;
    try {
      await action();
    } finally {
      const sampled = once(completed, "sampled", { signal: AbortSignal.timeout(6000) });
      child.stdin.write("pointer end\n");
      await sampled;
    }
    assert.ok(report.pointer && report.pointer.samples > 1);
    assert.equal(report.pointer.maximumMovement, 0, "The system pointer moved during the test.");
  };
  const startup = setTimeout(() => ready.reject(new Error("No test window.")), 10000);
  try {
    if (canvasTest) {
      clearTimeout(startup);
      const provider = haiku ? "claude" : process.argv.includes("--live-terra") ? "codex" : undefined;
      await samplePointer(() => testCanvas(driver, reads, provider));
      report.passed = true;
    } else {
      const [windowId, buttonX, buttonY, fieldX, fieldY, padX, padY] = await ready.promise;
      clearTimeout(startup);
      assert.ok(windowId && buttonX && buttonY && fieldX && fieldY && padX && padY && child.pid);
      const title = `Glide test ${child.pid}`;
      const windows = () => reads.listWindows();
      const receiver = async () => {
        const deadline = AbortSignal.timeout(6000);
        while (!deadline.aborted && child.exitCode === null) {
          const initial = await run(windows());
          const sample = readWindows(initial).find((row) => row.pid === child.pid && row.windowId === windowId);
          if (sample?.title === title) return { initial, sample };
        }
        assert.fail("The test receiver must be visible.");
      };
      const { initial, sample } = await receiver();
      const { width, height } = sample.bounds;
      class TestDesktop extends ScreenAssistantDesktop {
        override front() {
          return super.front().pipe(
            Effect.map((target) => {
              assert.ok(
                target && target.pid === child.pid && target.windowId === windowId && target.title === title,
                "The test receiver lost focus.",
              );
              assert.deepEqual(target.bounds, sample.bounds);
              return target;
            }),
          );
        }
      }
      const desktop = new TestDesktop({
        driver,
        ...(backgroundKeys ? { frontmostApp: () => false } : {}),
        nativeButtons: () => driver.native,
        windows,
        permitted: () => child.exitCode === null && !child.killed,
        display: sample.bounds,
        target: { agentId: "screen-test", serverId: "local" },
        serverName: "Test",
        agentName: "Test",
        coveringWindows: () => new Set(),
        toDesktop: (rect) => rect,
      });
      const point = (x: number, y: number) => ({ x: (x * 1000) / width, y: (y * 1000) / height });
      const action = async (command: AssistantAction, event?: string) => {
        const target = await run(desktop.front());
        await run(desktop.perform(command, target));
        if (command.kind === "click" || command.kind === "scroll" || command.kind === "drag") {
          const session = runtime.computerUseSessions().find((item) => item.pointer?.tool === command.kind);
          assert.ok(session?.pointer);
          const point = pointerOnDesktop(session.pointer, initial);
          assert.ok(point);
          const agentId = desktop.cursorAgentId;
          assert.equal(session.agentId, agentId);
          const other = { ...session, agentId: "other" };
          const selection = {
            windows: initial,
            ownPid: process.pid,
            previous: new Map(),
            now: Date.now(),
            sessions: [session, other],
            assistantCursor: { agentId, onInk: false },
          };
          const mixed = chooseTargets(selection);
          const glide = mixed.find((item) => item.agentId === agentId);
          assert.equal(glide?.cursorOnly, true);
          assert.deepEqual(glide.pointer, point);
          assert.equal(glide.target.windowId, windowId);
          const normal = mixed.find((item) => item.agentId === other.agentId);
          assert.ok(normal && !normal.cursorOnly);
          assert.deepEqual(chooseTargets({ ...selection, assistantCursor: { agentId, onInk: true } }), [normal]);
          assert.deepEqual(chooseTargets({ ...selection, sessions: [{ ...session, pointer: null }, other] }), [normal]);
          report.cursorOnly ??= [];
          report.cursorOnly.push(command.kind);
          assert.deepEqual(driver.label(session.agentId), { name: "Test", color: null });
          const near = (value: { x: number; y: number }, goal: { x: number; y: number }) => {
            assert.ok(Math.abs(value.x - sample.bounds.x - (width * goal.x) / 1000) < 2);
            assert.ok(Math.abs(value.y - sample.bounds.y - (height * goal.y) / 1000) < 2);
          };
          if (command.kind === "drag") {
            assert.ok(point.dragFrom);
            near(point.dragFrom, command);
            near(point, { x: command.x2, y: command.y2 });
          } else near(point, command);
          report.cursor ??= [];
          report.cursor.push(command.kind);
        }
        if (event && !report.events.includes(event))
          await once(completed, event, { signal: AbortSignal.timeout(6000) });
      };
      try {
        if (searchFixture) {
          await samplePointer(async () => {
            const fixture = {
              desktop,
              input,
              commands: child.stdin,
              sampleImage,
              display: sample.bounds,
              allowPress: (allowed: boolean) => {
                driver.trackedReceiver = allowed ? { pid: sample.pid, windowId: sample.windowId } : null;
              },
            };
            if (preparedInput) {
              report.prepared = await testPreparedInput(fixture, {
                count: () => driver.trees,
                next: () => once(completed, "tree", { signal: AbortSignal.timeout(6000) }),
              });
            } else report.tracked = await testTrackedInput(fixture);
          });
          report.presses = driver.presses;
          assert.equal(driver.attempts, report.prepared?.presses ?? report.tracked?.timings.length);
          assert.equal(driver.presses, driver.attempts);
        } else if (form) {
          await samplePointer(async () => {
            report.form = await testForm({
              desktop,
              input,
              commands: child.stdin,
              sampleImage,
              display: sample.bounds,
              button: { x: buttonX, y: buttonY },
              field: { x: fieldX, y: fieldY },
              provider: haiku ? "claude" : "codex",
            });
          });
          assert.ok(report.form?.correct);
        } else if (localCommands) {
          const runLocal = async () => {
            report.local = await testLocal({
              desktop,
              navigationOnly,
              input,
              display: sample.bounds,
              cursor: { x: sample.bounds.x + padX, y: sample.bounds.y + padY },
              button: point(buttonX, buttonY),
            });
            report.presses = driver.presses;
            const singles = report.local.filter((row) => row.event === "click").length;
            const pairs = report.local.filter((row) => row.event === "buttons").length;
            assert.equal(report.presses, singles + pairs * 2);
          };
          if (navigationOnly) await samplePointer(runLocal);
          else await runLocal();
        } else if (queue) {
          report.batches = await testQueue({
            single,
            desktop,
            ...(compare
              ? {
                  selectNative: (enabled: boolean) => {
                    driver.native = enabled;
                  },
                }
              : {}),
            input,
            commands: child.stdin,
            sampleImage,
            width,
            height,
            display: sample.bounds,
          });
          report.presses = driver.presses;
          assert.ok(report.batches.every((row) => !row.rejected));
          assert.equal(report.presses, single ? 4 : compare ? 54 : 45);
        } else {
          const selected = process.argv.includes("--live-terra") ? await chooseButton() : point(buttonX, buttonY);
          assert.ok(
            Math.abs((selected.x * width) / 1000 - buttonX) < 70 &&
              Math.abs((selected.y * height) / 1000 - buttonY) < 13,
            "The suggestion missed the button.",
          );
          await samplePointer(async () => {
            await action({ kind: "click", ...selected }, "click");
            await action({ kind: "click", ...point(fieldX, fieldY) });
            await action({ kind: "type", text: "Sky" }, "text");
            await action({ kind: "key", name: "a" }, "key");
            await action({ kind: "scroll", ...point(padX, padY), direction: "down", amount: 2 }, "scroll");
            const end = point(padX + 75, padY - 30);
            await action({ kind: "drag", ...point(padX - 68, padY + 22), x2: end.x, y2: end.y }, "drag");
          });
          await action({ kind: "menu", path: ["Drawing", "Add mark"] }, "menu");
          await action({ kind: "frame", x: 0, y: 0, x2: 910, y2: 910 }, "frame");
        }
      } finally {
        await run(desktop.stop());
      }
      assert.equal(driver.active(), false);
      assert.equal(runtime.computerUseSessions().length, 0);
      report.passed = true;
    }
  } finally {
    clearTimeout(startup);
    child.stdin.end();
    if (child.exitCode === null) child.kill("SIGTERM");
    await exit;
    input.close();
  }
} finally {
  driver.dispose();
  await run(Effect.ignore(reads.close()));
  await run(Effect.ignore(runtime.stop()));
  rmSync(directory, { recursive: true, force: true });
  const filename = preparedInput
    ? "prepared-input.json"
    : trackedInput
      ? "tracked-input.json"
      : form
        ? haiku
          ? "form-haiku.json"
          : "form-terra.json"
        : canvasTest
          ? haiku
            ? "canvas-haiku.json"
            : process.argv.includes("--live-terra")
              ? "canvas-terra.json"
              : "canvas.json"
          : localCommands
            ? navigationOnly
              ? backgroundKeys
                ? "navigation-background.json"
                : "navigation.json"
              : "local.json"
            : queue
              ? haiku
                ? "queue-haiku.json"
                : process.argv.includes("--live-terra")
                  ? "queue-terra.json"
                  : "queue.json"
              : "report.json";
  const paired = single ? filename.replace("queue", "single") : filename;
  writeFileSync(join(output, compare ? `paired-${paired}` : filename), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`${JSON.stringify(report)}\n`);
}
