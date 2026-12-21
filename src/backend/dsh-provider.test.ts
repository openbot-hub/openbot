import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agentProviderDescriptor } from "@openbot/contracts/agent-providers";
import { Effect } from "effect";
import { describe, expect, it } from "vitest";
import { parseDshVersion, resolveDshCli } from "./cli";
import { dshStatePaths } from "./process-confinement";

describe("DeepSeek Harness provider", () => {
  it("has a built-in provider descriptor", () => {
    const descriptor = agentProviderDescriptor("dsh");
    expect(descriptor.displayName).toBe("DeepSeek Harness");
    expect(descriptor.authKind).toBe("dsh");
    expect(descriptor.concurrentTurns).toBe(false);
    expect(descriptor.steer).toBe("reported");
  });

  it("reads the pre-release version of the CLI as its release version", () => {
    expect(parseDshVersion("0.3.0-rc.4\n")).toBe("0.3.0");
    expect(parseDshVersion("0.3.0\n")).toBe("0.3.0");
    expect(() => parseDshVersion("not a version")).toThrow("DeepSeek Harness");
  });

  it("keeps the DeepSeek credentials read-only in a confined process", () => {
    const paths = dshStatePaths({ DSH_HOME: "/tmp/dsh-provider-test" }, "/unused");
    expect(paths.writable).toEqual(["/tmp/dsh-provider-test"]);
    expect(paths.protected).toEqual(["/tmp/dsh-provider-test/.credentials.yaml"]);
  });

  it("resolves a dsh executable and reads its version", async () => {
    const folder = await mkdtemp(join(tmpdir(), "openbot-dsh-provider-"));
    try {
      const executable = join(folder, "dsh");
      await writeFile(executable, "#!/bin/sh\necho 0.3.0-rc.4\n", { mode: 0o755 });
      const cli = await Effect.runPromise(resolveDshCli({ systemCandidates: [executable] }));
      expect(cli.executable).toBe(executable);
      expect(cli.version).toBe("0.3.0");
    } finally {
      await rm(folder, { recursive: true, force: true });
    }
  });
});
