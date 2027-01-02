import { constants, type Stats } from "node:fs";
import { type FileHandle, lstat, open, realpath } from "node:fs/promises";
import { isAbsolute, resolve } from "node:path";
import { DASHBOARD_PAGE_LIMITS } from "@openbot/contracts/ipc";
import { isPathInside } from "../path-containment";

/** Worst-case UTF-8 bytes for a page at the character limit (4 bytes per character). */
export const DASHBOARD_PAGE_FILE_MAX_BYTES = 4 * DASHBOARD_PAGE_LIMITS.html;
const FILE_ERROR_CODES = [
  "bad-file-path",
  "no-workspace",
  "file-outside-workspace",
  "file-missing",
  "file-unreadable",
  "not-regular-file",
  "file-too-large",
  "invalid-utf8",
  "content-too-large",
] as const;

export type DashboardPageFileErrorCode = (typeof FILE_ERROR_CODES)[number];

export class DashboardPageFileError extends Error {
  readonly code: DashboardPageFileErrorCode;

  constructor(code: DashboardPageFileErrorCode) {
    super(`Dashboard page HTML file refused: ${code}.`);
    this.name = "DashboardPageFileError";
    this.code = code;
  }
}

function errorCode(error: unknown, fallback: DashboardPageFileErrorCode): DashboardPageFileErrorCode {
  if (!(error instanceof Error) || !("code" in error)) return fallback;
  return error.code === "ENOENT" || error.code === "ENOTDIR" ? "file-missing" : fallback;
}

/**
 * Read one UTF-8 HTML file from inside an agent workspace.
 *
 * The resolved path is checked against the real workspace root, opened with O_NOFOLLOW, and the
 * opened handle's dev/ino identity is compared with the pre-open metadata before reading from the
 * handle only. Node has no openat2/RESOLVE_BENEATH, so a concurrent writer swapping an intermediate
 * directory between realpath and open is still a residual race; identity and post-open realpath
 * checks reject the observed swaps, but a future native helper should close that window fully.
 */
export async function readDashboardPageHtmlFile(workspacePath: string, htmlFile: string): Promise<string> {
  if (htmlFile.trim().length === 0 || htmlFile.includes("\0")) throw new DashboardPageFileError("bad-file-path");
  let workspaceRoot: string;
  try {
    workspaceRoot = await realpath(workspacePath);
  } catch {
    throw new DashboardPageFileError("no-workspace");
  }
  const candidate = isAbsolute(htmlFile) ? resolve(htmlFile) : resolve(workspaceRoot, htmlFile);
  let resolved: string;
  try {
    resolved = await realpath(candidate);
  } catch (error) {
    throw new DashboardPageFileError(errorCode(error, "file-unreadable"));
  }
  if (resolved === workspaceRoot || !isPathInside(workspaceRoot, resolved)) {
    throw new DashboardPageFileError("file-outside-workspace");
  }
  let before: Stats;
  try {
    before = await lstat(resolved);
  } catch (error) {
    throw new DashboardPageFileError(errorCode(error, "file-unreadable"));
  }
  if (before.isSymbolicLink() || !before.isFile()) throw new DashboardPageFileError("not-regular-file");

  let handle: FileHandle;
  try {
    handle = await open(resolved, constants.O_RDONLY | constants.O_NOFOLLOW);
  } catch (error) {
    throw new DashboardPageFileError(errorCode(error, "file-unreadable"));
  }
  try {
    const opened = await handle.stat();
    const reopenedPath = await realpath(resolved).catch(() => null);
    if (!opened.isFile() || opened.dev !== before.dev || opened.ino !== before.ino || reopenedPath !== resolved) {
      throw new DashboardPageFileError("file-unreadable");
    }
    const chunks: Buffer[] = [];
    let total = 0;
    const buffer = Buffer.allocUnsafe(65_536);
    while (true) {
      const { bytesRead } = await handle.read(buffer, 0, buffer.length, null);
      if (bytesRead === 0) break;
      total += bytesRead;
      if (total > DASHBOARD_PAGE_FILE_MAX_BYTES) throw new DashboardPageFileError("file-too-large");
      chunks.push(Buffer.from(buffer.subarray(0, bytesRead)));
    }
    let text: string;
    try {
      // Preserve a leading UTF-8 BOM so the string matches the file's characters (and byte digest).
      text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(Buffer.concat(chunks, total));
    } catch {
      throw new DashboardPageFileError("invalid-utf8");
    }
    if (text.length > DASHBOARD_PAGE_LIMITS.html) throw new DashboardPageFileError("content-too-large");
    return text;
  } finally {
    await handle.close().catch(() => undefined);
  }
}
