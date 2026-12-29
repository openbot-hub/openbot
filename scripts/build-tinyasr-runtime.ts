import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync } from "node:fs";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createOpenBotLogger } from "@openbot/logging";
import { z } from "zod";

const logger = createOpenBotLogger("build-tinyasr-runtime");

const TARGETS = ["darwin-arm64", "darwin-x64", "win32-x64", "linux-x64", "linux-arm64"] as const;
export type TinyAsrTarget = (typeof TARGETS)[number];

const sha256Schema = z.string().regex(/^[0-9a-f]{64}$/u);
const releaseArtifactSchema = z.object({ asset: z.string().min(1), sha256: sha256Schema });
const lockSchema = z.object({
  schemaVersion: z.literal(1),
  recipeVersion: z.number().int().positive(),
  repository: z.url(),
  commit: z.string().regex(/^[0-9a-f]{40}$/u),
  license: z.literal("Apache-2.0"),
  licenseSha256: sha256Schema,
  libraries: z.object({
    "darwin-arm64": z.string().min(1),
    "darwin-x64": z.string().min(1),
    "win32-x64": z.string().min(1),
    "linux-x64": z.string().min(1),
    "linux-arm64": z.string().min(1),
  }),
  artifactRelease: z
    .object({
      repository: z.string().min(1),
      tag: z.string().min(1),
      inputDigest: sha256Schema,
    })
    .optional(),
  releaseArtifacts: z.partialRecord(z.enum(TARGETS), releaseArtifactSchema),
});

export type TinyAsrRuntimeLock = z.infer<typeof lockSchema>;

export function isTinyAsrTarget(value: string): value is TinyAsrTarget {
  return TARGETS.some((target) => target === value);
}

export async function loadTinyAsrRuntimeLock(root = process.cwd()): Promise<TinyAsrRuntimeLock> {
  return lockSchema.parse(JSON.parse(await readFile(resolve(root, "tinyasr-runtime.lock.json"), "utf8")));
}

export function createTinyAsrInputDigest(lock: TinyAsrRuntimeLock): string {
  return createHash("sha256")
    .update(JSON.stringify({ recipeVersion: lock.recipeVersion, repository: lock.repository, commit: lock.commit }))
    .digest("hex");
}

function sha256Buffer(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function libraryExtension(platform: NodeJS.Platform): string {
  if (platform === "darwin") return ".dylib";
  if (platform === "win32") return ".dll";
  return ".so";
}

function hostTarget(): TinyAsrTarget {
  const key = `${process.platform}-${process.arch}`;
  if (isTinyAsrTarget(key)) return key;
  throw new Error(`Unsupported TinyASR target: ${key}.`);
}

export async function buildTinyAsrSharedLibrary(outputPath: string, root = process.cwd()): Promise<string> {
  const lock = await loadTinyAsrRuntimeLock(root);
  const workRoot = await mkdtemp(join(tmpdir(), "openbot-tinyasr-build-"));
  const repoDir = join(workRoot, "tinyasr");
  try {
    execFileSync("git", ["clone", "--depth", "1", "--filter=blob:none", "--sparse", lock.repository, repoDir], {
      stdio: "inherit",
    });
    execFileSync("git", ["-C", repoDir, "fetch", "--depth", "1", "origin", lock.commit], { stdio: "inherit" });
    execFileSync("git", ["-C", repoDir, "checkout", "--detach", lock.commit], { stdio: "inherit" });
    execFileSync(
      "git",
      ["-C", repoDir, "sparse-checkout", "set", "--no-cone", "/Cargo.toml", "/LICENSE", "/src/**", "/include/**"],
      { stdio: "inherit" },
    );
    const head = execFileSync("git", ["-C", repoDir, "rev-parse", "HEAD"], { encoding: "utf8" }).trim();
    if (head !== lock.commit) throw new Error(`Expected TinyASR commit ${lock.commit}, found ${head}.`);
    const licenseHash = sha256Buffer(await readFile(join(repoDir, "LICENSE")));
    if (licenseHash !== lock.licenseSha256) throw new Error("TinyASR LICENSE SHA-256 mismatch.");
    execFileSync("cargo", ["rustc", "--release", "--features", "c-api", "--lib", "--", "--crate-type", "cdylib"], {
      cwd: repoDir,
      stdio: "inherit",
    });
    const extension = libraryExtension(process.platform);
    const depsDir = join(repoDir, "target", "release", "deps");
    const built = (await readdir(depsDir)).find(
      (entry) =>
        (entry.startsWith("libtinyasr") || entry.startsWith("tinyasr")) &&
        entry.endsWith(extension) &&
        !entry.endsWith(".d"),
    );
    if (!built) throw new Error(`Unable to find built TinyASR shared library (${extension}) in ${depsDir}.`);
    await mkdir(resolve(outputPath, ".."), { recursive: true });
    copyFileSync(join(depsDir, built), outputPath);
    if (process.platform === "darwin") {
      const name = outputPath.split("/").pop() ?? "libtinyasr.dylib";
      execFileSync("install_name_tool", ["-id", `@rpath/${name}`, outputPath], { stdio: "inherit" });
    }
    return sha256Buffer(await readFile(outputPath));
  } finally {
    await rm(workRoot, { recursive: true, force: true });
  }
}

if (import.meta.main) {
  const lock = await loadTinyAsrRuntimeLock();
  const target = hostTarget();
  const outputDirectory = resolve("build/tinyasr-runtime", target);
  const libraryName = lock.libraries[target];
  const outputPath = join(outputDirectory, libraryName);
  const sha256 = await buildTinyAsrSharedLibrary(outputPath);
  if (!existsSync(outputPath)) throw new Error(`Expected TinyASR output at ${outputPath}.`);
  await writeFile(join(outputDirectory, `${libraryName}.sha256`), `${sha256}  ${libraryName}\n`);
  logger.info(`Built ${outputPath} (sha256: ${sha256})`);
}
