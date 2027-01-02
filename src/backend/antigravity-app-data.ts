import { execFile } from "node:child_process";
import { constants, existsSync, type Stats } from "node:fs";
import { chmod, copyFile, cp, lstat, mkdir, readdir, realpath, rename, rm, stat, statfs } from "node:fs/promises";
import { homedir } from "node:os";
import { join, relative, sep } from "node:path";
import { promisify } from "node:util";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import { processStartTime } from "./process-start-time";

const logger = createOpenBotLogger("antigravity-app-data");

const run = promisify(execFile);

const SHARED_APP_DATA = "antigravity-acp";

const OWN_APP_DATA = "openbot-acp";

const STAGING_NAME = /^openbot-acp\.copying-(\d+)(?:-(\d+)-(\d+))?$/;

const COPY_WAIT_MS = 8_000;

const CLOCK_MARGIN_MS = 2_000;

const MOUNT_LIST_TIMEOUT_MS = 5_000;

const MAX_FREE_SPACE_MARGIN_BYTES = 2 * 1024 ** 3;

const CLONED_MARK = ".openbot-cloned";

const UNCOPIED_FOLDERS = new Set(["log", "crashes"]);

const chosenAppData = new Map<string, string>();

const pendingChoices = new Map<string, Promise<void>>();

type Environment = Readonly<Record<string, string | undefined>>;

export function antigravityGeminiHome(env: Environment): string {
  return env.GEMINI_HOME?.trim() || join(homedir(), ".gemini");
}

export function antigravityAppDataName(env: Environment): string {
  if (env.GEMINI_HOME?.trim()) return SHARED_APP_DATA;
  const home = antigravityGeminiHome(env);
  return chosenAppData.get(home) ?? (existsSync(join(home, OWN_APP_DATA)) ? OWN_APP_DATA : SHARED_APP_DATA);
}

export function antigravityAppDataDir(env: Environment): string {
  return join(antigravityGeminiHome(env), antigravityAppDataName(env));
}

export const prepareOwnAntigravityAppData = Effect.fn("AntigravityAppData.prepare")(function* (
  env: Environment,
  copyWaitMs: number = COPY_WAIT_MS,
) {
  if (env.GEMINI_HOME?.trim()) return;
  const home = antigravityGeminiHome(env);
  if (chosenAppData.has(home)) return;
  const pending = pendingChoices.get(home) ?? chooseAppData(home, copyWaitMs);
  pendingChoices.set(home, pending);
  yield* Effect.promise(() => pending);
});

interface AppDataCopy {
  readonly runStartedAt: number;
  waitEnded: boolean;
  switching: boolean;
}

interface StagedCopy {
  readonly folder: string;
  readonly startedAt: number;
}

async function chooseAppData(home: string, copyWaitMs: number): Promise<void> {
  const copy: AppDataCopy = { runStartedAt: Date.now(), waitEnded: false, switching: false };
  const waitEnd = Promise.withResolvers<boolean>();
  const timer = setTimeout(() => {
    if (copy.switching) return;
    copy.waitEnded = true;
    logger.warn("The copy of the Gemini folder is slow, so the start does not wait for it.", { copyWaitMs });
    waitEnd.resolve(existsSync(join(home, OWN_APP_DATA)));
  }, copyWaitMs);
  const own = await Promise.race([useOwnAppData(home, copy), waitEnd.promise]);
  clearTimeout(timer);
  chosenAppData.set(home, own ? OWN_APP_DATA : SHARED_APP_DATA);
}

