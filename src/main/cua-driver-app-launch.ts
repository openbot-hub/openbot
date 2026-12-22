import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { parseAnswerLine } from "./cua-driver-structured-text";

const LAUNCH_TOOL = "launch_app";
const BARE_EXECUTABLE = /^[^\\/:"]+\.exe$/iu;
const EXACT_TARGETS = ["path", "launch_path", "aumid", "bundle_id"];
const NOTHING_STARTED = "Failed to launch: ";

export interface ExecutableLaunch {
  call: DynamicRecord;
  args: DynamicRecord;
  executable: string;
}

interface ListedApp {
  name: string;
  executable: string | null;
  launchPath: string | null;
}

export function executableLaunch(line: string): ExecutableLaunch | null {
  if (!line.includes(`"${LAUNCH_TOOL}"`)) return null;
  const call = parseAnswerLine(line);
  if (call?.method !== "call" || call.name !== LAUNCH_TOOL || !isDynamicRecord(call.args)) return null;
  const { args } = call;
  if (typeof args.name !== "string" || EXACT_TARGETS.some((target) => typeof args[target] === "string")) return null;
  const executable = args.name.trim();
  return BARE_EXECUTABLE.test(executable) ? { call, args, executable } : null;
}

export function launchOfRequestedExecutable(launch: ExecutableLaunch, listed: unknown): string | null {
  const target = exactTarget(launch.executable, listedApps(listed));
  return target ? JSON.stringify({ ...launch.call, args: { ...launch.args, ...target } }) : null;
}

export function launchStartedNothing(line: Buffer): boolean {
  if (!line.includes(NOTHING_STARTED)) return false;
  const answer = parseAnswerLine(line.toString("utf8"));
  const result = answer?.ok === true && isDynamicRecord(answer.result) ? answer.result : null;
  if (result?.isError !== true || !Array.isArray(result.content)) return false;
  const [first] = result.content;
  return isDynamicRecord(first) && typeof first.text === "string" && first.text.startsWith(NOTHING_STARTED);
}

function exactTarget(executable: string, apps: readonly ListedApp[]): DynamicRecord | null {
  const file = executable.toLowerCase();
  const name = file.slice(0, -".exe".length);
  const candidates = apps.filter((app) => app.name.startsWith(name));
  const named = candidates.filter((app) => app.name === name);
  if (named.length > 0) {
    const own = named.every((app) => app.executable === file) ? named[0] : undefined;
    const otherAppCanOpen = candidates.some((app) => app.name !== name && opensOtherFile(app, file));
    return own?.launchPath && otherAppCanOpen ? { launch_path: own.launchPath } : null;
  }
  const shortest = Math.min(...candidates.map((app) => app.name.length));
  const guesses = candidates.filter((app) => app.name.length === shortest);
  return guesses.length > 0 && guesses.every((app) => opensOtherFile(app, file)) ? { path: executable } : null;
}

function opensOtherFile(app: ListedApp, file: string): boolean {
  return app.executable !== null && app.executable !== file;
}

function listedApps(listed: unknown): ListedApp[] {
  const structured =
    isDynamicRecord(listed) && isDynamicRecord(listed.structuredContent) ? listed.structuredContent : {};
  const apps: unknown[] = Array.isArray(structured.apps) ? structured.apps : [];
  return apps.flatMap((app) => {
    if (!isDynamicRecord(app) || typeof app.name !== "string" || typeof app.bundle_id !== "string") return [];
    return {
      name: app.name.trim().toLowerCase(),
      executable: app.kind === "desktop" ? fileName(app.bundle_id) : null,
      launchPath: typeof app.launch_path === "string" ? app.launch_path : null,
    };
  });
}

function fileName(path: string): string {
  return path.slice(Math.max(path.lastIndexOf("\\"), path.lastIndexOf("/")) + 1).toLowerCase();
}
