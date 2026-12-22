import type { Dirent } from "node:fs";
import { readdir, rm } from "node:fs/promises";
import { homedir } from "node:os";
import { isAbsolute, join, relative, resolve } from "node:path";
import type { AgentProviderId } from "@openbot/contracts/ipc";
import { Effect } from "effect";
import { piAgentDirectory } from "../process-confinement";

export type SessionHistoryEnvironment = Readonly<Record<string, string | undefined>>;

const CLAUDE_SESSION_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,127}$/;

export function sessionHistoryInFiles(provider: AgentProviderId): boolean {
  return provider === "claude" || provider === "pi";
}

export function deleteSessionHistoryFiles(
  provider: AgentProviderId,
  externalSessionId: string,
  environments: readonly SessionHistoryEnvironment[],
): Effect.Effect<boolean, Error> {
  return Effect.tryPromise({
    try: () =>
      provider === "claude"
        ? deleteClaudeTranscript(externalSessionId, environments)
        : provider === "pi"
          ? deletePiSession(externalSessionId, environments)
          : Promise.resolve(false),
    catch: (cause) => (cause instanceof Error ? cause : new Error(String(cause))),
  });
}

async function deleteClaudeTranscript(
  sessionId: string,
  environments: readonly SessionHistoryEnvironment[],
): Promise<boolean> {
  if (!CLAUDE_SESSION_ID.test(sessionId)) return false;
  const roots = new Set(environments.map((environment) => claudeConfigDirectory(environment)));
  for (const root of roots) {
    const projects = join(root, "projects");
    for (const folder of await foldersIn(projects)) {
      await rm(join(projects, folder, `${sessionId}.jsonl`), { force: true });
      await rm(join(projects, folder, sessionId), { recursive: true, force: true });
    }
  }
  return true;
}

async function deletePiSession(sessionFile: string, environments: readonly SessionHistoryEnvironment[]) {
  if (!isAbsolute(sessionFile) || !sessionFile.endsWith(".jsonl")) return false;
  const target = resolve(sessionFile);
  const inPiSessions = environments.some((environment) => {
    const path = relative(join(piAgentDirectory(environment), "sessions"), target);
    return path !== "" && !path.startsWith("..") && !isAbsolute(path);
  });
  if (!inPiSessions) return false;
  await rm(target, { force: true });
  return true;
}

function claudeConfigDirectory(environment: SessionHistoryEnvironment): string {
  return environment.CLAUDE_CONFIG_DIR?.trim() || join(homedir(), ".claude");
}

async function foldersIn(path: string): Promise<string[]> {
  let entries: Dirent[];
  try {
    entries = await readdir(path, { withFileTypes: true });
  } catch (error) {
    if (error instanceof Error && "code" in error && error.code === "ENOENT") return [];
    throw error;
  }
  return entries.filter((entry) => entry.isDirectory()).map((entry) => entry.name);
}