async function useOwnAppData(home: string, copy: AppDataCopy): Promise<boolean> {
  const own = join(home, OWN_APP_DATA);
  if (existsSync(own)) {
    void takeStoppedCopy(home, null, false).catch(() => undefined);
    return true;
  }
  const shared = join(home, SHARED_APP_DATA);
  let checked = false;
  let staged = stagedCopy(home, copy.runStartedAt, copy.runStartedAt);
  try {
    if (!existsSync(shared)) {
      copy.switching = true;
      await mkdir(own, { recursive: true, mode: 0o700 });
      return true;
    }
    const source = await realpath(shared);
    const clones = await isOnOneCloningMacDisk(source, home);
    const stopped = await takeStoppedCopy(home, copy.runStartedAt, clones);
    staged = stopped ?? staged;
    await mkdir(staged.folder, { recursive: true, mode: 0o700 });
    if (await isCopiedByOtherProcess(home)) {
      await leaveForNextRun(own, staged.folder);
      logger.info("Another OpenBot process copies the Gemini folder, so this one keeps the shared folder.");
      return existsSync(own);
    }
    if (clones && !stopped) {
      checked = true;
      await cloneFolders(source, staged.folder);
    }
    const kept = await keepUnchangedFiles(source, staged);
    checked = true;
    if (clones) await mkdir(join(staged.folder, CLONED_MARK));
    else if (!(await fitsOnDisk(source, staged.folder, kept))) {
      await emptyFolder(staged.folder);
      logger.warn("The disk has too little space to copy the Gemini folder, so OpenBot keeps the shared folder.");
      return existsSync(own);
    }
    staged = await restartClock(home, staged, copy);
    await copyPart("folders", source, staged.folder, kept, copy);
    if (!copy.waitEnded) await copyPart("top-level files", source, staged.folder, kept, copy);
    const otherProcessCopies = !copy.waitEnded && (await isCopiedByOtherProcess(home));
    if (copy.waitEnded || otherProcessCopies) {
      await leaveForNextRun(own, staged.folder);
      logger.info("The Gemini folder copy is ready for the next start.", {
        durationMs: Date.now() - copy.runStartedAt,
        otherProcessCopies,
      });
      return existsSync(own);
    }
    copy.switching = true;
    await rm(join(staged.folder, CLONED_MARK), { recursive: true, force: true });
    await rename(staged.folder, own);
    logger.info("OpenBot copied the Gemini folder to its own folder.", { durationMs: Date.now() - copy.runStartedAt });
    return true;
  } catch (error) {
    const code = errorCode(error);
    if (checked && code !== "ENOSPC") await leaveForNextRun(own, staged.folder);
    else void removeQuietly(staged.folder);
    if (existsSync(own)) return true;
    logger.warn("OpenBot could not copy the Gemini sign-in to its own folder, so it keeps the shared folder.", {
      code,
    });
    return false;
  }
}

async function restartClock(home: string, staged: StagedCopy, copy: AppDataCopy): Promise<StagedCopy> {
  if (staged.startedAt === copy.runStartedAt) return staged;
  const restarted = stagedCopy(home, copy.runStartedAt, copy.runStartedAt);
  return rename(staged.folder, restarted.folder).then(
    () => restarted,
    () => staged,
  );
}

async function isCopiedByOtherProcess(home: string): Promise<boolean> {
  for (const name of await readdir(home)) if (await isCopyOfRunningProcess(home, name)) return true;
  return false;
}

async function isCopyOfRunningProcess(home: string, name: string): Promise<boolean> {
  const match = STAGING_NAME.exec(name);
  const pid = Number(match?.[1] ?? process.pid);
  if (pid === process.pid || !processRuns(pid)) return false;
  const claimedAt = Number(match?.[2]) || (await entryAt(join(home, name)))?.ctimeMs;
  if (!claimedAt) return false;
  const processStartedAt = await processStartTime(pid);
  return processStartedAt === null || processStartedAt <= claimedAt + CLOCK_MARGIN_MS;
}

async function isOnOneCloningMacDisk(source: string, home: string): Promise<boolean> {
  if (process.platform !== "darwin") return false;
  try {
    const [from, to] = await Promise.all([stat(source), stat(home)]);
    if (from.dev !== to.dev) return false;
    const { stdout } = await run("/sbin/mount", [], { timeout: MOUNT_LIST_TIMEOUT_MS });
    for (const [, folder] of stdout.matchAll(/ on (.+) \(apfs[,)]/g)) {
      const disk = folder ? await stat(folder).catch(() => null) : null;
      if (disk?.dev === to.dev) return true;
    }
  } catch (error) {
    logger.warn("OpenBot could not find out if the disk can clone the Gemini folder.", { code: errorCode(error) });
  }
  return false;
}

