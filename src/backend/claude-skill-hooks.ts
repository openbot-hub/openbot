import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { isAbsolute, join } from "node:path";
import type { SdkPluginConfig } from "@anthropic-ai/claude-agent-sdk";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { readTranscriptLines } from "./claude-history";
import { isMissingFileError } from "./file-errors";
import { getArray, getRecord, getString, isRecord } from "./protocol";
import { skillMetadata } from "./skill-frontmatter";

export interface OpenedSkillFolders {
  readonly transcript: string;
  readonly readBytes: number;
  readonly folders: readonly string[];
}

const SKILL_FOLDER_LABEL = "Base directory for this skill: ";
const PROCESS_START_EVENTS: ReadonlySet<string> = new Set(["SessionStart", "Setup"]);
const SKILL_ROOT_VARIABLE = /\$(?:\{CLAUDE_PLUGIN_ROOT\}|CLAUDE_PLUGIN_ROOT\b)/gu;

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

function commandShell(hook: DynamicRecord, command: string): "bash" | "powershell" | null {
  if (hook.shell === "bash" || hook.shell === "powershell") return hook.shell;
  if (/\$env:/iu.test(command)) return "powershell";
  return process.platform === "win32" ? null : "bash";
}

function withSkillRootVariable(shell: "bash" | "powershell" | null, root: string, command: string): string {
  if (shell === "bash") return `export CLAUDE_PLUGIN_ROOT='${root.replaceAll("'", "'\\''")}'; ${command}`;
  if (shell === "powershell") return `$env:CLAUDE_PLUGIN_ROOT = '${root.replaceAll("'", "''")}'; ${command}`;
  return command;
}

function restoredHook(hook: DynamicRecord, root: string): DynamicRecord {
  const command = getString(hook, "command");
  if (hook.type !== "command" || command === null) return hook;
  const withRoot = (text: string) => text.replace(SKILL_ROOT_VARIABLE, () => root);
  if (Array.isArray(hook.args)) {
    const args = hook.args.map((arg: unknown) => (typeof arg === "string" ? withRoot(arg) : arg));
    return { ...hook, command: withRoot(command), args };
  }
  return { ...hook, command: withSkillRootVariable(commandShell(hook, command), root, withRoot(command)) };
}

function restoredHooks(metadata: DynamicRecord, folder: string): DynamicRecord | null {
  const declared = getRecord(metadata, "hooks");
  if (!declared || metadata.context === "fork") return null;
  const root = process.platform === "win32" ? folder.replaceAll("\\", "/") : folder;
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

export async function claudeSkillHookPlugin(stateDirectory: string, folder: string): Promise<SdkPluginConfig | null> {
  const text = await readTextFile(join(folder, "SKILL.md"));
  const metadata = text === null ? null : skillMetadata(text);
  const hooks = metadata && restoredHooks(metadata, folder);
  if (!hooks) return null;
  const id = createHash("sha256").update(folder).digest("hex");
  const path = join(stateDirectory, "claude-skill-hooks", id);
  await mkdir(join(path, ".claude-plugin"), { recursive: true, mode: 0o700 });
  await mkdir(join(path, "hooks"), { recursive: true, mode: 0o700 });
  await replaceFile(
    join(path, ".claude-plugin", "plugin.json"),
    `${JSON.stringify({ name: `openbot-skill-hooks-${id.slice(0, 12)}` })}\n`,
  );
  await replaceFile(join(path, "hooks", "hooks.json"), `${JSON.stringify({ hooks })}\n`);
  return { type: "local", path };
}
