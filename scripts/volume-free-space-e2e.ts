import assert from "node:assert/strict";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { availableBytes, volumeFreeSpaceReader } from "../src/backend/volume-free-space";

const OUT = resolve(import.meta.dirname, "../.openbot-build/volume-free-space-e2e");
const GB = 1024 ** 3;
const IMPORTANT_BYTES = 804 * GB;

const work = mkdtempSync(join(tmpdir(), "openbot-volume-free-space-"));
const calls = join(work, "calls.log");
const scriptFile = join(work, "script.js");
const fake = join(work, "osascript");
writeFileSync(
  fake,
  [
    "#!/bin/sh",
    `printf '%s %s %s %s\\n' "$1" "$2" "$3" "$5" >> '${calls}'`,
    `printf '%s' "$4" > '${scriptFile}'`,
    'case "$5" in',
    "  */fail) exit 1 ;;",
    "  */garbage) printf 'not a number' ;;",
    `  *) printf '${IMPORTANT_BYTES}\\n' ;;`,
    "esac",
  ].join("\n"),
);
chmodSync(fake, 0o755);

const callCount = () => {
  try {
    return readFileSync(calls, "utf8").trim().split("\n").filter(Boolean).length;
  } catch {
    return 0;
  }
};

try {
  const linux = volumeFreeSpaceReader({ platform: "linux", command: fake });
  assert.equal(await Effect.runPromise(linux("/Users/me")), null, "Linux keeps the statfs value.");
  assert.equal(callCount(), 0, "Linux does not run osascript.");

  const mac = volumeFreeSpaceReader({ platform: "darwin", command: fake });
  assert.equal(await Effect.runPromise(mac("/Users/me")), IMPORTANT_BYTES, "macOS reads the Finder value.");
  assert.equal(callCount(), 1);
  const firstCall = readFileSync(calls, "utf8");
  assert.ok(firstCall.startsWith("-l JavaScript -e /Users/me"), "The reading runs as JavaScript for Automation.");
  assert.ok(firstCall.trim().endsWith(" /Users/me"), "The path goes as an argument, not inside the script.");
  const script = readFileSync(scriptFile, "utf8");
  assert.ok(script.includes("NSURLVolumeAvailableCapacityForImportantUsageKey"));
  assert.doesNotThrow(() => new Function(script), "The script is valid JavaScript.");

  assert.equal(await Effect.runPromise(mac("/Users/me")), IMPORTANT_BYTES);
  assert.equal(callCount(), 1, "A second reading within a minute uses the cache.");

  assert.equal(await Effect.runPromise(mac("/Volumes/fail")), null, "A failed reading falls back to statfs.");
  assert.equal(await Effect.runPromise(mac("/Volumes/garbage")), null, "A bad reading falls back to statfs.");
  const missing = volumeFreeSpaceReader({ platform: "darwin", command: join(work, "missing") });
  assert.equal(await Effect.runPromise(missing("/Users/me")), null, "A missing osascript falls back to statfs.");

  const raw = 14.5 * GB;
  const total = 2_000 * GB;
  assert.equal(availableBytes(raw, total, IMPORTANT_BYTES), IMPORTANT_BYTES, "Purgeable space counts as free.");
  assert.equal(availableBytes(raw, total, null), raw, "No reading keeps the statfs value.");
  assert.equal(availableBytes(raw, total, GB), raw, "The value is never less than the statfs value.");
  assert.equal(availableBytes(raw, total, total * 2), total, "The value is never more than the disk.");

  const report = { passed: true, osascriptCalls: callCount(), importantBytes: IMPORTANT_BYTES };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  process.stdout.write(`passed: true, report: ${join(OUT, "report.json")}\n`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