async function cloneFolders(source: string, target: string): Promise<void> {
  const folders = (await readdir(source, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && !UNCOPIED_FOLDERS.has(entry.name))
    .map((entry) => join(source, entry.name));
  if (folders.length > 0) await run("/bin/cp", ["-c", "-R", "-P", "-p", ...folders, target]);
}

async function fitsOnDisk(source: string, staging: string, kept: ReadonlySet<string>): Promise<boolean> {
  const disk = await statfs(staging).catch(() => null);
  if (!disk) return true;
  const missing = await filesToCopy(source, kept);
  const margin = Math.min(missing.bytes, MAX_FREE_SPACE_MARGIN_BYTES);
  if (missing.bytes + margin <= disk.bavail * disk.bsize) return true;
  return missing.largest !== null && (await canClone(missing.largest.path, join(staging, CLONED_MARK)));
}

async function canClone(file: string, target: string): Promise<boolean> {
  const cloned = await copyFile(file, target, constants.COPYFILE_FICLONE_FORCE).then(
    () => true,
    () => false,
  );
  await rm(target, { force: true });
  return cloned;
}

interface FilesToCopy {
  bytes: number;
  largest: { readonly path: string; readonly size: number } | null;
}

async function filesToCopy(source: string, kept: ReadonlySet<string>): Promise<FilesToCopy> {
  const files: FilesToCopy = { bytes: 0, largest: null };
  const visit = async (folder: string): Promise<void> => {
    await Promise.all(
      (await readdir(join(source, folder), { withFileTypes: true })).map(async (entry) => {
        const path = join(folder, entry.name);
        if (UNCOPIED_FOLDERS.has(path) || kept.has(path)) return;
        if (entry.isDirectory()) return visit(path);
        if (!entry.isFile()) return;
        const size = (await entryAt(join(source, path)))?.size ?? 0;
        files.bytes += size;
        if (size > (files.largest?.size ?? 0)) files.largest = { path: join(source, path), size };
      }),
    );
  };
  await visit("");
  return files;
}

async function copyPart(
  part: "folders" | "top-level files",
  source: string,
  target: string,
  kept: ReadonlySet<string>,
  copy: AppDataCopy,
): Promise<void> {
  await cp(source, target, {
    recursive: true,
    mode: constants.COPYFILE_FICLONE,
    preserveTimestamps: true,
    verbatimSymlinks: true,
    filter: async (from) => {
      const path = relative(source, from);
      if (!path) return true;
      if (UNCOPIED_FOLDERS.has(path) || kept.has(path)) return false;
      const entry = await entryAt(from);
      if (!entry) return false;
      if (!path.includes(sep) && entry.isDirectory() !== (part === "folders")) return false;
      if (copy.waitEnded && entry.isFile() && entry.mtimeMs >= copy.runStartedAt) return false;
      return entry.isFile() || entry.isDirectory() || entry.isSymbolicLink();
    },
  });
}

async function keepUnchangedFiles(source: string, staged: StagedCopy): Promise<Set<string>> {
  const kept = new Set<string>();
  const visit = async (folder: string): Promise<void> => {
    await Promise.all(
      (await readdir(join(staged.folder, folder))).map(async (name) => {
        const path = join(folder, name);
        const target = join(staged.folder, path);
        const [original, copied] = await Promise.all([entryAt(join(source, path)), entryAt(target)]);
        if (original?.isDirectory() && copied?.isDirectory()) {
          await chmod(target, original.mode | 0o700);
          return visit(path);
        }
        if (original && copied && isUnchangedFile(original, copied, staged.startedAt)) kept.add(path);
        else await rm(target, { recursive: true, force: true });
      }),
    );
  };
  await removeTopLevelFiles(staged.folder);
  await visit("");
  return kept;
}

function isUnchangedFile(original: Stats, copied: Stats, copyStartedAt: number): boolean {
  return (
    original.isFile() &&
    copied.isFile() &&
    original.size === copied.size &&
    Math.abs(original.mtimeMs - copied.mtimeMs) < 1 &&
    original.mtimeMs < copyStartedAt - CLOCK_MARGIN_MS
  );
}

async function leaveForNextRun(own: string, staging: string): Promise<void> {
  if (existsSync(own)) void removeQuietly(staging);
  else await removeTopLevelFiles(staging).catch(() => removeQuietly(staging));
}

async function removeTopLevelFiles(folder: string): Promise<void> {
  for (const entry of await readdir(folder, { withFileTypes: true }))
    if (!entry.isDirectory()) await rm(join(folder, entry.name), { force: true });
}

async function emptyFolder(folder: string): Promise<void> {
  for (const name of await readdir(folder)) await rm(join(folder, name), { recursive: true, force: true });
}

async function isWorthTaking(folder: string, clones: boolean): Promise<boolean> {
  const names = await readdir(folder).catch((): string[] => []);
  return clones ? names.includes(CLONED_MARK) : names.length > 0;
}

async function takeStoppedCopy(home: string, claimedAt: number | null, clones: boolean): Promise<StagedCopy | null> {
  let taken: StagedCopy | null = null;
  for (const name of await readdir(home)) {
    const match = STAGING_NAME.exec(name);
    if (!match) continue;
    if (await isCopyOfRunningProcess(home, name)) continue;
    const startedAt = Number(match[3]);
    if (claimedAt && !taken && startedAt && (await isWorthTaking(join(home, name), clones))) {
      const claimed = stagedCopy(home, claimedAt, startedAt);
      const moved = await rename(join(home, name), claimed.folder).then(
        () => true,
        () => false,
      );
      if (moved) {
        taken = claimed;
        continue;
      }
    }
    await removeQuietly(join(home, name));
  }
  return taken;
}

function stagedCopy(home: string, claimedAt: number, startedAt: number): StagedCopy {
  return { folder: join(home, `${OWN_APP_DATA}.copying-${process.pid}-${claimedAt}-${startedAt}`), startedAt };
}

async function entryAt(path: string): Promise<Stats | null> {
  try {
    return await lstat(path);
  } catch (error) {
    if (errorCode(error) === "ENOENT") return null;
    throw error;
  }
}

function errorCode(error: unknown): string | null {
  return error instanceof Error && "code" in error ? String(error.code) : null;
}

export function processRuns(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return errorCode(error) === "EPERM";
  }
}

async function removeQuietly(folder: string): Promise<void> {
  await rm(folder, { recursive: true, force: true }).catch(() => undefined);
}
