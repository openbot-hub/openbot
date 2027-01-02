import { Effect, Fiber, Option, Schema } from "effect";
import { pooledWorker } from "./pooled-worker";

const READ_LIMIT_MS = 10_000;

const READ_WORKER_SOURCE = `
const { existsSync } = require("node:fs");
const { DatabaseSync } = require("node:sqlite");
const { parentPort } = require("node:worker_threads");

function read({ databasePath, busyTimeoutMs, queries }) {
  if (!existsSync(databasePath)) return { results: null };
  const database = new DatabaseSync(databasePath, { readOnly: true });
  try {
    database.exec("PRAGMA busy_timeout = " + busyTimeoutMs);
    if (!database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'credential'").get())
      return { results: null };
    return { results: queries.map(({ sql, values }) => database.prepare(sql).all(...values)) };
  } finally {
    database.close();
  }
}

parentPort.on("message", (request) => {
  let reply;
  try {
    reply = read(request);
  } catch (error) {
    reply = { error: String(error?.message ?? error) };
  }
  parentPort.postMessage(reply);
});
`;

const isReply = Schema.is(
  Schema.Struct({
    results: Schema.NullOr(Schema.Array(Schema.Array(Schema.Record(Schema.String, Schema.Unknown)))),
  }),
);

export class OpenCodeDatabaseHeld extends Schema.TaggedError<OpenCodeDatabaseHeld>()("OpenCodeDatabaseHeld", {
  message: Schema.String,
}) {}

const credentialWorker = pooledWorker(READ_WORKER_SOURCE, 1);
let heldReads = 0;

const databaseHeld = () =>
  new OpenCodeDatabaseHeld({ message: "The OpenCode database did not open in time. OpenBot reads it again later." });

export const readOpenCodeCredentialRows = Effect.fn("OpenCode.readCredentialRows")(function* (request: {
  readonly databasePath: string;
  readonly busyTimeoutMs: number;
  readonly queries: readonly { readonly sql: string; readonly values: readonly string[] }[];
}) {
  if (heldReads > 0) return yield* databaseHeld();
  const read = yield* Effect.forkDetach(
    credentialWorker(request, (reply) => (isReply(reply) ? reply : null)),
    { startImmediately: true },
  );
  const reply = yield* Fiber.join(read).pipe(Effect.timeoutOption(READ_LIMIT_MS));
  if (Option.isSome(reply)) return reply.value.results;
  heldReads += 1;
  read.addObserver(() => {
    heldReads -= 1;
  });
  return yield* databaseHeld();
});
