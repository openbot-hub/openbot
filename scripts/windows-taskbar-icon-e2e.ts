import { randomUUID } from "node:crypto";
import { mkdir, mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { z } from "zod";
import { browserLauncher, sourceRevision } from "./browser-fixture";

const name = "windows-taskbar-icon";
const output = resolve(import.meta.dirname, `../.openbot-build/${name}-e2e`);
const reportPath = join(output, "report.json");
const runId = randomUUID();
const runner = browserLauncher({
  timeoutMs: 30_000,
  timeoutMessage: "The taskbar icon fixture timed out.",
  failure: (code, signal) => `The taskbar icon fixture failed (${code ?? signal}).`,
});
const work = await mkdtemp(join(tmpdir(), "openbot-taskbar-icon-"));
try {
  await mkdir(output, { recursive: true });
  await rm(reportPath, { force: true });
  const entry = await runner.entry(name, work);
  await runner.launch(entry, [
    `--fixture-root=${work}`,
    `--report-path=${reportPath}`,
    `--run-id=${runId}`,
    `--source-sha=${await sourceRevision()}`,
  ]);
  const report = z
    .object({ runId: z.literal(runId), status: z.literal("passed"), cases: z.array(z.string()).length(6) })
    .parse(JSON.parse(await readFile(reportPath, "utf8")));
  process.stdout.write(`${JSON.stringify({ ...report, reportPath }, null, 2)}\n`);
} finally {
  await rm(work, { recursive: true, force: true });
}
