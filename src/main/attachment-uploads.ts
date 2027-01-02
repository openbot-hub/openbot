import { randomUUID } from "node:crypto";
import { mkdir, open, rename, rm } from "node:fs/promises";
import { join } from "node:path";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import type { DraftAttachment } from "@openbot/contracts/ipc";
import { ATTACHMENT_UPLOAD_PART_BYTES } from "@openbot/contracts/team-protocol/attachment-upload-parts-v1";
import { sourceText } from "@openbot/i18n/source";
import { Deferred, Effect, Exit } from "effect";
import { sanitizeName } from "../backend/attachment-files";
import { diskSpace } from "../backend/storage-usage";
import { type ArchiveOperationError, archiveCall, archiveFailure } from "./archive-effects";
import { FREE_SPACE_MARGIN_BYTES, sha256Hex, writeFully } from "./instance-transfer-chunks";

const IDLE_TTL_MS = 30 * 60_000;

interface Upload {
  id: string;
  owner: string;
  name: string;
  size: number;
  folder: string;
  path: string;
  received: Set<number>;
  writing: number;
  written: Deferred.Deferred<void> | null;
  timer: NodeJS.Timeout;
}

interface Finish {
  owner: string;
  draftId: string | null;
  aborted: boolean;
  result: Deferred.Deferred<DraftAttachment, ArchiveOperationError>;
}

const closed = () => archiveFailure(new Error(sourceText("error.attachment.uploadClosed")));
const invalidPart = () => archiveFailure(new Error(sourceText("error.attachment.uploadPartInvalid")));

const partCount = (size: number) => Math.ceil(size / ATTACHMENT_UPLOAD_PART_BYTES);
const partLength = (size: number, index: number) =>
  Math.min(ATTACHMENT_UPLOAD_PART_BYTES, size - index * ATTACHMENT_UPLOAD_PART_BYTES);

function receivedBytes({ received, size }: Upload): number {
  let bytes = 0;
  for (const index of received) bytes += partLength(size, index);
  return bytes;
}

export class AttachmentUploads {
  readonly #uploads = new Map<string, Upload>();
  readonly #finishes = new Map<string, Finish>();
  #ready: Deferred.Deferred<void, ArchiveOperationError> | null = null;

  constructor(
    private readonly directory: string,
    private readonly prepare: (path: string) => Effect.Effect<DraftAttachment, ArchiveOperationError>,
    private readonly discard: (draftId: string) => Effect.Effect<void>,
  ) {}

