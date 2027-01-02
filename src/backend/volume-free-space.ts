import { execFile } from "node:child_process";
import { Effect } from "effect";

const MACOS_SCRIPT_COMMAND = "/usr/bin/osascript";
const READ_TIMEOUT_MS = 5_000;
const CACHE_MS = 60_000;
const CACHE_LIMIT = 32;

const IMPORTANT_USAGE_SCRIPT = [
  'ObjC.import("Foundation");',
  "function run(argv) {",
  "  const value = Ref();",
  "  const error = Ref();",
  "  if (!$.NSURL.fileURLWithPath(argv[0]).getResourceValueForKeyError(value, $.NSURLVolumeAvailableCapacityForImportantUsageKey, error)) return '';",
  "  return String(value[0].js);",
  "}",
].join("\n");

const purgeableBytesByPath = new Map<string, { at: number; bytes: number | null }>();

function runImportantUsageScript(path: string): Effect.Effect<string, Error> {
  return Effect.callback<string, Error>((resume) => {
    const child = execFile(
      MACOS_SCRIPT_COMMAND,
      ["-l", "JavaScript", "-e", IMPORTANT_USAGE_SCRIPT, path],
      { encoding: "utf8", timeout: READ_TIMEOUT_MS, maxBuffer: 4096 },
      (error, stdout) => resume(error ? Effect.fail(error) : Effect.succeed(stdout)),
    );
    return Effect.sync(() => {
      child.kill();
    });
  });
}

function byteCount(output: string): number | null {
  const text = output.trim();
  if (!/^\d+$/u.test(text)) return null;
  const bytes = Number(text);
  return Number.isSafeInteger(bytes) ? bytes : null;
}

export const readPurgeableBytes = Effect.fn("VolumeFreeSpace.purgeable")(function* (
  path: string,
  rawFreeBytes: number,
) {
  if (process.platform !== "darwin") return null;
  const now = Date.now();
  const cached = purgeableBytesByPath.get(path);
  if (cached && now - cached.at < CACHE_MS) return cached.bytes;
  const importantBytes = yield* runImportantUsageScript(path).pipe(
    Effect.map(byteCount),
    Effect.catch(() => Effect.succeed(null)),
  );
  const bytes = importantBytes === null ? null : Math.max(0, importantBytes - rawFreeBytes);
  if (purgeableBytesByPath.size >= CACHE_LIMIT) purgeableBytesByPath.clear();
  purgeableBytesByPath.set(path, { at: now, bytes });
  return bytes;
});

export function availableBytes(rawFreeBytes: number, totalBytes: number, purgeableBytes: number | null): number {
  return Math.min(totalBytes, rawFreeBytes + (purgeableBytes ?? 0));
}
