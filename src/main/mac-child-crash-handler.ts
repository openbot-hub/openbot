import { ChildProcess, type SpawnOptions } from "node:child_process";
import { createRequire } from "node:module";
import { createOpenBotLogger, toLogValue } from "@openbot/logging";
import type * as Koffi from "koffi";

const logger = createOpenBotLogger("mac-child-crash-handler");
const requireModule = createRequire(import.meta.url);
const EXC_MASK_CRASH = 1 << 10;
const EXC_MASK_RESOURCE = 1 << 11;
const CRASHPAD_MASK = EXC_MASK_CRASH | EXC_MASK_RESOURCE;
const MAX_HANDLERS = 32;
const NO_PORT = 0;
const EXCEPTION_DEFAULT = 1;
const NO_FLAVOR = 0;

interface CrashHandlerSwitch {
  useSystemHandler: () => void;
  useOpenBotHandler: () => void;
}

interface ChildProcessStart {
  kill: ChildProcess["kill"];
  spawn?: (this: ChildProcess, options: SpawnOptions) => number;
}

let handlerSwitch: CrashHandlerSwitch | null = null;

export function withSystemCrashHandler<Started>(start: () => Started): Started {
  const active = handlerSwitch;
  if (!active || !changeHandler(active.useSystemHandler)) return start();
  try {
    return start();
  } finally {
    changeHandler(active.useOpenBotHandler);
  }
}

export function keepChildCrashesOutOfOpenBot(): void {
  if (process.platform !== "darwin" || handlerSwitch) return;
  try {
    const children: ChildProcessStart = ChildProcess.prototype;
    const { spawn } = children;
    if (!spawn) throw new Error("Node has no child process start to extend.");
    handlerSwitch = crashHandlerSwitch();
    if (!handlerSwitch) return;
    children.spawn = function (options) {
      return withSystemCrashHandler(() => spawn.call(this, options));
    };
  } catch (error) {
    stopChanging(error);
  }
}

function changeHandler(change: () => void): boolean {
  try {
    change();
    return true;
  } catch (error) {
    stopChanging(error);
    return false;
  }
}

function stopChanging(error: unknown): void {
  handlerSwitch = null;
  logger.warn("Could not give started programs the crash handler of macOS.", toLogValue(error));
}

function crashHandlerSwitch(): CrashHandlerSwitch | null {
  const koffi: typeof Koffi = requireModule("koffi");
  const system = koffi.load("/usr/lib/libSystem.B.dylib");
  const getPorts = system.func(
    "int task_get_exception_ports(uint32_t task, uint32_t mask, _Out_ uint32_t *masks, _Inout_ uint32_t *count, _Out_ uint32_t *ports, _Out_ int32_t *behaviors, _Out_ int32_t *flavors)",
  );
  const setPorts = system.func(
    "int task_set_exception_ports(uint32_t task, uint32_t mask, uint32_t port, int32_t behavior, int32_t flavor)",
  );
  const task: number = koffi.decode(system.symbol("mach_task_self_"), "uint32_t");
  const masks = new Uint32Array(MAX_HANDLERS);
  const ports = new Uint32Array(MAX_HANDLERS);
  const behaviors = new Int32Array(MAX_HANDLERS);
  const flavors = new Int32Array(MAX_HANDLERS);
  const count = new Uint32Array([MAX_HANDLERS]);
  requireSuccess(getPorts(task, CRASHPAD_MASK, masks, count, ports, behaviors, flavors));
  const openBotHandlers = Array.from(masks.subarray(0, count[0]), (mask, index) => ({
    mask,
    port: ports[index] ?? NO_PORT,
    behavior: behaviors[index] ?? EXCEPTION_DEFAULT,
    flavor: flavors[index] ?? NO_FLAVOR,
  })).filter(({ port }) => port !== NO_PORT);
  if (openBotHandlers.length === 0) return null;
  return {
    useSystemHandler: () => requireSuccess(setPorts(task, CRASHPAD_MASK, NO_PORT, EXCEPTION_DEFAULT, NO_FLAVOR)),
    useOpenBotHandler: () => {
      for (const { mask, port, behavior, flavor } of openBotHandlers)
        requireSuccess(setPorts(task, mask, port, behavior, flavor));
    },
  };
}

function requireSuccess(status: number): void {
  if (status !== 0) throw new Error(`Changing the crash handler failed with code ${status}.`);
}
