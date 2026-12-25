import { dirname, join, resolve } from "node:path";

const APPIMAGE_LAUNCH_VARIABLES = ["ARGV0", "OWD"] as const;

function startedFromAppImage(environment: NodeJS.ProcessEnv): boolean {
  return environment.APPIMAGE !== undefined || environment.APPDIR !== undefined;
}

function bundledLibraryDirectory(appDirectory: string): string {
  return join(appDirectory, "usr", "lib");
}

function removeBundledLibraryDirectory(environment: NodeJS.ProcessEnv): void {
  const entries = environment.LD_LIBRARY_PATH?.split(":");
  if (!entries) return;
  const bundled = [dirname(process.execPath), environment.APPDIR]
    .filter((directory) => directory !== undefined)
    .map((directory) => resolve(bundledLibraryDirectory(directory)));
  const kept = entries.filter((entry) => !bundled.includes(resolve(entry)));
  if (kept.length === entries.length) return;
  if (kept.length > 0) environment.LD_LIBRARY_PATH = kept.join(":");
  else delete environment.LD_LIBRARY_PATH;
}

export function removeAppImageLaunchEnvironment(environment: NodeJS.ProcessEnv, platform: NodeJS.Platform): void {
  if (platform !== "linux") return;
  removeBundledLibraryDirectory(environment);
  if (!startedFromAppImage(environment)) return;
  for (const name of APPIMAGE_LAUNCH_VARIABLES) delete environment[name];
}

export function bundledLibraryEnvironment(
  platform: NodeJS.Platform,
  environment: NodeJS.ProcessEnv = process.env,
): { LD_LIBRARY_PATH?: string } {
  if (platform !== "linux" || !startedFromAppImage(environment)) return {};
  const own = environment.LD_LIBRARY_PATH;
  const bundled = bundledLibraryDirectory(dirname(process.execPath));
  return { LD_LIBRARY_PATH: own ? `${bundled}:${own}` : bundled };
}
