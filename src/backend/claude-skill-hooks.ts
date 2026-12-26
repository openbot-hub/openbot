import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import type { SdkPluginConfig } from "@anthropic-ai/claude-agent-sdk";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { readTranscriptLines } from "./claude-history";
import { isMissingFileError } from "./file-errors";
import { getArray, getRecord, getString, isRecord } from "./protocol";
import { lenientSkillMetadata } from "./skill-frontmatter";

export interface OpenedSkillFolders {
  readonly transcript: string;
  readonly readBytes: number;
  readonly folders: readonly string[];
}

const SKILL_FOLDER_LABEL = "Base directory for this skill: ";
const PLUGIN_FOLDER = "claude-skill-hooks";
const PROCESS_START_EVENTS: ReadonlySet<string> = new Set(["SessionStart", "Setup"]);
const INSTALLED_PLUGIN = /^.*[\\/]plugins[\\/]cache(?:[\\/][^\\/]+){3}(?=[\\/])/u;
const OWN_SKILLS = /[\\/]\.claude[\\/]skills$/u;
const ROOT_REFERENCE = /\$(?:\{CLAUDE_PLUGIN_ROOT\}|CLAUDE_PLUGIN_ROOT\b)/gu;

function openedSkillFolder(line: string): string | null {
  if (!line.includes(SKILL_FOLDER_LABEL)) return null;
  let entry: unknown;
  try {
    entry = JSON.parse(line);
  } catch {
    return null;
  }
  if (!isRecord(entry) || entry.type !== "user" || entry.isMeta !== true || entry.isSidechain === true) return null;
  const text = getString(getArray(entry.message, "content")[0], "text");
  if (!text?.startsWith(SKILL_FOLDER_LABEL)) return null;
  const folder = text.slice(SKILL_FOLDER_LABEL.length).split("\n", 1)[0]?.trim() ?? "";
  return isAbsolute(folder) ? folder : null;
}

export async function readOpenedSkillFolders(
  transcript: string,
  known: OpenedSkillFolders | undefined,
  signal: AbortSignal,
): Promise<OpenedSkillFolders> {
  const { size } = await stat(transcript);
  const previous = known?.transcript === transcript && known.readBytes <= size ? known : null;
  const folders = new Set(previous?.folders);
  let readBytes = previous?.readBytes ?? 0;
  for await (const { line, byteLength, complete, offset } of readTranscriptLines(transcript, signal, readBytes, size)) {
    if (!complete) break;
    const folder = openedSkillFolder(line);
    if (folder) folders.add(folder);
    readBytes = offset + byteLength + 1;
  }
  return { transcript, readBytes, folders: [...folders] };
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if (isMissingFileError(error)) return false;
    throw error;
  }
}

async function skillHookRoot(folder: string, configDirectory: string): Promise<string> {
  const installedPlugin = INSTALLED_PLUGIN.exec(folder)?.[0];
  if (installedPlugin) return installedPlugin;
  const skills = dirname(folder);
  for (let parent = skills; parent !== dirname(parent); parent = dirname(parent)) {
    if (await exists(join(parent, ".claude-plugin", "plugin.json"))) return parent;
    if (OWN_SKILLS.test(parent) || parent === resolve(configDirectory, "skills")) return folder;
  }
  return basename(skills) === "skills" ? dirname(skills) : folder;
}

function shellCommand(hook: DynamicRecord, command: string, root: string): string {
  if (hook.shell === "powershell" || (hook.shell === undefined && /\$env:/iu.test(command))) {
    const value = `'${root.replaceAll("'", "''")}'`;
    const own = command.replace(ROOT_REFERENCE, () => `\${env:OPENBOT_SKILL_HOOK_ROOT}`);
    return `$env:CLAUDE_PLUGIN_ROOT = ${value}; $env:OPENBOT_SKILL_HOOK_ROOT = ${value}; ${own}`;
  }
  const value = `'${root.replaceAll("'", "'\\''")}'`;
  const own = command.replace(ROOT_REFERENCE, () => `\${OPENBOT_SKILL_HOOK_ROOT}`);
  return `export CLAUDE_PLUGIN_ROOT=${value} OPENBOT_SKILL_HOOK_ROOT=${value}; ${own}`;
}

function restoredHook(hook: DynamicRecord, root: string): DynamicRecord {
  const command = getString(hook, "command");
  if (hook.type !== "command" || command === null) return hook;
  if (!Array.isArray(hook.args)) return { ...hook, command: shellCommand(hook, command, root) };
  const withRoot = (text: unknown) => (typeof text === "string" ? text.replace(ROOT_REFERENCE, () => root) : text);
  const [program, ...args] = [command, ...hook.args].map(withRoot);
  return process.platform === "win32"
    ? { ...hook, command: program, args }
    : { ...hook, command: "env", args: [`CLAUDE_PLUGIN_ROOT=${root}`, program, ...args] };
}

function restoredHooks(declared: DynamicRecord, root: string): DynamicRecord | null {
  const events = Object.keys(declared).flatMap((event) => {
    if (PROCESS_START_EVENTS.has(event)) return [];
    const groups = getArray(declared, event).flatMap((group) => {
      const hooks = getArray(group, "hooks").flatMap((hook) =>
        isRecord(hook) && !hook.once ? [restoredHook(hook, root)] : [],
      );
      return isRecord(group) && hooks.length > 0 ? [{ ...group, hooks }] : [];
    });
    return groups.length > 0 ? [[event, groups] as const] : [];
  });
  return events.length > 0 ? Object.fromEntries(events) : null;
}

async function readTextFile(path: string): Promise<string | null> {
  try {
    return await readFile(path, "utf8");
  } catch (error) {
    if (isMissingFileError(error)) return null;
    throw error;
  }
}

async function replaceFile(path: string, text: string): Promise<void> {
  if ((await readTextFile(path)) === text) return;
  const staged = `${path}.${randomUUID()}`;
  try {
    await writeFile(staged, text, { mode: 0o600 });
    await rename(staged, path);
  } finally {
    await rm(staged, { force: true });
  }
}

export function isSkillHookPlugin({ path }: SdkPluginConfig): boolean {
  return basename(dirname(path)) === PLUGIN_FOLDER;
}

export async function claudeSkillHookPlugin(
  stateDirectory: string,
  configDirectory: string,
  folder: string,
): Promise<SdkPluginConfig | null> {
  const metadata = lenientSkillMetadata(await readFile(join(folder, "SKILL.md"), "utf8"));
  if (!metadata) throw new Error("The header of an opened skill is not valid.");
  const declared = getRecord(metadata, "hooks");
  if (!declared || metadata.context === "fork") return null;
  const root = await skillHookRoot(folder, configDirectory);
  const hooks = restoredHooks(declared, process.platform === "win32" ? root.replaceAll("\\", "/") : root);
  if (!hooks) return null;
  const id = createHash("sha256").update(folder).digest("hex");
  const path = join(stateDirectory, PLUGIN_FOLDER, id);
  await mkdir(join(path, ".claude-plugin"), { recursive: true, mode: 0o700 });
  await mkdir(join(path, "hooks"), { recursive: true, mode: 0o700 });
  await replaceFile(
    join(path, ".claude-plugin", "plugin.json"),
    `${JSON.stringify({ name: `openbot-skill-hooks-${id.slice(0, 12)}` })}\n`,
  );
  await replaceFile(join(path, "hooks", "hooks.json"), `${JSON.stringify({ hooks })}\n`);
  return { type: "local", path };
}
