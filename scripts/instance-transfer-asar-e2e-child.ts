import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import patchedFs from "node:fs/promises";
import { dirname, join } from "node:path";
import { sourceText } from "@openbot/i18n/source";
import { Effect } from "effect";
import { runCauseEffect } from "../src/backend/effect-boundary";
import { fsPromisesWithoutAsarArchives } from "../src/backend/fs-without-asar-archives";
import { readArchiveEffect, writeImportedFilesEffect } from "../src/main/agent-archive";
import { emptyInstanceTransferService } from "./instance-transfer-e2e-fixture";

const { lstat, mkdir, readFile, writeFile } = fsPromisesWithoutAsarArchives;
const [root = "", packedAppPath = "", reportPath = ""] = process.argv.slice(2);
assert.ok(root && packedAppPath && reportPath);

const report: { checks: { name: string; passed: boolean }[]; passed: boolean; error?: string } = {
  checks: [],
  passed: false,
};

function pass(name: string, condition: boolean) {
  report.checks.push({ name, passed: condition });
}

const PACKED_APP = "Editor.app/Contents/Resources/app.asar";
const packedApp = await readFile(packedAppPath);
const files = new Map<string, Buffer>([
  ["note.txt", Buffer.from("A plain note.")],
  [PACKED_APP, packedApp],
  ["large.asar", Buffer.concat([packedApp, randomBytes(3 * 1024 * 1024)])],
  ["not-an-archive.asar", Buffer.from("Only the name ends in .asar.")],
  ["folder.asar/inside.txt", Buffer.from("A real folder with an .asar name.")],
]);

function transferIn(name: string) {
  const home = join(root, name);
  return { shared: join(home, "shared"), service: emptyInstanceTransferService(join(home, "uploads")) };
}

const sameFile = (folder: string, name: string, bytes: Uint8Array) =>
  readFile(join(folder, name)).then(
    (saved) => saved.equals(bytes),
    () => false,
  );

const isMissing = (path: string) =>
  lstat(path).then(
    () => false,
    (error) => error.code === "ENOENT",
  );

async function importInto(name: string, zip: string, prepare?: (shared: string) => Promise<void>) {
  const { shared, service } = transferIn(name);
  await mkdir(shared, { recursive: true });
  await prepare?.(shared);
  const preview = await runCauseEffect(service.stage(zip));
  const result = await runCauseEffect(
    service.apply({ token: preview.token, keys: [], includeSettings: false, includeServerPreferences: false }),
  );
  return { shared, warnings: result.warnings };
}

async function checkTransfer() {
  pass("Electron reads the packed app as a folder", (await patchedFs.lstat(packedAppPath)).isDirectory());

  const source = transferIn("source");
  for (const [name, bytes] of files) {
    await mkdir(dirname(join(source.shared, name)), { recursive: true });
    await writeFile(join(source.shared, name), bytes);
  }
  const zip = join(root, "export.zip");
  const exported = await Effect.runPromise(
    source.service
      .exportTo(zip, { agentIds: [], includeFiles: true, includeSettings: false, includeServerPreferences: true })
      .pipe(Effect.result),
  );
  pass("the export with .asar files finishes", exported._tag === "Success");
  if (exported._tag === "Failure") throw exported.failure.cause;

  const copied = await importInto("target", zip);
  for (const [name, bytes] of files) pass(`the import writes ${name}`, await sameFile(copied.shared, name, bytes));
  pass("the import has no warnings", copied.warnings.length === 0);

  const existing = Buffer.from("The file that was here before.");
  const kept = await importInto("kept", zip, (shared) => writeFile(join(shared, "large.asar"), existing));
  pass("the import keeps an .asar file that is already here", await sameFile(kept.shared, "large.asar", existing));
  pass(
    "the import reports only the kept file",
    kept.warnings.length === 1 && kept.warnings[0] === sourceText("error.import.transferSharedKept", { count: 1 }),
  );

  const archive = await runCauseEffect(
    readArchiveEffect(zip, { files: 100, expandedTooLarge: "too large", invalid: "invalid" }),
  );
  const entries = [...archive.entries.values()].flatMap((entry) =>
    entry.name.startsWith("shared/") ? [[entry.name.slice("shared/".length), entry] as const] : [],
  );
  const workspace = join(root, "workspace");
  const warnings: string[] = [];
  await runCauseEffect(writeImportedFilesEffect(workspace, archive, entries, "Editor", warnings));
  pass("agent files get the same .asar file", await sameFile(workspace, PACKED_APP, packedApp));
  pass("agent files have no warnings", warnings.length === 0);

  const damaged = await readFile(zip);
  const at = damaged.indexOf(files.get("large.asar")?.subarray(-1024) ?? "");
  assert.ok(at > 0);
  damaged[at] = (damaged[at] ?? 0) ^ 0xff;
  const damagedZip = join(root, "damaged.zip");
  await writeFile(damagedZip, damaged);
  const partial = await importInto("damaged", damagedZip);
  pass("a damaged .asar file is not left behind", await isMissing(join(partial.shared, "large.asar")));
  pass("the files beside a damaged file arrive", await sameFile(partial.shared, PACKED_APP, packedApp));
}

try {
  await checkTransfer();
} catch (error) {
  report.error = error instanceof Error ? error.message : String(error);
}
report.passed = !report.error && report.checks.every((check) => check.passed);
await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`);
process.exit(report.passed ? 0 : 1);
