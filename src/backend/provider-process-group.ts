import { type ChildProcess, execFile, spawn, spawnSync } from "node:child_process";
import { accessSync, closeSync, constants, openSync, readSync, statSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { delimiter, join, resolve } from "node:path";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect, Schema } from "effect";
import { causeHelpers } from "./effect-boundary";
import { limitProcessOutputDrain, type RunningProcess } from "./process-launch";

export const PROVIDER_PROCESS_GROUP = process.platform !== "win32";

const GROUP_KILL_GRACE_MS = 2_000;

export const AGENT_PROCESS_VARIABLE = "OPENBOT_AGENT_PROCESS";

const AGENT_COMMAND_ENTRY = new RegExp(`(?:^|[\\0 ])(?:${AGENT_PROCESS_VARIABLE}|CODEX_THREAD_ID)=`, "u");
const INHERITED_ENTRY = /(?:^|[\0 ])HOME=/u;
const READ_LIMIT_MS = 2_000;
const READ_MAX_BUFFER = 32 * 1024 * 1024;
const STOP_CHECK_INTERVAL_MS = 50;

const PARENT_DEATH_LAUNCHERS = ["/usr/bin/setpriv", "/bin/setpriv"];
const PARENT_DEATH_SIGNAL_ARGS = ["--pdeathsig", "TERM", "--"];
const LAUNCHER_PROBE_TIMEOUT_MS = 2_000;
const DEFAULT_EXEC_PATH = "/usr/bin:/bin";
const HEADER_BYTES = 256;
const ELF_MAGIC_BYTE = 0x7f;

let parentDeathLauncher: string | null | undefined;

function isExecutableFile(path: string): boolean {
  try {
    accessSync(path, constants.X_OK);
    return statSync(path).isFile();
  } catch {
    return false;
  }
}

function probeParentDeathLauncher(): string | null | undefined {
  const launcher = PARENT_DEATH_LAUNCHERS.find(isExecutableFile);
  if (launcher === undefined) return null;
  const probe = spawnSync(launcher, [...PARENT_DEATH_SIGNAL_ARGS, "/bin/sh", "-c", ":"], {
    stdio: "ignore",
    timeout: LAUNCHER_PROBE_TIMEOUT_MS,
  });
  if (probe.status === null) return undefined;
  return probe.status === 0 ? launcher : null;
}

function findParentDeathLauncher(): string | null {
  if (process.platform !== "linux") return null;
  if (parentDeathLauncher === undefined) parentDeathLauncher = probeParentDeathLauncher();
  return parentDeathLauncher ?? null;
}

function executablePath(command: string, cwd: string, env: NodeJS.ProcessEnv | undefined): string | null {
  if (command.includes("/")) {
    const path = resolve(cwd, command);
    return isExecutableFile(path) ? path : null;
  }
  const searchPath = (env ?? process.env).PATH ?? DEFAULT_EXEC_PATH;
  for (const directory of searchPath.split(delimiter)) {
    if (directory === "") continue;
    const path = join(resolve(cwd, directory), command);
    if (isExecutableFile(path)) return path;
  }
  return null;
}

