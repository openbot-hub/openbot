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

export interface VolumeFreeSpaceOptions {
  platform?: NodeJS.Platform;
  command?: string;
}

export type VolumeFreeSpaceReader = (path: string) => Effect.Effect<number | null>;

function runImportantUsageScript(command: string, path: string): Effect.Effect<string, Error> {
  return Effect.callback<string, Error>((resume) => {
    const child = execFile(
      command,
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

export function volumeFreeSpaceReader(options: VolumeFreeSpaceOptions = {}): VolumeFreeSpaceReader {
  if ((options.platform ?? process.platform) !== "darwin") return () => Effect.succeed(null);
  const command = options.command ?? MACOS_SCRIPT_COMMAND;
  const cache = new Map<string, { at: number; bytes: number | null }>();
  return Effect.fn("VolumeFreeSpace.importantUsage")(function* (path: string) {
    const now = Date.now();
    const cached = cache.get(path);
    if (cached && now - cached.at < CACHE_MS) return cached.bytes;
    const bytes = yield* runImportantUsageScript(command, path).pipe(
      Effect.map(byteCount),
      Effect.catch(() => Effect.succeed(null)),
    );
    if (cache.size >= CACHE_LIMIT) cache.clear();
    cache.set(path, { at: now, bytes });
    return bytes;
  });
}

export function availableBytes(rawFreeBytes: number, totalBytes: number, importantBytes: number | null): number {
  if (importantBytes === null) return rawFreeBytes;
  return Math.min(totalBytes, Math.max(rawFreeBytes, importantBytes));
}

export const readVolumeFreeSpace: VolumeFreeSpaceReader = volumeFreeSpaceReader();
