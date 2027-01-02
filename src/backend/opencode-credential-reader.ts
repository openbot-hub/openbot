import { Effect, Fiber, Option, Schema } from "effect";
import { pooledWorker } from "./pooled-worker";

const READ_LIMIT_MS = 10_000;

const READ_WORKER_SOURCE = `
const { existsSync, readFileSync } = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const { parentPort } = require("node:worker_threads");

function readText(path) {
  try {
    return readFileSync(path, "utf8");
  } catch (error) {
    if (error?.code === "ENOENT") return null;
    throw error;
  }
}

function readRows({ databasePath, busyTimeoutMs, queries }) {
  if (!databasePath || !existsSync(databasePath)) return null;
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    database.exec("PRAGMA busy_timeout = " + busyTimeoutMs);
    if (!database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'credential'").get())
      return null;
    return queries.map(({ sql, values }) => database.prepare(sql).all(...values));
  } finally {
    database.close();
  }
}

parentPort.on("message", (request) => {
  let reply;
  try {
    reply = { authText: request.authFile ? readText(request.authFile) : null, results: readRows(request) };
  } catch (error) {
    reply = { error: String(error?.message ?? error) };
  }
  parentPort.postMessage(reply);
});
`;

const isReply = Schema.is(
  Schema.Struct({
    authText: Schema.NullOr(Schema.String),
    results: Schema.NullOr(Schema.Array(Schema.Array(Schema.Record(Schema.String, Schema.Unknown)))),
  }),
);

export class OpenCodeDatabaseHeld extends Schema.TaggedError<OpenCodeDatabaseHeld>()("OpenCodeDatabaseHeld", {
  message: Schema.String,
}) {}

const credentialWorker = pooledWorker(READ_WORKER_SOURCE, 1);
let heldReads = 0;

const databaseHeld = () =>
  new OpenCodeDatabaseHeld({ message: "The OpenCode sign-in did not open in time. OpenBot reads it again later." });

export const readOpenCodeCredentials = Effect.fn("OpenCode.readCredentials")(function* (request: {
  readonly authFile?: string;
  readonly databasePath: string | null;
  readonly busyTimeoutMs: number;
  readonly queries: readonly { readonly sql: string; readonly values: readonly string[] }[];
}) {
  if (heldReads > 0) return yield* databaseHeld();
  const read = yield* Effect.forkDetach(
    credentialWorker(request, (reply) => (isReply(reply) ? reply : null)),
    { startImmediately: true },
  );
  const reply = yield* Fiber.join(read).pipe(Effect.timeoutOption(READ_LIMIT_MS));
  if (Option.isSome(reply)) return reply.value;
  heldReads += 1;
  read.addObserver(() => {
    heldReads -= 1;
  });
  return yield* databaseHeld();
});
