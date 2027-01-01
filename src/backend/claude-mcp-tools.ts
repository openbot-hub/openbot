import { lstat, readFile, realpath } from "node:fs/promises";
import { basename, dirname, join, resolve } from "node:path";
import { resolveSettings, type SettingSource } from "@anthropic-ai/claude-agent-sdk";
import { ToolSchema } from "@modelcontextprotocol/sdk/types.js";
import { type DynamicRecord, isDynamicRecord } from "@openbot/contracts/runtime-values";
import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import { z } from "zod";
import { isMissingFileError } from "./file-errors";

const logger = createOpenBotLogger("claude-mcp-tools");

const CLAUDE_TOOL = ToolSchema.extend({
  inputSchema: z.looseObject({
    type: z.literal("object"),
    properties: z.record(z.string(), z.union([z.boolean(), z.looseObject({})])).optional(),
    required: z.array(z.string()).optional(),
  }),
  outputSchema: z.looseObject({}).optional(),
});

export function claudeAcceptsMcpTool(tool: unknown, nullMeansUnset: boolean): boolean {
  return CLAUDE_TOOL.safeParse(nullMeansUnset && isDynamicRecord(tool) ? withUnsetNulls(tool) : tool).success;
}

function withUnsetNulls(tool: DynamicRecord): DynamicRecord {
  return withoutNulls({
    ...tool,
    inputSchema: withoutNulls(tool.inputSchema),
    annotations: withoutNulls(tool.annotations),
    execution: withoutNulls(tool.execution),
    icons: Array.isArray(tool.icons) ? tool.icons.map(withoutNulls) : tool.icons,
  });
}

function withoutNulls<T>(value: T): T | DynamicRecord {
  return isDynamicRecord(value)
    ? Object.fromEntries(Object.entries(value).filter(([, field]) => field !== null))
    : value;
}

function withParents(folder: string): string[] {
  const parent = dirname(folder);
  return parent === folder ? [folder] : [folder, ...withParents(parent)];
}

function unlessMissing<T>(read: () => Promise<T>, missing: T) {
  return Effect.tryPromise(read).pipe(
    Effect.catch((error) => (isMissingFileError(error.cause) ? Effect.succeed(missing) : Effect.fail(error))),
  );
}

const SERVER_RULES = /"(?:allowedMcpServers|deniedMcpServers|policyHelper)"/u;
const GITDIR_LINE = /^gitdir:\s*(.+)$/mu;
const NO_WORKTREE_ROOTS: readonly string[] = [];

const gitWorktreeRoots = Effect.fn("gitWorktreeRoots")(function* (folder: string) {
  const dotGit = join(folder, ".git");
  const entry = yield* unlessMissing(() => lstat(dotGit), null);
  if (entry === null || entry.isDirectory()) return NO_WORKTREE_ROOTS;
  if (!entry.isFile()) return yield* Effect.fail(new Error("Unsupported .git entry."));
  const text = yield* Effect.tryPromise(() => readFile(dotGit, "utf8"));
  const target = GITDIR_LINE.exec(text)?.[1]?.trim();
  if (!target) return yield* Effect.fail(new Error("Invalid .git file."));
  const gitDir = resolve(folder, target);
  const commonRef = yield* unlessMissing(() => readFile(join(gitDir, "commondir"), "utf8"), null);
  const commonDir = commonRef?.trim()
    ? resolve(gitDir, commonRef.trim())
    : basename(dirname(gitDir)) === "worktrees"
      ? dirname(dirname(gitDir))
      : null;
  if (!commonDir) return yield* Effect.fail(new Error("Unknown git common directory."));
  const mainRoot = dirname(commonDir);
  const realMainRoot = yield* Effect.tryPromise(() => realpath(mainRoot));
  return [mainRoot, realMainRoot];
});

export const claudeHasMcpServerRules = Effect.fn("claudeHasMcpServerRules")(
  function* (cwd: string, configDirectory: string, settingSources: SettingSource[]) {
    const folders = settingSources.includes("local")
      ? [...new Set([cwd, yield* Effect.tryPromise(() => realpath(cwd))].flatMap(withParents))]
      : [];
    const worktreeRoots = yield* Effect.forEach(folders, gitWorktreeRoots);
    const localFolders = [...new Set([...folders, ...worktreeRoots.flat().flatMap(withParents)])];
    const paths = [
      ...(settingSources.includes("user") ? [join(configDirectory, "settings.json")] : []),
      join(configDirectory, "remote-settings.json"),
      ...localFolders.map((folder) => join(folder, ".claude", "settings.local.json")),
    ];
    const files = yield* Effect.forEach(paths, (path) => unlessMissing(() => readFile(path, "utf8"), ""));
    const { sources } = yield* Effect.tryPromise(() => resolveSettings({ cwd, settingSources }));
    return [...files, JSON.stringify(sources)].some((text) => SERVER_RULES.test(text));
  },
  Effect.catch(() =>
    Effect.sync(() => {
      logger.warn("OpenBot could not read the Claude rules for MCP servers.");
      return true;
    }),
  ),
);

const LOOPBACK_HOST = "127.0.0.1";
const PROXY_VARIABLES = ["HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY"];

export function claudeLoopbackBypass(value: (name: string) => string | undefined): Record<string, string> {
  const either = (name: string) => value(name.toLowerCase())?.trim() || value(name)?.trim();
  if (!PROXY_VARIABLES.some(either)) return {};
  const hosts =
    either("NO_PROXY")
      ?.split(/[\s,]+/u)
      .filter(Boolean) ?? [];
  if (hosts.includes("*")) return {};
  const direct = [...new Set([...hosts, LOOPBACK_HOST])].join(",");
  return { no_proxy: direct, NO_PROXY: direct };
}
