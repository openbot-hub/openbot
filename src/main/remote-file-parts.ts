import { randomUUID } from "node:crypto";
import { type FileHandle, open, rename, rm, statfs } from "node:fs/promises";
import { dirname, join } from "node:path";
import {
  ATTACHMENT_RANGE_MAX_BYTES,
  type AttachmentByteRange,
} from "@openbot/contracts/team-protocol/attachment-ranges-v1";
import { sourceText } from "@openbot/i18n/source";
import { Clock, Effect, Schedule } from "effect";
import { readFully, sha256Hex, writeFully } from "./instance-transfer-chunks";
import { RemoteProtocolError, RemoteRequestError } from "./remote-server-errors";
import { type RemoteFileProgress, RemoteWorkflowError, remoteCall } from "./remote-service-effects";
import { isUploadStall } from "./team-webrtc-file-transfer";

const PART_RETRIES = 3;
export const STALLED_PART_RETRIES = 1;
const PROGRESS_INTERVAL_MS = 200;
const LOST_CONNECTION_MS = 15 * 60_000;
const RELAY_WAIT_MS = 60_000;
const LOST_CONNECTION_STATUSES = new Set([408, 429, 502, 503, 504]);
const RESUME_SCHEDULE = Schedule.min([Schedule.exponential("1 second"), Schedule.spaced("15 seconds")]);

export class RelayFileTooLarge extends Error {
  constructor() {
    super(sourceText("error.remote.relayFileTooLarge"));
  }
}

function isRefusal(error: unknown): boolean {
  if (!(error instanceof RemoteWorkflowError)) return false;
  const { cause } = error;
  return (
    cause instanceof RemoteProtocolError ||
    cause instanceof RelayFileTooLarge ||
    (cause instanceof RemoteRequestError &&
      cause.status >= 400 &&
      cause.status < 500 &&
      cause.status !== 408 &&
      cause.status !== 429)
  );
}

export function isStall(error: unknown): boolean {
  return error instanceof RemoteWorkflowError && isUploadStall(error.cause);
}

export function retryPart<A, E, R>(part: Effect.Effect<A, E, R>, stallRetries = PART_RETRIES): Effect.Effect<A, E, R> {
  let stalls = 0;
  return part.pipe(
    Effect.retry({
      times: PART_RETRIES,
      schedule: Schedule.exponential("1 second"),
      while: (error) => !isRefusal(error) && (!isStall(error) || stalls++ < stallRetries),
    }),
  );
}

export function resumePart<A, E, R>(part: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> {
  return Effect.suspend(() => {
    let answers = 0;
    let lostSince: number | null = null;
    let relaySince: number | null = null;
    return part.pipe(
      Effect.retry({
        schedule: RESUME_SCHEDULE,
        while: (error) =>
          Effect.map(Clock.currentTimeMillis, (now) => {
            const cause = error instanceof RemoteWorkflowError ? error.cause : error;
            if (cause instanceof RelayFileTooLarge) {
              relaySince ??= now;
              return now - relaySince < RELAY_WAIT_MS;
            }
            if (isRefusal(error)) return false;
            if (cause instanceof RemoteRequestError && !LOST_CONNECTION_STATUSES.has(cause.status))
              return answers++ < PART_RETRIES;
            lostSince ??= now;
            return now - lostSince < LOST_CONNECTION_MS;
          }),
      }),
    );
  });
}

const requireSpace = (folder: string, size: number) =>
  remoteCall(() => statfs(folder)).pipe(
    Effect.filterOrFail(
      ({ bavail, bsize }) => bavail * bsize >= size,
      () => new RemoteWorkflowError({ cause: new Error(sourceText("error.kind.storage")) }),
    ),
  );

export function progressReporter(size: number, report: ((sent: number, total: number) => void) | undefined) {
  let reported = -1;
  let reportedAt = 0;
  return (sent: number, force = false, restarted = false) => {
    if (!report || (sent <= reported && !restarted)) return;
    const now = Date.now();
    if (!force && now - reportedAt < PROGRESS_INTERVAL_MS) return;
    reported = sent;
    reportedAt = now;
    report(Math.min(sent, size), size);
  };
}

function withFile<A, R>(
  path: string,
  flags: "r" | "wx",
  use: (file: FileHandle) => Effect.Effect<A, RemoteWorkflowError, R>,
): Effect.Effect<A, RemoteWorkflowError, R> {
  return Effect.acquireUseRelease(
    remoteCall(() => open(path, flags, 0o600)),
    use,
    (file) => remoteCall(() => file.close()).pipe(Effect.ignore),
  );
}

export function sendFileInParts<R>(
  file: { path: string; size: number; partBytes: number },
  send: (
    part: { index: number; sha256: string },
    bytes: Uint8Array,
    onProgress: (sent: number) => void,
  ) => Effect.Effect<void, RemoteWorkflowError, R>,
  onProgress?: (sent: number, total: number) => void,
): Effect.Effect<void, RemoteWorkflowError, R> {
  return withFile(file.path, "r", (handle) =>
    Effect.gen(function* () {
      const report = progressReporter(file.size, onProgress);
      const buffer = Buffer.allocUnsafe(Math.min(file.partBytes, file.size));
      report(0, true);
      for (let position = 0; position < file.size; position += file.partBytes) {
        const length = Math.min(file.partBytes, file.size - position);
        const bytes = yield* remoteCall(() => readFully(handle, buffer, position, length));
        yield* resumePart(
          send({ index: position / file.partBytes, sha256: sha256Hex(bytes) }, bytes, (sent) =>
            report(position + Math.min(sent, length)),
          ),
        );
        report(position + length, true);
      }
    }),
  );
}

export function saveRangesTo<R>(
  destination: string,
  size: number,
  read: (range: AttachmentByteRange, progress: RemoteFileProgress) => Effect.Effect<Uint8Array, RemoteWorkflowError, R>,
  onProgress?: (received: number, total: number) => void,
): Effect.Effect<void, RemoteWorkflowError, R> {
  return Effect.suspend(() => {
    const partial = join(dirname(destination), `.openbot-save-${randomUUID()}.tmp`);
    const save = withFile(partial, "wx", (handle) =>
      Effect.gen(function* () {
        const report = progressReporter(size, onProgress);
        report(0, true);
        for (let start = 0; start < size; start += ATTACHMENT_RANGE_MAX_BYTES) {
          const length = Math.min(ATTACHMENT_RANGE_MAX_BYTES, size - start);
          const progress = { size: length, onProgress: (received: number) => report(start + received) };
          const part = read({ start, length }, progress).pipe(
            Effect.filterOrFail(
              (received) => received.byteLength === length,
              () =>
                new RemoteWorkflowError({
                  cause: new RemoteRequestError(500, sourceText("error.attachment.uploadPartInvalid")),
                }),
            ),
          );
          const bytes = yield* start === 0 ? retryPart(part) : resumePart(part);
          yield* remoteCall(() => writeFully(handle, bytes, start));
          report(start + length, true);
        }
      }),
    ).pipe(
      Effect.andThen(remoteCall(() => rename(partial, destination))),
      Effect.onError(() => remoteCall(() => rm(partial, { force: true })).pipe(Effect.ignore)),
    );
    return requireSpace(dirname(destination), size).pipe(Effect.andThen(save));
  });
}
