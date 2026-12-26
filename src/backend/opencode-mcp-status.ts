import { randomUUID } from "node:crypto";
import { readdir, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sourceText } from "@openbot/i18n/source";
import { Effect, Option, Schema } from "effect";
import { causeHelpers } from "./effect-boundary";
import type { OpenCodePlugin } from "./opencode-plugin";
import { realPaths } from "./path-containment";

const PLUGIN_ID = "openbot-mcp-status";

const STATUS_FOLDER_ENV = "OPENBOT_OPENCODE_MCP_STATUS";

const SIGN_IN_REASON = "HTTP 401";

const UNKNOWN_REASON = "OpenCode could not connect";

export const OPENCODE_MCP_STATUS_PLUGIN: OpenCodePlugin = {
  id: PLUGIN_ID,
  source: `import { randomUUID } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const knownReason = /\\bHTTP \\d{3}\\b|\\b(?:ECONNREFUSED|ECONNRESET|ENOTFOUND|EAI_AGAIN|EHOSTUNREACH|ENETUNREACH)\\b|\\btimed out\\b/;
const reasonOf = (status) => {
  if (status.status === "needs_auth") return ${JSON.stringify(SIGN_IN_REASON)};
  if (status.status !== "failed") return null;
  const error = String(status.error);
  if (error.includes(${JSON.stringify(sourceText("error.backend.mcpSignInRequired"))})) return ${JSON.stringify(SIGN_IN_REASON)};
  return knownReason.exec(error)?.[0] ?? ${JSON.stringify(UNKNOWN_REASON)};
};
export default {
  id: ${JSON.stringify(PLUGIN_ID)},
  async setup(context) {
    const folder = process.env.${STATUS_FOLDER_ENV};
    const directory = context.location?.directory;
    if (!folder || !directory) return;
    const file = join(folder, randomUUID() + ".json");
    const save = async () => {
      const { data } = await context.mcp.list({});
      const servers = data.map(({ name, status }) => ({ name, reason: reasonOf(status) }));
      mkdirSync(folder, { recursive: true, mode: 0o700 });
      writeFileSync(file + ".tmp", JSON.stringify({ directory, at: Date.now(), servers }), { mode: 0o600 });
      renameSync(file + ".tmp", file);
    };
    const follow = async () => {
      for await (const event of context.event.subscribe({ types: ["mcp.status.changed"] }))
        if (event.location?.directory === directory) await save().catch(() => {});
    };
    void follow().catch(() => {});
  },
};
`,
};

const FolderStatus = Schema.fromJsonString(
  Schema.Struct({
    directory: Schema.String,
    at: Schema.Number,
    servers: Schema.Array(Schema.Struct({ name: Schema.String, reason: Schema.NullOr(Schema.String) })),
  }),
);

class OpenCodeMcpStatusFailed extends Schema.TaggedError<OpenCodeMcpStatusFailed>()("OpenCodeMcpStatusFailed", {
  cause: Schema.Defect(),
}) {}

const { io } = causeHelpers(OpenCodeMcpStatusFailed);

export interface OpenCodeMcpStatus {
  readonly env: Readonly<Record<string, string>>;
  readonly failures: (cwd: string) => Effect.Effect<ReadonlyMap<string, string>>;
  readonly remove: Effect.Effect<void>;
}

export function openCodeMcpStatus(): OpenCodeMcpStatus {
  const folder = join(tmpdir(), `openbot-opencode-mcp-${randomUUID()}`);
  const readStatus = (name: string) =>
    io(() => readFile(join(folder, name), "utf8")).pipe(
      Effect.map(Schema.decodeUnknownOption(FolderStatus)),
      Effect.orElseSucceed(() => Option.none()),
    );
  const failures = Effect.fn("OpenCodeMcpStatus.failures")(function* (cwd: string) {
    const files = yield* io(() => readdir(folder)).pipe(Effect.orElseSucceed((): string[] => []));
    const statuses = yield* Effect.forEach(
      files.filter((name) => name.endsWith(".json")),
      readStatus,
      { concurrency: 8 },
    );
    const paths = realPaths(cwd);
    const newest = statuses
      .flatMap((status) => (Option.isSome(status) ? [status.value] : []))
      .filter(({ directory }) => realPaths(directory).some((path) => paths.includes(path)))
      .sort((left, right) => left.at - right.at);
    const reasons = new Map(
      newest.flatMap(({ servers }) => servers.map(({ name, reason }) => [name, reason] as const)),
    );
    return new Map([...reasons].flatMap(([name, reason]) => (reason === null ? [] : [[name, reason] as const])));
  });
  return {
    env: { [STATUS_FOLDER_ENV]: folder },
    failures,
    remove: io(() => rm(folder, { recursive: true, force: true })).pipe(Effect.ignore),
  };
}
