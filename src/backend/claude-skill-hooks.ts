import { createHash, randomUUID } from "node:crypto";
import { mkdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { basename, delimiter, dirname, join, resolve, sep } from "node:path";
import type { HookCallback, Options, SdkPluginConfig } from "@anthropic-ai/claude-agent-sdk";
import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { readTranscriptLines } from "./claude-history";
import { openedSkill } from "./claude-lost-skills";
import { getArray, getRecord, getString, isRecord } from "./protocol";
import { lenientSkillMetadata } from "./skill-frontmatter";

export interface OpenedSkills {
  readonly transcript: string;
  readonly readBytes: number;
  readonly names: ReadonlyMap<string, string>;
  readonly folders: ReadonlyMap<string, string>;
}

export interface RestoredSkill {
  readonly id: string;
  readonly names: readonly string[];
  readonly plugin: SdkPluginConfig;
}

export type ClaudeShellSearch = Readonly<Partial<Record<"gitBash" | "path", string | undefined>>>;

interface SkillHookTarget {
  readonly id: string;
  readonly root: string;
  readonly defaultShell: "bash" | "powershell";
  readonly scripts: string[];
}

export const REOPENED_SKILLS_VARIABLE = "OPENBOT_REOPENED_SKILLS";

const SKILL_FOLDER_LABEL = "Base directory for this skill: ";
const PLUGIN_FOLDER = "claude-skill-hooks";
const SKILL_ENTRY = /Base directory for this skill: |"commandName"|<command-message>/u;
const EVENTS_WITHOUT_SKILL_HOOKS = /^(?:SessionStart|Setup|SessionEnd|SubagentStop|PreCompact|PostCompact)$/u;
const INSTALLED_PLUGIN = /^.*[\\/]plugins[\\/]cache(?:[\\/][^\\/]+){3}(?=[\\/])/u;
const OWN_SKILLS = /[\\/]\.claude[\\/]skills$/u;
const ROOT_REFERENCE = /\$(?:\{CLAUDE_PLUGIN_ROOT\}|CLAUDE_PLUGIN_ROOT\b)/gu;

function skillEntry(line: string): DynamicRecord | null {
  if (!SKILL_ENTRY.test(line)) return null;
  try {
    const entry = JSON.parse(line);
    return isRecord(entry) && entry.type === "user" && entry.isSidechain !== true ? entry : null;
  } catch {
    return null;
  }
}

export async function readOpenedSkills(
  transcript: string,
  known: OpenedSkills | undefined,
  signal: AbortSignal,
): Promise<OpenedSkills> {
  const { size } = await stat(transcript);
  const previous = known?.transcript === transcript && known.readBytes <= size ? known : null;
  const names = new Map(previous?.names);
  const folders = new Map(previous?.folders);
  let readBytes = previous?.readBytes ?? 0;
  for await (const { line, byteLength, complete, offset } of readTranscriptLines(transcript, signal, readBytes, size)) {
    if (!complete) break;
    readBytes = offset + byteLength + 1;
    const entry = skillEntry(line);
    if (!entry) continue;
    const [block] = getArray(entry.message, "content");
    const [label, folder] = getString(block, "text")?.split("\n", 1)[0]?.split(SKILL_FOLDER_LABEL) ?? [];
    const opening = getString(entry, "sourceToolUseID") ?? getString(entry, "parentUuid");
    if (entry.isMeta === true && label === "" && folder && opening) folders.set(opening, folder);
    const name = openedSkill(entry);
    const id = getString(block, "tool_use_id") ?? getString(entry, "uuid");
    if (name && id) names.set(id, name);
  }
  return { transcript, readBytes, names, folders };
}

const exists = (path: string) => stat(path).then(Boolean, () => false);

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

async function windowsShell({ gitBash = "", path = "" }: ClaudeShellSearch): Promise<"bash" | "powershell"> {
  const candidates = /^(?:ba)?sh(?:\.exe)?$/iu.test(basename(gitBash)) ? [gitBash] : [];
  candidates.push("C:\\Program Files\\Git\\bin\\bash.exe", "C:\\Program Files (x86)\\Git\\bin\\bash.exe");
  for (const folder of path.split(delimiter)) {
    const found = await Promise.all(["git.exe", "git.cmd", "git.bat"].map((name) => exists(join(folder, name))));
    if (!found.includes(true)) continue;
    candidates.push(join(folder, "..", "bin", "bash.exe"));
    break;
  }
  for (const bash of candidates) if (await exists(bash)) return "bash";
  return "powershell";
}

const shellText = (text: string) => `'${text.replaceAll("'", "'\\''")}'`;
const powerShellText = (text: string) => `'${text.replace(/['\u2018-\u201B]/gu, "$&$&")}'`;
const encodedPowerShell = (script: string) => Buffer.from(script, "utf16le").toString("base64");
const windowsArgument = (text: string) => `"${text.replace(/(\\*)"/gu, '$1$1\\"').replace(/(\\+)$/u, "$1$1")}"`;

function shellScript({ id, root }: SkillHookTarget, event: string, command: string): string {
  const skipSubagent = `case "$openbot_input" in *'"hook_event_name":'*)
  case "\${openbot_input%%\\"hook_event_name\\":*}" in *'"agent_id":'*) exit 0;; esac;;
esac`;
  return `[ -e "$${REOPENED_SKILLS_VARIABLE}/${id}" ] && exit 0
openbot_input=$(cat)
${event === "SubagentStart" ? "" : skipSubagent}
export CLAUDE_PLUGIN_ROOT=${shellText(root)}
printf '%s\\n' "$openbot_input" 2>/dev/null | {
${command}
}
`;
}

function powerShellScript({ id, root }: SkillHookTarget, event: string, run: string): string {
  const skipSubagent = `$openbotEvent = $openbotInput.IndexOf('"hook_event_name":')
if ($openbotEvent -ge 0 -and $openbotInput.Substring(0, $openbotEvent).Contains('"agent_id":')) { exit 0 }`;
  return `if (Test-Path -LiteralPath "$env:${REOPENED_SKILLS_VARIABLE}/${id}") { exit 0 }
$OutputEncoding = New-Object System.Text.UTF8Encoding $false
$openbotInput = (New-Object System.IO.StreamReader([Console]::OpenStandardInput(), $OutputEncoding)).ReadToEnd()
${event === "SubagentStart" ? "" : skipSubagent}
$env:CLAUDE_PLUGIN_ROOT = ${powerShellText(root)}
${run}`;
}

function powerShellProcess([program = "", ...args]: string[]): string {
  const withProject = (text: string) =>
    `${powerShellText(text)}.Replace('\${CLAUDE_PROJECT_DIR}', "$env:CLAUDE_PROJECT_DIR")`;
  return `$openbotStart = New-Object System.Diagnostics.ProcessStartInfo
$openbotStart.FileName = ${withProject(program)}
$openbotStart.Arguments = ${withProject(args.map(windowsArgument).join(" "))}
$openbotStart.UseShellExecute = $false
$openbotStart.RedirectStandardInput = $true
$openbotProcess = [System.Diagnostics.Process]::Start($openbotStart)
$openbotBytes = $OutputEncoding.GetBytes($openbotInput)
$openbotProcess.StandardInput.BaseStream.Write($openbotBytes, 0, $openbotBytes.Length)
$openbotProcess.StandardInput.Close()
$openbotProcess.WaitForExit()
exit $openbotProcess.ExitCode`;
}

function nestedPowerShell(command: string): string {
  const script = `${command.replace(/\$\{(CLAUDE_PLUGIN_ROOT|CLAUDE_PROJECT_DIR)\}/gu, "$${env:$1}")}
$openbotSucceeded = $?
if ($LASTEXITCODE) { exit $LASTEXITCODE }
if (-not $openbotSucceeded) { exit 1 }`;
  return `$openbotInput | & (Get-Process -Id $PID).Path -NoProfile -NonInteractive -OutputFormat Text -EncodedCommand ${encodedPowerShell(script)}
exit $LASTEXITCODE`;
}

function restoredHook(hook: DynamicRecord, event: string, skill: SkillHookTarget): DynamicRecord {
  const command = getString(hook, "command");
  if (hook.type !== "command" || command === null) return hook;
  const script = `\${CLAUDE_PLUGIN_ROOT}/hooks/hook-${skill.scripts.length}.sh`;
  if (Array.isArray(hook.args)) {
    const call = [command, ...hook.args].map((text) => String(text).replace(ROOT_REFERENCE, () => skill.root));
    if (process.platform === "win32") {
      const text = powerShellScript(skill, event, powerShellProcess(call));
      const args = ["-NoProfile", "-NonInteractive", "-EncodedCommand", encodedPowerShell(text)];
      return { ...hook, command: "powershell", args };
    }
    skill.scripts.push(shellScript(skill, event, '"$@"'));
    return { ...hook, command: "sh", args: [script, ...call] };
  }
  if ((hook.shell ?? skill.defaultShell) === "powershell")
    return { ...hook, shell: "powershell", command: powerShellScript(skill, event, nestedPowerShell(command)) };
  skill.scripts.push(shellScript(skill, event, command));
  return { ...hook, shell: "bash", command: `. "${script}"` };
}

async function replaceFile(path: string, text: string): Promise<void> {
  if ((await readFile(path, "utf8").catch(() => null)) === text) return;
  const staged = `${path}.${randomUUID()}`;
  await writeFile(staged, text, { mode: 0o600 });
  await rename(staged, path);
}

export function isSkillHookPlugin({ path }: SdkPluginConfig): boolean {
  return basename(dirname(path)) === PLUGIN_FOLDER;
}

export async function restoredSkills(
  stateDirectory: string,
  configDirectory: string,
  shell: ClaudeShellSearch,
  opened: OpenedSkills,
  skipped: (error: unknown) => void,
): Promise<RestoredSkill[]> {
  const defaultShell = process.platform === "win32" ? await windowsShell(shell) : "bash";
  const skills = new Map<string, Set<string>>();
  for (const [opening, folder] of opened.folders) {
    const names = skills.get(folder) ?? new Set();
    const name = opened.names.get(opening);
    if (name) names.add(name);
    skills.set(folder, names);
  }
  const restored: RestoredSkill[] = [];
  for (const [folder, names] of skills) {
    try {
      const id = createHash("sha256").update(folder).digest("hex");
      const path = join(stateDirectory, PLUGIN_FOLDER, id);
      const root = (await skillHookRoot(folder, configDirectory)).replaceAll(sep, "/");
      if (await writeSkillHookPlugin(path, folder, { id, root, defaultShell, scripts: [] }))
        restored.push({ id, names: [...names], plugin: { type: "local", path } });
    } catch (error) {
      skipped(error);
    }
  }
  return restored;
}

async function writeSkillHookPlugin(path: string, folder: string, skill: SkillHookTarget): Promise<boolean> {
  const metadata = lenientSkillMetadata(await readFile(join(folder, "SKILL.md"), "utf8"));
  if (!metadata) throw new Error("The header of an opened skill is not valid.");
  const declared = getRecord(metadata, "hooks");
  if (!declared || metadata.context === "fork") return false;
  const hooks: Record<string, DynamicRecord[]> = {};
  for (const event of Object.keys(declared).filter((name) => !EVENTS_WITHOUT_SKILL_HOOKS.test(name))) {
    const groups = getArray(declared, event).flatMap((group) => {
      const own = getArray(group, "hooks").flatMap((hook) => (isRecord(hook) && !hook.once ? [hook] : []));
      const restored = own.map((hook) => restoredHook(hook, event, skill));
      return isRecord(group) && restored.length > 0 ? [{ ...group, hooks: restored }] : [];
    });
    if (groups.length > 0) hooks[event] = groups;
  }
  if (Object.keys(hooks).length === 0) return false;
  const manifest = { name: `openbot-skill-hooks-${skill.id.slice(0, 12)}` };
  for (const directory of [".claude-plugin", "hooks"])
    await mkdir(join(path, directory), { recursive: true, mode: 0o700 });
  await replaceFile(join(path, ".claude-plugin", "plugin.json"), JSON.stringify(manifest));
  for (const [index, text] of skill.scripts.entries()) await replaceFile(join(path, "hooks", `hook-${index}.sh`), text);
  await replaceFile(join(path, "hooks", "hooks.json"), JSON.stringify({ hooks }));
  return true;
}

export function reopenedSkillHooks(
  directory: string,
  skills: readonly RestoredSkill[],
  before: OpenedSkills | undefined,
): NonNullable<Options["hooks"]> {
  const typed = new Map<string, string | undefined>();
  const reopened = async (name: string | null, open = true) => {
    for (const { id, names } of skills) {
      if (!name || !names.includes(name)) continue;
      await mkdir(directory, { recursive: true, mode: 0o700 });
      await (open ? writeFile(join(directory, id), "", { mode: 0o600 }) : rm(join(directory, id), { force: true }));
    }
    return {};
  };
  const toolUse: HookCallback = async (input) =>
    input.hook_event_name === "PostToolUse" && !input.agent_id
      ? reopened(openedSkill({ toolUseResult: input.tool_response }))
      : {};
  const expansion: HookCallback = async (input) => {
    if (input.hook_event_name !== "UserPromptExpansion") return {};
    typed.set(input.command_name, input.prompt_id);
    return reopened(input.command_name);
  };
  const submit: HookCallback = async (input, _toolUseId, { signal }) => {
    const unchecked = [...typed.keys()].filter((name) => typed.get(name) !== input.prompt_id);
    if (unchecked.length === 0) return {};
    for (const name of unchecked) typed.delete(name);
    const opened = await readOpenedSkills(input.transcript_path, before, signal).catch(() => null);
    const open = [...(opened?.names ?? [])].flatMap(([id, name]) => (before?.names.has(id) ? [] : [name]));
    for (const name of unchecked) if (!open.includes(name)) await reopened(name, false);
    return {};
  };
  return {
    PostToolUse: [{ matcher: "Skill", hooks: [toolUse] }],
    UserPromptExpansion: [{ hooks: [expansion] }],
    UserPromptSubmit: [{ hooks: [submit] }],
  };
}
