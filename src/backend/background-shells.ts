import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { Effect } from "effect";

const execFileAsync = promisify(execFile);
const PROCESS_LIST_TIMEOUT_MS = 5_000;
const PROCESS_LIST_MAX_BYTES = 16 * 1024 * 1024;

export const backgroundShells = Effect.fn("backgroundShells")(function* (
  agentPid: number | null,
): Effect.fn.Return<readonly number[] | null> {
  if (agentPid === null || process.platform === "win32") return null;
  return yield* Effect.tryPromise(() =>
    execFileAsync("ps", ["-A", "-o", "pid=,ppid=,pgid=,stat="], {
      timeout: PROCESS_LIST_TIMEOUT_MS,
      maxBuffer: PROCESS_LIST_MAX_BYTES,
    }),
  ).pipe(
    Effect.map(({ stdout }) => shellsStartedBy(agentPid, stdout)),
    Effect.orElseSucceed(() => null),
  );
});

function shellsStartedBy(agentPid: number, processTable: string): number[] {
  return processTable.split("\n").flatMap((line) => {
    const [pid, parent, group, state = "Z"] = line.trim().split(/\s+/u);
    const leadsOwnGroup = pid === group;
    return Number(parent) === agentPid && leadsOwnGroup && !state.startsWith("Z") ? [Number(pid)] : [];
  });
}
