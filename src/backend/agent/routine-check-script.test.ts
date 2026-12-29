import { redactSecrets } from "@openbot/logging";
import { describe, expect, it } from "vitest";
import {
  boundCheckScriptOutput,
  describeCheckScriptFailure,
  isStoredRoutineCheckScriptResult,
  parseCheckScriptStdout,
  shouldStoreRoutineCheckScriptResult,
} from "./routine-check-script";

describe("parseCheckScriptStdout", () => {
  it("skips when the last non-empty line sets wakeAgent false, including before trailing Unicode whitespace", () => {
    expect(parseCheckScriptStdout("check.sh", 'log line\n{"wakeAgent": false}\n\n')).toEqual({ kind: "skip" });
    expect(parseCheckScriptStdout("check.sh", 'log line\n{"wakeAgent": false}\n\u00A0\n\uFEFF')).toEqual({
      kind: "skip",
    });
  });

  it("wakes with no output when stdout is empty or only a bare wakeAgent true line", () => {
    expect(parseCheckScriptStdout("check.sh", "  \n\r\n\u00A0")).toEqual({ kind: "wake", scriptName: "check.sh" });
    expect(parseCheckScriptStdout("check.sh", '{"wakeAgent": true}\n')).toEqual({
      kind: "wake",
      scriptName: "check.sh",
    });
  });

  it("strips a trailing bare wakeAgent true line while keeping earlier findings", () => {
    expect(parseCheckScriptStdout("check.sh", 'item A\nitem B\n{"wakeAgent": true}\n')).toEqual({
      kind: "wake",
      scriptName: "check.sh",
      output: "item A\nitem B",
    });
  });

  it("keeps structured JSON data when wakeAgent true includes extra fields", () => {
    expect(parseCheckScriptStdout("check.sh", '{"wakeAgent": true, "newItems": 3}\n')).toEqual({
      kind: "wake",
      scriptName: "check.sh",
      output: '{"wakeAgent": true, "newItems": 3}',
    });
  });

  it("preserves emails, large JSON, and 20+ JSONL rows while redacting secrets and PEM blocks across boundaries", () => {
    const email = "alice@example.com";
    const jsonl = Array.from({ length: 24 }, (_, i) => JSON.stringify({ id: i, author: email })).join("\n");
    const jsonlResult = parseCheckScriptStdout("mail.sh", jsonl);
    expect(jsonlResult.kind).toBe("wake");
    if (jsonlResult.kind === "wake") {
      expect(jsonlResult.output).toContain(email);
      expect(jsonlResult.output).toContain('"id":23');
      expect(jsonlResult.output).not.toContain("[redacted-email]");
      expect(jsonlResult.output).not.toContain("[redacted-unscanned]");
    }

    const largeJson = JSON.stringify({
      summary: "ok",
      items: Array.from({ length: 120 }, (_, i) => ({ index: i, note: `entry-${i}-${"x".repeat(60)}` })),
    });
    const largeBounded = boundCheckScriptOutput(largeJson, 4_000, redactSecrets);
    expect(largeBounded?.truncated).toBe(true);
    expect(largeBounded?.output).toContain('"summary":"ok"');
    expect(largeBounded?.output).not.toContain("[redacted-unscanned]");

    const pemBody = Array.from(
      { length: 28 },
      (_, i) => `MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSj${String(i).padStart(2, "0")}==`,
    ).join("\n");
    const pemKey = `-----BEGIN PRIVATE KEY-----\n${pemBody}\n-----END PRIVATE KEY-----`;
    const withPem = `${"a".repeat(300)}\n${pemKey}\n${"z".repeat(300)}`;
    const pemBounded = boundCheckScriptOutput(withPem, 400, redactSecrets);
    expect(pemBounded).not.toBeNull();
    expect(pemBounded?.output).not.toContain("MIIEvQIBADANBgkqhkiG9w0BAQEFAASCBKcwggSj");
    expect(pemBounded?.output).not.toContain("BEGIN PRIVATE KEY");
  });

  it("describes common script execution failures clearly", () => {
    expect(
      describeCheckScriptFailure(Object.assign(new Error("buf"), { code: "ERR_CHILD_PROCESS_STDIO_MAXBUFFER" })),
    ).toBe("output exceeded 64 KB");
    expect(
      describeCheckScriptFailure(Object.assign(new Error("to"), { killed: true, signal: "SIGTERM" as const })),
    ).toBe("timed out after 60s");
    expect(describeCheckScriptFailure(Object.assign(new Error("perm"), { code: "EACCES" }))).toBe(
      "permission denied (make the script executable)",
    );
    expect(describeCheckScriptFailure(Object.assign(new Error("missing"), { code: "ENOENT" }))).toBe(
      "command or interpreter not found",
    );
    expect(describeCheckScriptFailure(Object.assign(new Error("exit"), { code: 7 }))).toBe("exited with code 7");
    expect(describeCheckScriptFailure(Object.assign(new Error("sig"), { signal: "SIGKILL" as const }))).toBe(
      "stopped by signal SIGKILL",
    );
  });

  it("validates stored check script results", () => {
    const wakeEmpty = { kind: "wake", scriptName: "a.sh" } as const;
    const wakeData = { kind: "wake", scriptName: "a.sh", output: "ok" } as const;
    const failed = { kind: "failed", scriptName: "a.sh", reason: "exited with code 1" } as const;
    expect(shouldStoreRoutineCheckScriptResult({ kind: "skip" })).toBe(false);
    expect(shouldStoreRoutineCheckScriptResult(wakeEmpty)).toBe(false);
    expect(shouldStoreRoutineCheckScriptResult(wakeData)).toBe(true);
    expect(shouldStoreRoutineCheckScriptResult(failed)).toBe(true);
    expect(isStoredRoutineCheckScriptResult(wakeData)).toBe(true);
    expect(isStoredRoutineCheckScriptResult(failed)).toBe(true);
    expect(isStoredRoutineCheckScriptResult({ kind: "skip" })).toBe(false);
  });
});
