import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdir, mkdtemp, readFile, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { Effect } from "effect";
import { unzipSync } from "fflate";
import { fsPromisesWithoutAsarArchives } from "../src/backend/fs-without-asar-archives";
import { emptyInstanceTransferService } from "./instance-transfer-e2e-fixture";

const NAME = "instance-transfer-asar-e2e";

// ASAR uses a size pickle, a padded JSON header pickle, and the packed file bytes.
function asarFixture(contents: Uint8Array): Buffer {
  const json = Buffer.from(JSON.stringify({ files: { "packed.txt": { size: contents.length, offset: "0" } } }));
  const padded = Math.ceil(json.length / 4) * 4;
  const header = Buffer.alloc(16 + padded);
  header.writeUInt32LE(4, 0);
  header.writeUInt32LE(8 + padded, 4);
  header.writeUInt32LE(4 + padded, 8);
  header.writeUInt32LE(json.length, 12);
  json.copy(header, 16);
  return Buffer.concat([header, contents]);
}

async function run(): Promise<void> {
  const root = await mkdtemp(join(tmpdir(), "openbot-transfer-asar-"));
  try {
    const shared = join(root, "shared");
    await mkdir(shared);
    const contents = Buffer.from("packed content");
    // Cover both the ZIP writer's whole-file and streaming paths.
    const small = asarFixture(contents);
    const large = asarFixture(randomBytes(2 * 1024 * 1024));
    const app = join(shared, "app.asar");
    await fsPromisesWithoutAsarArchives.writeFile(app, small);
    await fsPromisesWithoutAsarArchives.writeFile(join(shared, "large.asar"), large);
    await writeFile(join(shared, "ordinary.txt"), "ordinary content");
    // Ensure this is a real ASAR recognized by Electron, rather than an arbitrary file extension.
    assert.deepEqual(await readFile(join(app, "packed.txt")), contents);
    if (process.platform !== "win32") {
      await writeFile(join(root, "outside.txt"), "outside shared");
      await symlink(join(root, "outside.txt"), join(shared, "linked.txt"));
    }

    const service = emptyInstanceTransferService(join(root, "uploads"));
    const path = join(root, "export.zip");
    const exported = await Effect.runPromise(
      service.exportTo(path, { agentIds: [], includeFiles: true, includeSettings: false }),
    );
    assert.ok(exported.saved);
    assert.deepEqual(exported.warnings, []);
    const archive = unzipSync(await readFile(path));
    assert.deepEqual(
      Object.keys(archive)
        .filter((name) => name.startsWith("shared/"))
        .sort(),
      ["shared/app.asar", "shared/large.asar", "shared/ordinary.txt"],
    );
    const smallEntry = archive["shared/app.asar"];
    const largeEntry = archive["shared/large.asar"];
    const ordinaryEntry = archive["shared/ordinary.txt"];
    assert.ok(smallEntry && largeEntry && ordinaryEntry);
    assert.deepEqual(Buffer.from(smallEntry), small);
    assert.deepEqual(Buffer.from(largeEntry), large);
    assert.equal(Buffer.from(ordinaryEntry).toString(), "ordinary content");
    process.stdout.write("ASAR export passed in Electron: exact bytes, both writer paths, physical entries only.\n");
  } finally {
    await fsPromisesWithoutAsarArchives.rm(root, { recursive: true, force: true });
  }
}

async function runInElectron(): Promise<void> {
  const root = resolve(import.meta.dirname, "..");
  const out = join(root, ".openbot-build", NAME);
  const built = await Bun.build({
    entrypoints: [import.meta.path],
    outdir: out,
    target: "node",
    format: "esm",
    naming: "[name].mjs",
    external: ["electron", "original-fs"],
  });
  if (!built.success) throw new Error(built.logs.map(String).join("\n"));
  const electronRoot = join(root, "node_modules", "electron");
  const electron = join(electronRoot, "dist", (await readFile(join(electronRoot, "path.txt"), "utf8")).trim());
  const result = spawnSync(electron, [join(out, `${NAME}.mjs`)], {
    env: { ...process.env, ELECTRON_RUN_AS_NODE: "1" },
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}

if (process.versions.electron) await run();
else await runInElectron();
