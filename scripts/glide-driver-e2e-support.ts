import { join, resolve } from "node:path";
import type { RemoteComputerUse } from "../src/main/client-computer-use";
import { CuaDriverRuntime } from "../src/main/cua-driver-runtime";

export const PINNED_DRIVER = resolve(
  import.meta.dirname,
  `../build/cua-driver/${process.platform}/${process.arch}/cua-driver`,
);

export function testDriverRuntime(options: { executable: string; directory: string; hostBundleId: string }) {
  return new CuaDriverRuntime({
    executable: options.executable,
    endpoint: { kind: "unix-socket", directory: join(options.directory, "e") },
    stateDirectory: join(options.directory, "home"),
    platform: process.platform,
    supported: true,
    drawsCursor: false,
    hostBundleId: options.hostBundleId,
  });
}

export function testDriverOptions(runtime: CuaDriverRuntime): ConstructorParameters<typeof RemoteComputerUse>[0] {
  return {
    listAddress: () => runtime.tapAddress(),
    addressFor: (id) => runtime.mcpServerConfig(id)?.args.at(-1) ?? null,
    turnStarted: (id, thread) => runtime.agentTurnStarted(id, thread),
    turnEnded: (id, thread) => runtime.agentTurnEnded(id, thread),
    stopAgent: (id) => runtime.stopAgentComputerUse(id),
    releaseAgent: (id) => runtime.releaseComputerUseAgent(id),
    encodeImage: () => null,
  };
}

export const pause = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

export function median(values: number[]): number | null {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[middle] ?? 0)
    : Math.round(((sorted[middle - 1] ?? 0) + (sorted[middle] ?? 0)) / 2);
}

export function message(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}
