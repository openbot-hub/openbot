import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { bootedSimulatorIds } from "./dev-mobile";

const UNUSED_SERVICES = [
  "FamilyControlsAgent",
  "Maps.mapssyncd",
  "Maps.pushdaemon",
  "NPKCompanionAgent",
  "ScreenTimeAgent",
  "ScreenTimeSettingsAgent",
  "calaccessd",
  "email.maild",
  "familycircled",
  "financed",
  "finhealthd",
  "fitnesscoachingd",
  "fitnessintelligenced",
  "gamed",
  "generativeexperiencesd",
  "homed",
  "homeeventsd",
  "icloudmailagent",
  "imageplaygroundd",
  "intelligencecontextd",
  "intelligenceflowd",
  "intelligenceplatformd",
  "intelligencetasksd",
  "itunescloudd",
  "knowledgeconstructiond",
  "maps.destinationd",
  "mediaanalysisd",
  "mediaanalysisd.service",
  "nanomapscd",
  "nanonewscd",
  "nanosystemsettingsd",
  "nanotimekitcompaniond",
  "navd",
  "newsd",
  "parsec-fbf",
  "parsecd",
  "passd",
  "peopled",
  "photoanalysisd",
  "remindd",
  "searchd",
  "siriinferenced",
  "siriknowledged",
  "sociallayerd",
  "spotlightknowledged",
  "spotlightknowledged.updater",
  "suggestd",
  "tipsd",
  "weatherd",
].map((name) => `com.apple.${name}`);
const WALLPAPER_EXTENSION = /\/[A-Za-z0-9]*Poster[A-Za-z]*\.appex\//;
const PARALLEL_STOPS = 4;
const LONGEST_COMMAND_MS = 30_000;

const run = promisify(execFile);

async function simctl(...args: string[]): Promise<string> {
  const { stdout } = await run("xcrun", ["simctl", ...args], {
    timeout: LONGEST_COMMAND_MS,
    maxBuffer: 16 * 1024 ** 2,
  });
  return stdout;
}

async function selectSimulator(requested: string | undefined): Promise<string> {
  const booted = bootedSimulatorIds(JSON.parse(await simctl("list", "devices", "booted", "--json")));
  if (requested) {
    if (!booted.includes(requested)) throw new Error(`The simulator ${requested} is not booted.`);
    return requested;
  }
  const [udid, ...others] = booted;
  if (!udid) throw new Error("No simulator is booted. Boot one first.");
  if (others.length > 0) throw new Error(`Several simulators are booted. Pass one: ${booted.join(", ")}`);
  return udid;
}

async function simulatorProcesses(udid: string): Promise<{ pid: number; command: string }[]> {
  const { stdout } = await run("ps", ["-axo", "pid=,ppid=,command="], { maxBuffer: 16 * 1024 ** 2 });
  const processes = stdout.split("\n").flatMap((line) => {
    const [, pid, parent, command] = line.match(/^\s*(\d+)\s+(\d+)\s+(.*)$/) ?? [];
    return pid && parent && command ? [{ pid: Number(pid), parent: Number(parent), command }] : [];
  });
  const launchd = processes.find(({ command }) => command.startsWith("launchd_sim ") && command.includes(udid));
  return launchd ? processes.filter(({ parent }) => parent === launchd.pid) : [];
}

async function stopServices(udid: string): Promise<number> {
  const loaded = new Set(
    (await simctl("spawn", udid, "launchctl", "list")).split("\n").map((line) => line.split("\t")[2]),
  );
  const waiting = UNUSED_SERVICES.filter((service) => loaded.has(service));
  let stopped = 0;
  const stopNext = async (): Promise<void> => {
    for (let service = waiting.pop(); service; service = waiting.pop()) {
      try {
        await simctl("spawn", udid, "launchctl", "bootout", `system/${service}`);
        stopped += 1;
      } catch (error) {
        process.stderr.write(`${service} still runs: ${error instanceof Error ? error.message : String(error)}\n`);
      }
    }
  };
  await Promise.all(Array.from({ length: PARALLEL_STOPS }, stopNext));
  return stopped;
}

async function stopWallpapers(udid: string): Promise<number> {
  const wallpapers = (await simulatorProcesses(udid)).filter(({ command }) => WALLPAPER_EXTENSION.test(command));
  let stopped = 0;
  for (const { pid } of wallpapers) {
    try {
      process.kill(pid);
      stopped += 1;
    } catch {}
  }
  return stopped;
}

async function main(): Promise<void> {
  if (process.platform !== "darwin") throw new Error("The iOS simulator requires macOS.");
  const udid = await selectSimulator(process.argv[2]);
  await simctl("bootstatus", udid);
  const before = (await simulatorProcesses(udid)).length;
  const services = await stopServices(udid);
  const wallpapers = await stopWallpapers(udid);
  const after = (await simulatorProcesses(udid)).length;
  process.stdout.write(
    `Simulator ${udid}: stopped ${services} services and ${wallpapers} wallpaper processes, ` +
      `${before} processes before and ${after} now. A shutdown starts them again.\n`,
  );
}

if (import.meta.main) {
  main().catch((error: unknown) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    process.exit(1);
  });
}
