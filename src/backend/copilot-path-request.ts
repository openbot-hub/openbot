import { existsSync } from "node:fs";
import { resolve } from "node:path";
import type { RequestPermissionRequest } from "@agentclientprotocol/sdk";
import { getString, isRecord } from "./protocol";

const UNTRUSTED_PATHS_TITLE = "Access paths outside trusted directories";
const PATH_SEPARATOR = ", ";
const UNCLEAR_PATH = /^$|^\s|\s$|^~|[\\$*?[\]{}'"`\n]|(?:^|\/)\.\.(?:\/|$)/u;
const MAX_LISTED_PATHS = 16;
const MAX_RESOLVED_PATHS = 64;

export function copilotReadPaths(toolCall: RequestPermissionRequest["toolCall"], cwd: string): string[] {
  const list = isRecord(toolCall.rawInput) ? getString(toolCall.rawInput, "path") : null;
  if (toolCall.title !== UNTRUSTED_PATHS_TITLE || list === null) return [];
  const listed = list.split(PATH_SEPARATOR);
  if (listed.length > MAX_LISTED_PATHS || listed.some((path) => UNCLEAR_PATH.test(path))) return [];
  const reached = reachedPaths(listed, cwd);
  return reached === null || separatorIsInName(listed, reached.folders) ? [] : reached.paths;
}

function reachedPaths(listed: readonly string[], cwd: string): { paths: string[]; folders: string[] } | null {
  const paths = new Set<string>();
  const folders = [cwd];
  for (const folder of folders) {
    for (const entry of listed) {
      const path = resolve(folder, entry);
      if (paths.has(path)) continue;
      if (paths.size === MAX_RESOLVED_PATHS) return null;
      paths.add(path);
      if (path !== cwd && isFolder(path)) folders.push(path);
    }
  }
  return { paths: [...paths], folders };
}

function separatorIsInName(listed: readonly string[], folders: readonly string[]): boolean {
  return listed.some((_, start) =>
    listed.slice(start + 1).some((last, offset) => {
      const [nameEnd = ""] = last.split("/", 1);
      const name = [...listed.slice(start, start + 1 + offset), nameEnd].join(PATH_SEPARATOR);
      return folders.some((folder) => existsSync(resolve(folder, name)));
    }),
  );
}

function isFolder(path: string): boolean {
  return existsSync(`${path}/.`);
}