  readonly begin = Effect.fn("AttachmentUploads.begin")(function* (
    this: AttachmentUploads,
    input: { name: string; size: number },
    owner: string,
  ): Effect.fn.Return<{ uploadId: string; partBytes: number }, ArchiveOperationError> {
    if (input.size === 0)
      return yield* archiveFailure(new Error(sourceText("error.attachment.emptyFile", { name: input.name })));
    yield* this.prepareDirectory();
    const { freeBytes } = yield* diskSpace(this.directory);
    const waiting = [...this.#uploads.values()].reduce(
      (total, upload) => total + 2 * upload.size - receivedBytes(upload),
      0,
    );
    if (freeBytes !== null && freeBytes < waiting + 2 * input.size + FREE_SPACE_MARGIN_BYTES)
      return yield* archiveFailure(new Error(sourceText("error.attachment.serverNoSpace")));
    const own = [...this.#uploads.values()].filter((upload) => upload.owner === owner);
    if (own.length >= INPUT_LIMITS.messageAttachments)
      return yield* archiveFailure(
        new Error(sourceText("error.attachment.tooMany", { limit: INPUT_LIMITS.messageAttachments })),
      );
    const id = randomUUID();
    const folder = join(this.directory, id);
    const upload: Upload = {
      id,
      owner,
      name: input.name,
      size: input.size,
      folder,
      path: join(folder, "upload.part"),
      received: new Set(),
      writing: 0,
      written: null,
      timer: setTimeout(() => {
        if (this.#uploads.get(id) === upload && upload.writing === 0) void Effect.runPromise(this.#drop(upload));
        else upload.timer.refresh();
      }, IDLE_TTL_MS).unref(),
    };
    this.#uploads.set(id, upload);
    yield* archiveCall(async () => {
      await mkdir(folder, { mode: 0o700 });
      await (await open(upload.path, "wx", 0o600)).close();
    }).pipe(Effect.onError(() => this.#drop(upload)));
    return { uploadId: id, partBytes: ATTACHMENT_UPLOAD_PART_BYTES };
  }).bind(this);

  readonly writePart = Effect.fn("AttachmentUploads.writePart")(function* (
    this: AttachmentUploads,
    input: { uploadId: string; index: number; sha256: string },
    read: (limit: number) => Promise<Uint8Array>,
    owner: string,
  ): Effect.fn.Return<{ receivedBytes: number }, ArchiveOperationError> {
    const upload = yield* this.#own(input.uploadId, owner);
    if (!Number.isSafeInteger(input.index) || input.index < 0 || input.index >= partCount(upload.size))
      return yield* invalidPart();
    upload.timer.refresh();
    const length = partLength(upload.size, input.index);
    const bytes = yield* archiveCall(() => read(length));
    if (bytes.length !== length || sha256Hex(bytes) !== input.sha256) return yield* invalidPart();
    if (this.#uploads.get(upload.id) !== upload) return yield* closed();
    upload.writing++;
    yield* archiveCall(async () => {
      const handle = await open(upload.path, "r+");
      try {
        await writeFully(handle, bytes, input.index * ATTACHMENT_UPLOAD_PART_BYTES);
      } finally {
        await handle.close();
      }
    }).pipe(
      Effect.tap(() => Effect.sync(() => upload.received.add(input.index))),
      Effect.ensuring(
        Effect.sync(() => {
          upload.writing--;
          if (upload.writing > 0 || !upload.written) return;
          Deferred.doneUnsafe(upload.written, Effect.void);
          upload.written = null;
        }),
      ),
      Effect.uninterruptible,
    );
    upload.timer.refresh();
    return { receivedBytes: receivedBytes(upload) };
  }).bind(this);

  readonly finish = Effect.fn("AttachmentUploads.finish")(function* (
    this: AttachmentUploads,
    uploadId: string,
    owner: string,
  ): Effect.fn.Return<DraftAttachment, ArchiveOperationError> {
    const finished = this.#finishes.get(uploadId);
    if (finished && finished.owner === owner && !finished.aborted) return yield* Deferred.await(finished.result);
    const upload = yield* this.#own(uploadId, owner);
    if (upload.writing > 0) {
      upload.written ??= Deferred.makeUnsafe<void>();
      yield* Deferred.await(upload.written);
      return yield* this.finish(uploadId, owner);
    }
    if (upload.received.size !== partCount(upload.size)) return yield* invalidPart();
    this.#uploads.delete(upload.id);
    clearTimeout(upload.timer);
    const finish: Finish = { owner, draftId: null, aborted: false, result: Deferred.makeUnsafe() };
    this.#finishes.set(upload.id, finish);
    const named = join(upload.folder, sanitizeName(upload.name));
    return yield* archiveCall(() => rename(upload.path, named)).pipe(
      Effect.andThen(this.prepare(named)),
      Effect.ensuring(this.#removeFolder(upload)),
      Effect.onExit((exit) =>
        Effect.suspend(() => {
          Deferred.doneUnsafe(finish.result, exit);
          if (Exit.isSuccess(exit) && !finish.aborted) {
            finish.draftId = exit.value.id;
            setTimeout(() => this.#finishes.delete(upload.id), IDLE_TTL_MS).unref();
            return Effect.void;
          }
          this.#finishes.delete(upload.id);
          return Exit.isSuccess(exit) ? this.discard(exit.value.id) : Effect.void;
        }),
      ),
      Effect.uninterruptible,
    );
  }).bind(this);

  readonly abort = Effect.fn("AttachmentUploads.abort")(function* (
    this: AttachmentUploads,
    uploadId: string,
    owner: string,
  ) {
    const upload = this.#uploads.get(uploadId);
    if (upload && upload.owner === owner) return yield* this.#drop(upload);
    const finish = this.#finishes.get(uploadId);
    if (!finish || finish.owner !== owner || finish.aborted) return;
    finish.aborted = true;
    if (finish.draftId === null) return;
    this.#finishes.delete(uploadId);
    yield* this.discard(finish.draftId);
  }).bind(this);

  readonly prepareDirectory = Effect.fn("AttachmentUploads.prepareDirectory")(function* (this: AttachmentUploads) {
    if (this.#ready) return yield* Deferred.await(this.#ready);
    const ready = Deferred.makeUnsafe<void, ArchiveOperationError>();
    this.#ready = ready;
    yield* archiveCall(async () => {
      await rm(this.directory, { recursive: true, force: true });
      await mkdir(this.directory, { recursive: true, mode: 0o700 });
    }).pipe(
      Effect.onExit((exit) =>
        Effect.sync(() => {
          if (Exit.isFailure(exit)) this.#ready = null;
          Deferred.doneUnsafe(ready, exit);
        }),
      ),
      Effect.uninterruptible,
    );
  }).bind(this);

  #own(uploadId: string, owner: string): Effect.Effect<Upload, ArchiveOperationError> {
    const upload = this.#uploads.get(uploadId);
    return upload && upload.owner === owner ? Effect.succeed(upload) : Effect.fail(closed());
  }

  #drop(upload: Upload) {
    this.#uploads.delete(upload.id);
    clearTimeout(upload.timer);
    return this.#removeFolder(upload);
  }

  #removeFolder(upload: Upload) {
    return archiveCall(() => rm(upload.folder, { recursive: true, force: true })).pipe(Effect.ignore);
  }
}
