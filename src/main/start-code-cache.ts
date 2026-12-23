import { readdir, rm } from "node:fs/promises";
import { enableCompileCache, flushCompileCache } from "node:module";
import { join, resolve } from "node:path";

export const START_CODE_CACHE_FOLDER = "start-code-cache";
const SAVE_DELAY_MS = 10_000;

interface StartCodeCacheOptions {
  packaged: boolean;
  platform: NodeJS.Platform;
  forced: boolean;
  appVersion: string;
  userDataPath: string;
}

let activeFolder: { root: string; version: string } | null = null;

export function usesStartCodeCache({ packaged, platform, forced }: StartCodeCacheOptions): boolean {
  return packaged ? platform === "win32" : forced;
}

export function enableStartCodeCache(options: StartCodeCacheOptions): void {
  if (!usesStartCodeCache(options)) return;
  const root = join(resolve(options.userDataPath), START_CODE_CACHE_FOLDER);
  const { directory } = enableCompileCache(join(root, options.appVersion));
  if (directory) activeFolder = { root, version: options.appVersion };
}

export function saveStartCodeCacheLater(onError: (error: unknown) => void): void {
  const folder = activeFolder;
  if (!folder) return;
  setTimeout(() => {
    flushCompileCache();
    removeOtherVersions(folder.root, folder.version).catch(onError);
  }, SAVE_DELAY_MS).unref();
}

async function removeOtherVersions(root: string, version: string): Promise<void> {
  const names = await readdir(root);
  for (const name of names) {
    if (name !== version) await rm(join(root, name), { recursive: true, force: true });
  }
}