function readHeader(path: string): string {
  let descriptor: number | undefined;
  try {
    descriptor = openSync(path, "r");
    const buffer = Buffer.alloc(HEADER_BYTES);
    return buffer.toString("latin1", 0, readSync(descriptor, buffer, 0, HEADER_BYTES, 0));
  } catch {
    return "";
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function execsDirectly(path: string): boolean {
  const header = readHeader(path);
  if (header.charCodeAt(0) === ELF_MAGIC_BYTE && header.startsWith("ELF", 1)) return true;
  if (!header.startsWith("#!")) return false;
  const interpreter = header.slice(2).split("\n")[0]?.trim().split(/\s+/)[0] ?? "";
  return interpreter.startsWith("/") && isExecutableFile(interpreter);
}

export function withParentDeathSignal(
  command: string,
  args: readonly string[],
  options: { cwd?: string | undefined; env?: NodeJS.ProcessEnv | undefined },
): { command: string; args: string[] } {
  const launcher = findParentDeathLauncher();
  const path = launcher === null ? null : executablePath(command, options.cwd ?? process.cwd(), options.env);
  if (launcher === null || path === null || !execsDirectly(path)) return { command, args: [...args] };
  return { command: launcher, args: [...PARENT_DEATH_SIGNAL_ARGS, command, ...args] };
}

class ProcessGroupFailure extends Schema.TaggedError<ProcessGroupFailure>()("ProcessGroupFailure", {
  cause: Schema.Defect(),
}) {}

const { io } = causeHelpers(ProcessGroupFailure);
const logger = createOpenBotLogger("provider-process-group");

export interface ProcessIdentity {
  readonly pid: number;
  readonly startedAt: number;
}

interface ProcessRow extends ProcessIdentity {
  readonly ppid: number;
  readonly pgid: number;
}

type Owner = "helper" | "agent-command" | "unknown";

export function readPs(
  args: readonly string[],
  timeout: number = READ_LIMIT_MS,
): Effect.Effect<string, ProcessGroupFailure> {
  return io(
    (signal) =>
      new Promise<string>((resolve, reject) => {
        execFile(
          "ps",
          args,
          { encoding: "utf8", env: { ...process.env, LC_ALL: "C" }, maxBuffer: READ_MAX_BUFFER, timeout, signal },
          (error, stdout) => (error ? reject(error) : resolve(stdout)),
        );
      }),
  );
}

const readProcessTable = readPs(["-A", "-o", "pid=,ppid=,pgid=,lstart="]).pipe(
  Effect.map((text) =>
    text.split("\n").flatMap((line): ProcessRow[] => {
      const match = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(\S.*?)\s*$/u.exec(line);
      const startedAt = Date.parse(match?.[4] ?? "");
      if (!match || Number.isNaN(startedAt)) return [];
      return [{ pid: Number(match[1]), ppid: Number(match[2]), pgid: Number(match[3]), startedAt }];
    }),
  ),
);

function commandLines(text: string): Map<number, string> {
  const lines = new Map<number, string>();
  for (const line of text.split("\n")) {
    const match = /^\s*(\d+)\s(.*)$/u.exec(line);
    if (match) lines.set(Number(match[1]), match[2] ?? "");
  }
  return lines;
}

const readEnvironments = Effect.fn("ProviderProcessGroup.environments")(function* (pids: readonly number[]) {
  const environments = new Map<number, string>();
  if (process.platform === "linux") {
    yield* Effect.forEach(
      pids,
      (pid) =>
        io(() => readFile(`/proc/${pid}/environ`, "latin1")).pipe(
          Effect.map((environment) => environments.set(pid, environment)),
          Effect.ignore,
        ),
      { concurrency: 16, discard: true },
    );
    return environments;
  }
  const selection = ["-o", "pid=,command=", "-p", pids.join(",")];
  const [plain, extended] = yield* Effect.all([readPs(["-ww", ...selection]), readPs(["-ww", "-E", ...selection])], {
    concurrency: 2,
  });
  const commands = commandLines(plain);
  for (const [pid, line] of commandLines(extended)) {
    const command = commands.get(pid);
    if (command !== undefined && line.startsWith(command)) environments.set(pid, line.slice(command.length));
  }
  return environments;
});

function ownerOf(environment: string | undefined, parent: Owner): Owner {
  if (parent === "agent-command") return parent;
  if (environment === undefined) return parent;
  if (AGENT_COMMAND_ENTRY.test(environment)) return "agent-command";
  return INHERITED_ENTRY.test(environment) ? "helper" : parent;
}

const findProviderHelpers = Effect.fn("ProviderProcessGroup.findHelpers")(function* (group: number) {
  const rows = yield* readProcessTable;
  const children = new Map<number, ProcessRow[]>();
  for (const row of rows) {
    const siblings = children.get(row.ppid);
    if (siblings) siblings.push(row);
    else children.set(row.ppid, [row]);
  }
  const seen = new Set(rows.filter((row) => row.pgid === group).map((row) => row.pid));
  const descendants: ProcessRow[] = [];
  for (const pid of seen) {
    for (const child of children.get(pid) ?? []) {
      if (seen.has(child.pid)) continue;
      seen.add(child.pid);
      descendants.push(child);
    }
  }
  if (descendants.length === 0) return [];
  const environments = yield* readEnvironments(descendants.map((row) => row.pid));
  const owners = new Map<number, Owner>();
  return descendants.filter((row) => {
    const owner = ownerOf(environments.get(row.pid), owners.get(row.ppid) ?? "unknown");
    owners.set(row.pid, owner);
    return owner === "helper";
  });
});

export const readProviderHelpers = (group: number): Effect.Effect<readonly ProcessIdentity[]> =>
  findProviderHelpers(group).pipe(
    Effect.timeout(READ_LIMIT_MS),
    Effect.catch((error) =>
      Effect.sync(() => {
        logger.warn("The helpers of a provider could not be read before its forced stop.", { error });
        return [];
      }),
    ),
  );

const stillRunning = Effect.fn("ProviderProcessGroup.stillRunning")(function* (processes: readonly ProcessIdentity[]) {
  const current = new Map((yield* readProcessTable).map((row) => [row.pid, row.startedAt]));
  return processes.filter(({ pid, startedAt }) => current.get(pid) === startedAt);
});

function signalProcess(pid: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(pid, signal);
    return true;
  } catch {
    return false;
  }
}

export const stopProcesses = Effect.fn("ProviderProcessGroup.stopProcesses")(function* (
  processes: readonly ProcessIdentity[],
  graceMs: number,
) {
  const running = yield* stillRunning(processes);
  for (const { pid } of running) signalProcess(pid, "SIGTERM");
  for (let waited = 0; waited < graceMs; waited += STOP_CHECK_INTERVAL_MS) {
    if (!running.some(({ pid }) => signalProcess(pid, 0))) return running.length;
    yield* Effect.sleep(STOP_CHECK_INTERVAL_MS);
  }
  for (const { pid } of yield* stillRunning(running)) signalProcess(pid, "SIGKILL");
  return running.length;
});

export const stopProviderHelpers = (helpers: readonly ProcessIdentity[]): Effect.Effect<void> =>
  helpers.length === 0
    ? Effect.void
    : stopProcesses(helpers, GROUP_KILL_GRACE_MS).pipe(
        Effect.flatMap((count) =>
          Effect.sync(() => logger.info("Stopped the helpers of a provider that was ended by force.", { count })).pipe(
            Effect.when(Effect.succeed(count > 0)),
          ),
        ),
        Effect.asVoid,
        Effect.catch((error) =>
          Effect.sync(() => logger.warn("The helpers of a provider could not be stopped.", { error })),
        ),
      );

function signalProcessGroup(leader: number, signal: NodeJS.Signals | 0): boolean {
  try {
    process.kill(-leader, signal);
    return true;
  } catch {
    return false;
  }
}

const processGroupLeaders = new WeakSet<RunningProcess>();

export function isProcessGroupLeader(child: RunningProcess): boolean {
  return processGroupLeaders.has(child);
}

const helperOwners = new WeakSet<RunningProcess>();

export function ownsHelpers(child: RunningProcess): boolean {
  return helperOwners.has(child);
}

export function endProcessGroupOnExit(child: ChildProcess, { endsHelpers = false } = {}): void {
  const leader = child.pid;
  if (!PROVIDER_PROCESS_GROUP || leader === undefined) return;
  processGroupLeaders.add(child);
  if (endsHelpers) helperOwners.add(child);
  const forget = endGroupOnQuit(leader);
  child.once("exit", () => {
    if (!signalProcessGroup(leader, "SIGTERM")) {
      forget();
      return;
    }
    setTimeout(() => {
      if (endsHelpers && signalProcessGroup(leader, 0)) {
        Effect.runFork(endGroupAndHelpers(leader).pipe(Effect.ensuring(Effect.sync(forget))));
        return;
      }
      signalProcessGroup(leader, "SIGKILL");
      forget();
    }, GROUP_KILL_GRACE_MS).unref();
  });
}

const endGroupAndHelpers = Effect.fn("ProviderProcessGroup.endWithHelpers")(function* (leader: number) {
  const helpers = yield* readProviderHelpers(leader);
  signalProcessGroup(leader, "SIGKILL");
  yield* stopProviderHelpers(helpers);
});

const groupsToEndOnQuit = new Set<number>();

function endGroupsOnQuit(): void {
  for (const leader of groupsToEndOnQuit) signalProcessGroup(leader, "SIGKILL");
}

function endGroupOnQuit(leader: number): () => void {
  if (groupsToEndOnQuit.size === 0) process.once("exit", endGroupsOnQuit);
  groupsToEndOnQuit.add(leader);
  return () => {
    if (!groupsToEndOnQuit.delete(leader) || groupsToEndOnQuit.size > 0) return;
    process.off("exit", endGroupsOnQuit);
  };
}

type GroupReadFailure = Error & {
  code?: string | number | null;
  killed?: boolean;
  signal?: NodeJS.Signals | null;
  stderr?: string;
};

const STDERR_KEPT_BYTES = 4096;

export function readProcessGroupOutput(
  file: string,
  args: readonly string[],
  options: { env: NodeJS.ProcessEnv; timeout: number; maxBuffer: number; signal: AbortSignal; cwd?: string },
): Promise<{ stdout: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(file, [...args], {
      env: options.env,
      detached: true,
      ...(options.cwd === undefined ? {} : { cwd: options.cwd }),
    });
    const leader = child.pid;
    limitProcessOutputDrain(child);
    if (leader === undefined) {
      child.once("error", reject);
      return;
    }
    const forget = endGroupOnQuit(leader);
    const chunks: Buffer[] = [];
    const errorChunks: Buffer[] = [];
    let errorSize = 0;
    let size = 0;
    let failure: GroupReadFailure | null = null;
    let ending = false;
    let settled = false;
    const endGroup = () => {
      if (ending) return;
      ending = true;
      if (!signalProcessGroup(leader, "SIGTERM")) return forget();
      setTimeout(() => {
        signalProcessGroup(leader, "SIGKILL");
        forget();
      }, GROUP_KILL_GRACE_MS).unref();
    };
    const stop = (error: GroupReadFailure) => {
      failure ??= error;
      child.stdout.destroy();
      child.stderr.destroy();
      endGroup();
    };
    const timer = setTimeout(
      () => stop(Object.assign(new Error(`Command timed out: ${file}`), { killed: true, signal: "SIGTERM" as const })),
      options.timeout,
    );
    const abort = () => stop(Object.assign(new Error("The operation was aborted"), { name: "AbortError" }));
    const settle = (error: GroupReadFailure | null) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      options.signal.removeEventListener("abort", abort);
      if (error) reject(error);
      else resolve({ stdout: Buffer.concat(chunks).toString("utf8") });
    };
    if (options.signal.aborted) abort();
    else options.signal.addEventListener("abort", abort, { once: true });
    child.stdout.on("data", (chunk: Buffer) => {
      size += chunk.length;
      if (size <= options.maxBuffer) chunks.push(chunk);
      else stop(Object.assign(new RangeError("stdout maxBuffer length exceeded"), { killed: true }));
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (errorSize >= STDERR_KEPT_BYTES) return;
      errorChunks.push(chunk.subarray(0, STDERR_KEPT_BYTES - errorSize));
      errorSize += chunk.length;
    });
    child.once("exit", endGroup);
    child.once("error", (error) => {
      stop(error);
      settle(error);
    });
    child.once("close", (code, signal) => {
      if (failure) return settle(failure);
      if (code === 0) return settle(null);
      settle(
        Object.assign(new Error(`Command failed: ${file}`), {
          code,
          signal,
          killed: false,
          stderr: Buffer.concat(errorChunks).toString("utf8"),
        }),
      );
    });
  });
}
