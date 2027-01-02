import { createHash, randomUUID, webcrypto } from "node:crypto";
import { type BigIntStats, constants, realpath as realpathByPathParts } from "node:fs";
import {
  chmod,
  copyFile,
  type FileHandle,
  link,
  lstat,
  mkdir,
  open,
  readdir,
  readFile,
  realpath,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative } from "node:path";
import { attachmentMimeTypeForName, isSupportedAttachmentName } from "@openbot/contracts/attachment-files";
import { ATTACHMENT_LIMITS, INPUT_LIMITS, LOADED_FILE_LIMITS } from "@openbot/contracts/input-limits";
import type {
  AttachmentDataInput,
  AttachmentKind,
  AttachmentPreviewKind,
  AttachmentSummary,
  QueueDelivery,
} from "@openbot/contracts/ipc";
import { isDynamicRecord } from "@openbot/contracts/runtime-values";
import { sourceText } from "@openbot/i18n/source";
import { Effect, Option, Result, Schema, Semaphore } from "effect";
import { isHeldTargetError } from "./atomic-json-file";
import { type AttachmentOperationError, attachmentCall, attachmentFailure } from "./attachment-effects";
import { errorCode } from "./database/database-rows";
import { sha256File } from "./file-hash";
import { fsPromisesWithoutAsarArchives, fsWithoutAsarArchives } from "./fs-without-asar-archives";
import { ImageSizeMemory } from "./image-header-size";
import { canonicalPathPreservingHardLink, isWithin, isWrittenWithin } from "./workspace-paths";

const ASAR_ARCHIVE_SEGMENT = /(?:^|[\\/])[^\\/]+\.asar(?:$|[\\/])/iu;

function hasAsarArchiveSegment(path: string): boolean {
  return ASAR_ARCHIVE_SEGMENT.test(path);
}

function copyFileSafe(source: string, target: string, mode?: number): Promise<void> {
  if (hasAsarArchiveSegment(source) || hasAsarArchiveSegment(target)) {
    return fsPromisesWithoutAsarArchives.copyFile(source, target, mode);
  }
  return copyFile(source, target, mode);
}

function openReadSafe(path: string): Promise<FileHandle> {
  return hasAsarArchiveSegment(path) ? fsPromisesWithoutAsarArchives.open(path, "r") : open(path, "r");
}

function statSafe(path: string) {
  return hasAsarArchiveSegment(path) ? fsPromisesWithoutAsarArchives.stat(path) : stat(path);
}

function lstatSafe(path: string) {
  return hasAsarArchiveSegment(path) ? fsPromisesWithoutAsarArchives.lstat(path) : lstat(path);
}

function realpathSafe(path: string): Promise<string> {
  return hasAsarArchiveSegment(path) ? fsPromisesWithoutAsarArchives.realpath(path) : realpath(path);
}

const MAX_ATTACHMENTS = INPUT_LIMITS.attachments;
const MAX_FILE_BYTES = ATTACHMENT_LIMITS.fileBytes;
const MAX_TOTAL_BYTES = ATTACHMENT_LIMITS.totalBytes;
const TRANSFER_MANIFEST_FILE = ".openbot-transfer.json";
const TRANSFER_MANIFEST_BYTES = 256 * 1024;
const HELD_FILE_WAITS_MS: readonly number[] = [10, 50, 100, 250, 500, 1000, 1000];

export interface StoredAttachment extends AttachmentSummary {
  path: string;
  sha256: string;
  deletedAt?: string;
}

export type AttachmentTransferSource = string | Pick<StoredAttachment, "path" | "name">;

export interface StoredGeneratedAttachment extends StoredAttachment {
  ownerAgentId?: string;
  ownerThreadId?: string | null;
}

export interface StoredDraft extends StoredAttachment {
  ownerEditId?: string | undefined;
  preserveOnRestart?: boolean | undefined;
  createdAt: string;
}

interface TransferManifest {
  version: 2;
  kind: "message-transfer" | "generated-attachment";
  transferId?: string;
  messageId?: string;
  generatedAttachmentId?: string;
  sender?: QueueDelivery["sender"];
  recipientAgentIds?: string[];
  ownerAgentId?: string;
  ownerThreadId?: string | null;
  createdAt: string;
  attachments: Array<{
    id: string;
    name: string;
    relativePath: string;
    size: number;
    kind: AttachmentKind;
    mimeType: string;
    previewKind: AttachmentPreviewKind;
    sha256: string;
  }>;
}

export interface ExportedAttachmentFile {
  sourcePath: string;
  relativePath: string;
}

export interface GeneratedAttachmentSource {
  path: string;
  handle: FileHandle;
}

export interface AttachmentFilesOptions {
  userDataPath: string;
  sharedRoot: string;
  existingTransfers?: ManagedTransferIndex;
}

export interface ManagedTransferIndex {
  hasSize(size: number): boolean;
  candidates(size: number, sha256: string): readonly StoredAttachment[];
}

export interface ManagedFileSnapshot {
  path: string;
  dev: bigint;
  ino: bigint;
  size: number;
  mtimeNs: bigint;
  ctimeNs: bigint;
  sha256: string;
}

export type HardLinkReplaceResult =
  | { outcome: "linked"; canonical: ManagedFileSnapshot }
  | { outcome: "skip" | "emlink" | "unsupported" };

export const TRANSFERS_FOLDER = "Transfers";
const WORKING_COPIES_FOLDER = "Opened";
const WRITE_MODE_BITS = 0o222;
const FULL_INODES_LIMIT = 4096;
const RECENT_STORED_LIMIT = 512;
const DEDUP_LEFTOVER_FILE = /^\.(?:dedup|link-probe-(?:src|dst))-[0-9a-f-]+$/iu;
const PERMANENT_HARD_LINK_UNSUPPORTED_CODES = new Set(["EXDEV", "ENOTSUP", "EOPNOTSUPP", "ENOSYS", "EPERM", "EISDIR"]);

export class AttachmentFiles {
  readonly #draftsRoot: string;
  readonly #transfersRoot: string;
  readonly #workingCopiesRoot: string;
  readonly #existingTransfers: ManagedTransferIndex | undefined;
  readonly #fullInodes = new Set<string>();
  readonly #sizeLocks = new Map<number, { semaphore: Semaphore.Semaphore; active: number }>();
  readonly #recentByDigest = new Map<string, StoredAttachment[]>();
  readonly #recentSizes = new Map<number, number>();
  readonly #recentQueue: Array<{ key: string; attachment: StoredAttachment }> = [];
  readonly #activeProbeNames = new Set<string>();
  #hardLinksSupported: boolean | null = null;
  readonly imageSizes = new ImageSizeMemory();

  constructor(options: AttachmentFilesOptions) {
    this.#draftsRoot = join(options.userDataPath, "attachment-drafts");
    this.#transfersRoot = join(options.sharedRoot, TRANSFERS_FOLDER);
    this.#workingCopiesRoot = join(dirname(options.sharedRoot), WORKING_COPIES_FOLDER);
    this.#existingTransfers = options.existingTransfers;
  }

  readonly initialize = Effect.fn("AttachmentFiles.initialize")(function* (
    this: AttachmentFiles,
  ): Effect.fn.Return<void, AttachmentOperationError> {
    yield* Effect.forEach(
      [this.#draftsRoot, this.#transfersRoot],
      (root) => attachmentCall(() => mkdir(root, { recursive: true, mode: 0o700 })).pipe(Effect.uninterruptible),
      { concurrency: "unbounded" },
    );
  }).bind(this);

  readonly resetDrafts = Effect.fn("AttachmentFiles.resetDrafts")(function* (
    this: AttachmentFiles,
    retainedIds: string[] = [],
  ): Effect.fn.Return<void, AttachmentOperationError> {
    const retained = new Set(retainedIds);
    const entries = yield* attachmentCall(() => readdir(this.#draftsRoot));
    yield* Effect.forEach(
      entries.filter((name) => !retained.has(name)),
      (name) => this.remove(join(this.#draftsRoot, name)),
      { concurrency: "unbounded" },
    );
  }).bind(this);

  transferRoot(id: string): string {
    return join(this.#transfersRoot, id);
  }

  transferRootForPath(path: string): string | null {
    const candidate = relative(this.#transfersRoot, path);
    if (!candidate || candidate.startsWith("..") || isAbsolute(candidate)) return null;
    const segment = candidate.split(/[\\/]/u)[0];
    return segment && !segment.startsWith(".") ? join(this.#transfersRoot, segment) : null;
  }

  generatedRootForPath(path: string): string | null {
    const candidate = relative(this.#transfersRoot, path);
    if (!candidate || candidate.startsWith("..") || isAbsolute(candidate)) return null;
    const segments = candidate.split(/[\\/]/u);
    if (segments[0] !== "generated" || !segments[1] || segments[1].startsWith(".")) return null;
    return join(this.#transfersRoot, "generated", segments[1]);
  }

  managedTransferFile(path: string): Effect.Effect<string | null, AttachmentOperationError> {
    return Effect.gen({ self: this }, function* () {
      const [root, candidate] = yield* attachmentCall(() =>
        Promise.all([realpath(this.#transfersRoot), canonicalRegularFilePath(path)]),
      );
      return candidate && isWithin(root, candidate) ? candidate : null;
    }).pipe(
      Effect.catch(() => Effect.succeed(null)),
      Effect.withSpan("AttachmentFiles.managedTransferFile"),
    );
  }

  readonly #savedName = Effect.fn("AttachmentFiles.savedName")(function* (
    this: AttachmentFiles,
    path: string,
  ): Effect.fn.Return<string> {
    const stored = basename(path);
    return yield* attachmentCall(async () => {
      const roots = [this.#transfersRoot, join(this.#transfersRoot, "generated")];
      const realRoots = await Promise.all(roots.map((root) => realpath(root).catch(() => root)));
      if (![...roots, ...realRoots].some((root) => isWithin(root, path))) return stored;
      return (await savedNameBeside(path)) ?? stored;
    }).pipe(Effect.orElseSucceed(() => stored));
  }).bind(this);

  readonly remove = Effect.fn("AttachmentFiles.remove")(function* (
    this: AttachmentFiles,
    path: string,
  ): Effect.fn.Return<void, AttachmentOperationError> {
    yield* attachmentCall(() => rm(path, { recursive: true, force: true })).pipe(Effect.uninterruptible);
  }).bind(this);

  readonly removeAttachmentDirectories = Effect.fn("AttachmentFiles.removeAttachmentDirectories")(function* (
    this: AttachmentFiles,
    paths: string[],
  ): Effect.fn.Return<void, AttachmentOperationError> {
    yield* Effect.forEach(paths, (path) => this.remove(dirname(path)), { concurrency: "unbounded" });
  }).bind(this);

  readonly discardGenerated = Effect.fn("AttachmentFiles.discardGenerated")(function* (
    this: AttachmentFiles,
    attachments: StoredGeneratedAttachment[],
  ): Effect.fn.Return<void, AttachmentOperationError> {
    const roots = attachments
      .map((attachment) => this.generatedRootForPath(attachment.path))
      .filter((path): path is string => path !== null);
    yield* Effect.forEach(roots, (path) => Effect.result(this.remove(path)), { concurrency: "unbounded" });
  }).bind(this);

  resolveDraft(attachment: StoredAttachment) {
    return resolveManagedAttachmentEffect(this.#draftsRoot, attachment);
  }
  resolveTransfer(attachment: StoredAttachment) {
    return resolveManagedAttachmentEffect(this.#transfersRoot, attachment);
  }

  readonly openWorkingCopy = Effect.fn("AttachmentFiles.openWorkingCopy")(function* (
    this: AttachmentFiles,
    attachment: StoredAttachment,
  ): Effect.fn.Return<string | null, AttachmentOperationError> {
    const original = yield* this.resolveTransfer(attachment);
    if (!original) return null;
    const target = (yield* this.#workingCopyPath(attachment.path)) ?? (yield* this.#workingCopyPath(original.path));
    if (!target) return null;
    yield* createWorkingCopyEffect(original.path, target);
    return target;
  }).bind(this);

  readonly removeWithWorkingCopy = Effect.fn("AttachmentFiles.removeWithWorkingCopy")(function* (
    this: AttachmentFiles,
    path: string,
  ): Effect.fn.Return<void, AttachmentOperationError> {
    const workingCopy = yield* this.#workingCopyPath(path);
    yield* this.remove(path);
    if (workingCopy) yield* this.remove(workingCopy);
  }).bind(this);

  #workingCopyPath(transferPath: string): Effect.Effect<string | null> {
    return attachmentCall(() => realpath(this.#transfersRoot)).pipe(
      Effect.orElseSucceed(() => this.#transfersRoot),
      Effect.map((realRoot) => {
        const root = [this.#transfersRoot, realRoot].find((candidate) => isWithin(candidate, transferPath));
        const place = root ? relative(root, transferPath) : "";
        return place ? join(this.#workingCopiesRoot, place) : null;
      }),
    );
  }

  readonly prepareDrafts = Effect.fn("AttachmentFiles.prepareDrafts")(function* (
    this: AttachmentFiles,
    paths: string[],
    data: AttachmentDataInput[],
    options: { voiceRecording?: boolean } = {},
  ): Effect.fn.Return<StoredDraft[], AttachmentOperationError> {
    if (paths.some((path) => !path || path.length > INPUT_LIMITS.path)) {
      return yield* attachmentFailure(new Error("An attachment path is invalid."));
    }
    if (
      data.some(
        (item) => item.name.length > INPUT_LIMITS.attachmentName || item.mimeType.length > INPUT_LIMITS.mimeType,
      )
    ) {
      return yield* attachmentFailure(new Error("Attachment metadata is too long."));
    }

    const prepared: StoredDraft[] = [];
    const preparedRoots: string[] = [];
    let total = 0;
    let completed = false;
    return yield* Effect.gen({ self: this }, function* () {
      try {
        for (const sourcePath of paths) {
          const source = yield* inspectSourceEffect(sourcePath);
          const id = randomUUID();
          const targetDirectory = join(this.#draftsRoot, id);
          preparedRoots.push(targetDirectory);
          const name = sanitizeName(source.path);
          const targetPath = join(targetDirectory, fileNameOutsideAsarArchives(storageName(name)));
          yield* attachmentCall(() => mkdir(targetDirectory, { recursive: true, mode: 0o700 })).pipe(
            Effect.uninterruptible,
          );
          yield* retryHeldFile(() => copyFileSafe(source.path, targetPath));
          const copied = yield* repairedCopyEffect(source.path, targetPath, name);
          if (copied.size === 0 || copied.size > MAX_FILE_BYTES) {
            yield* attachmentCall(() => rm(targetDirectory, { recursive: true, force: true })).pipe(
              Effect.uninterruptible,
            );
            throw new Error(
              copied.size === 0
                ? sourceText("error.attachment.emptyFile", { name })
                : sourceText("error.attachment.namedFileOverOneGb", { name }),
            );
          }
          total += copied.size;
          if (total > MAX_TOTAL_BYTES) {
            yield* attachmentCall(() => rm(targetDirectory, { recursive: true, force: true })).pipe(
              Effect.uninterruptible,
            );
            throw new Error(sourceText("error.attachment.totalOverTwoGb"));
          }
          prepared.push({
            ...attachmentRecord(
              id,
              name,
              copied.size,
              targetPath,
              copied.sha256,
              yield* heifSafeFileMimeType(name, targetPath),
            ),
            createdAt: new Date().toISOString(),
          });
        }
        for (const item of data) {
          const { bytes } = item;
          const name = sanitizeName(item.name || "pasted-image.png");
          if (bytes.byteLength === 0) throw new Error(sourceText("error.attachment.emptyFile", { name }));
          if (bytes.byteLength > LOADED_FILE_LIMITS.fileBytes) {
            throw new Error(sourceText("error.attachment.namedFileTooLarge", { name: item.name }));
          }
          total += bytes.byteLength;
          if (total > MAX_TOTAL_BYTES) throw new Error(sourceText("error.attachment.totalOverTwoGb"));
          const id = randomUUID();
          const targetDirectory = join(this.#draftsRoot, id);
          preparedRoots.push(targetDirectory);
          const mimeType = heifSafeMimeType(
            name,
            bytes,
            options.voiceRecording || isSupportedAttachmentName(name) ? item.mimeType : undefined,
          );
          const targetPath = join(targetDirectory, fileNameOutsideAsarArchives(storageName(name)));
          yield* attachmentCall(() => mkdir(targetDirectory, { recursive: true, mode: 0o700 })).pipe(
            Effect.uninterruptible,
          );
          yield* attachmentCall(() => writeFile(targetPath, bytes, { mode: 0o600 })).pipe(Effect.uninterruptible);
          const digest = yield* sha256BytesEffect(bytes);
          prepared.push({
            ...attachmentRecord(id, name, bytes.byteLength, targetPath, digest, mimeType),
            createdAt: new Date().toISOString(),
          });
        }
        completed = true;
        return prepared;
      } catch (error) {
        return yield* attachmentFailure(error);
      }
    }).pipe(
      Effect.ensuring(
        Effect.gen(function* () {
          if (completed) return;
          yield* attachmentCall(() =>
            Promise.all(preparedRoots.map((root) => rm(root, { recursive: true, force: true }))),
          );
        }).pipe(Effect.orDie),
      ),
    );
  }).bind(this);

  readonly commitMessageTransfer = Effect.fn("AttachmentFiles.commitMessageTransfer")(function* (
    this: AttachmentFiles,
    transferId: string,
    sender: QueueDelivery["sender"],
    recipientAgentIds: string[],
    messageId: string,
    createdAt: string,
    sources: readonly AttachmentTransferSource[],
  ): Effect.fn.Return<StoredAttachment[], AttachmentOperationError> {
    if (sources.length === 0) return [];
    const inspected = yield* Effect.forEach(
      sources,
      (source) =>
        Effect.gen({ self: this }, function* () {
          const { path, size } = yield* inspectSourceEffect(typeof source === "string" ? source : source.path);
          return {
            path,
            size,
            name: sanitizeName(typeof source === "string" ? yield* this.#savedName(path) : source.name),
          };
        }),
      { concurrency: "unbounded" },
    );
    const temporaryRoot = join(this.#transfersRoot, `.tmp-${transferId}`);
    const finalRoot = join(this.#transfersRoot, transferId);
    const usedNames = new Set<string>();
    const usedStorageNames = new Set<string>();
    let completed = false;
    return yield* this.#withSizeLocks(
      inspected.map((source) => source.size),
      Effect.gen({ self: this }, function* () {
        try {
          yield* attachmentCall(() => mkdir(temporaryRoot, { recursive: true, mode: 0o700 })).pipe(
            Effect.uninterruptible,
          );

          const attachments: StoredAttachment[] = [];
          const batchStored: StoredAttachment[] = [];
          let total = 0;
          for (const source of inspected) {
            const name = uniqueName(source.name, usedNames);
            const wantedName = fileNameOutsideAsarArchives(storageName(name));
            const id = randomUUID();
            let storedName: string | null = null;
            let targetPath = "";
            let copied: StoredFile | null = null;
            let expectedSource: StoredFile | null = null;
            if ((yield* this.supportsHardLinks()) && this.#hasCandidateSize(source.size, batchStored)) {
              expectedSource = yield* storedFileEffect(source.path);
              if (expectedSource.size > MAX_FILE_BYTES)
                throw new Error(sourceText("error.attachment.namedFileOverOneGb", { name }));
              if (total + expectedSource.size > MAX_TOTAL_BYTES)
                throw new Error(sourceText("error.attachment.totalOverTwoGb"));
              const candidates = this.#candidates(expectedSource.size, expectedSource.sha256, batchStored);
              if (candidates.length > 0) {
                storedName = yield* linkTransferFileEffect(
                  this.#transfersRoot,
                  candidates,
                  temporaryRoot,
                  wantedName,
                  usedStorageNames,
                  expectedSource.size,
                  expectedSource.sha256,
                  this.#fullInodes,
                ).pipe(Effect.uninterruptible);
                if (storedName !== null) {
                  targetPath = join(temporaryRoot, storedName);
                  copied = expectedSource;
                }
              }
            }
            if (storedName === null || copied === null) {
              storedName = yield* attachmentCall(() =>
                copyTransferFile(source.path, temporaryRoot, wantedName, usedStorageNames),
              ).pipe(Effect.uninterruptible);
              targetPath = join(temporaryRoot, storedName);
              copied = yield* repairedCopyEffect(source.path, targetPath, name, expectedSource ?? undefined);
              if (copied.size > MAX_FILE_BYTES)
                throw new Error(sourceText("error.attachment.namedFileOverOneGb", { name }));
              if (total + copied.size > MAX_TOTAL_BYTES) throw new Error(sourceText("error.attachment.totalOverTwoGb"));
            }
            total += copied.size;
            const mimeType = yield* heifSafeFileMimeType(name, targetPath);
            const stored = attachmentRecord(
              id,
              name,
              copied.size,
              join(finalRoot, storedName),
              copied.sha256,
              mimeType,
            );
            attachments.push(stored);
            batchStored.push({ ...stored, path: targetPath });
          }
          yield* writeTransferManifestEffect(temporaryRoot, {
            version: 2,
            kind: "message-transfer",
            transferId,
            messageId,
            sender,
            recipientAgentIds,
            createdAt,
            attachments: attachments.map(manifestAttachment),
          });
          yield* retryHeldFile(() => rename(temporaryRoot, finalRoot));
          yield* this.imageSizes.measure(attachments);
          completed = true;
          for (const attachment of attachments) this.#rememberRecentStored(attachment);
          return attachments;
        } catch (error) {
          return yield* attachmentFailure(error);
        }
      }).pipe(
        Effect.ensuring(
          Effect.gen(function* () {
            if (completed) return;
            yield* attachmentCall(() => rm(temporaryRoot, { recursive: true, force: true })).pipe(
              Effect.uninterruptible,
            );
          }).pipe(Effect.orDie),
        ),
      ),
    );
  }).bind(this);

  readonly stageGenerated = Effect.fn("AttachmentFiles.stageGenerated")(function* (
    this: AttachmentFiles,
    input: {
      sources: GeneratedAttachmentSource[];
      ownerAgentId?: string;
      ownerThreadId?: string | null;
    },
  ): Effect.fn.Return<StoredGeneratedAttachment[], AttachmentOperationError> {
    if (input.sources.length === 0 || input.sources.length > MAX_ATTACHMENTS) {
      return yield* attachmentFailure(new Error(sourceText("error.backend.attachBetween", { limit: MAX_ATTACHMENTS })));
    }
    const sources = yield* Effect.forEach(
      input.sources,
      (source) =>
        Effect.gen({ self: this }, function* () {
          const metadata = yield* attachmentCall(() => source.handle.stat());
          if (!metadata.isFile())
            return yield* attachmentFailure(
              new Error(sourceText("error.backend.attachmentNotFile", { path: source.path })),
            );
          if (metadata.size > MAX_FILE_BYTES)
            return yield* attachmentFailure(
              new Error(sourceText("error.attachment.namedFileOverOneGb", { name: basename(source.path) })),
            );
          return { ...source, size: metadata.size, savedName: yield* this.#savedName(source.path) };
        }),
      { concurrency: "unbounded" },
    );
    const total = sources.reduce((sum, source) => sum + source.size, 0);
    if (total > MAX_TOTAL_BYTES)
      return yield* attachmentFailure(new Error(sourceText("error.attachment.totalOverTwoGb")));

    const usedNames = new Set<string>();
    const entries = sources.map((source) => {
      const id = randomUUID();
      const name = uniqueName(sanitizeName(source.savedName), usedNames);
      const generatedRoot = join(this.#transfersRoot, "generated", id);
      return {
        id,
        name,
        source,
        generatedRoot,
        targetPath: join(generatedRoot, fileNameOutsideAsarArchives(storageName(name))),
      };
    });

    let completed = false;
    return yield* this.#withSizeLocks(
      entries.map((entry) => entry.source.size),
      Effect.gen({ self: this }, function* () {
        try {
          const attachments: StoredGeneratedAttachment[] = [];
          let copiedTotal = 0;
          for (const entry of entries) {
            yield* attachmentCall(() => mkdir(entry.generatedRoot, { recursive: true, mode: 0o700 })).pipe(
              Effect.uninterruptible,
            );
            const copied = yield* this.#stageOpenedFile(
              entry.source.handle,
              entry.source.size,
              entry.targetPath,
              entry.name,
              MAX_TOTAL_BYTES - copiedTotal,
              attachments,
            );
            copiedTotal += copied.size;
            const attachment: StoredGeneratedAttachment = {
              ...attachmentRecord(entry.id, entry.name, copied.size, entry.targetPath, copied.sha256),
              ...(input.ownerAgentId ? { ownerAgentId: input.ownerAgentId } : {}),
              ...(input.ownerThreadId !== undefined ? { ownerThreadId: input.ownerThreadId } : {}),
            };
            yield* writeGeneratedManifestEffect(attachment);
            attachments.push(attachment);
          }
          yield* this.imageSizes.measure(attachments);
          completed = true;
          for (const attachment of attachments) this.#rememberRecentStored(attachment);
          return attachments;
        } catch (error) {
          return yield* attachmentFailure(error);
        }
      }).pipe(
        Effect.ensuring(
          Effect.gen(function* () {
            if (completed) return;
            yield* attachmentCall(() =>
              Promise.allSettled(entries.map((entry) => rm(entry.generatedRoot, { recursive: true, force: true }))),
            );
          }).pipe(Effect.orDie),
        ),
      ),
    );
  }).bind(this);

  readonly storeGenerated = Effect.fn("AttachmentFiles.storeGenerated")(function* (
    this: AttachmentFiles,
    input: {
      sourcePath?: string;
      bytes?: Uint8Array;
      kind?: "image" | "video";
      name?: string;
      mimeType?: string;
      ownerAgentId?: string;
      ownerThreadId?: string | null;
    },
  ): Effect.fn.Return<StoredGeneratedAttachment, AttachmentOperationError> {
    if ((input.sourcePath === undefined) === (input.bytes === undefined)) {
      return yield* attachmentFailure(new Error("Provide exactly one generated image source."));
    }

    const id = randomUUID();
    const source = input.sourcePath === undefined ? null : yield* inspectSourceEffect(input.sourcePath);
    const bytes = input.bytes ?? null;
    const size = source?.size ?? bytes?.byteLength ?? 0;
    const tooLargeText = sourceText(
      input.kind === "video" ? "error.backend.generatedVideoTooLarge" : "error.backend.generatedImageTooLarge",
    );
    if (size > LOADED_FILE_LIMITS.fileBytes) return yield* attachmentFailure(new Error(tooLargeText));

    const name = sanitizeName(input.name ?? (source ? basename(source.path) : "generated-image.png"));
    const generatedRoot = join(this.#transfersRoot, "generated", id);
    const targetPath = join(generatedRoot, fileNameOutsideAsarArchives(storageName(name)));
    let completed = false;
    return yield* this.#withSizeLocks(
      [size],
      Effect.gen({ self: this }, function* () {
        try {
          yield* attachmentCall(() => mkdir(generatedRoot, { recursive: true, mode: 0o700 })).pipe(
            Effect.uninterruptible,
          );

          let stored: StoredFile | null = null;
          let expectedSource: StoredFile | null = null;
          if ((yield* this.supportsHardLinks()) && this.#hasCandidateSize(size, [])) {
            expectedSource = source
              ? yield* storedFileEffect(source.path)
              : bytes
                ? { size: bytes.byteLength, sha256: yield* sha256BytesEffect(bytes) }
                : null;
            if (expectedSource) {
              if (expectedSource.size > LOADED_FILE_LIMITS.fileBytes) throw new Error(tooLargeText);
              const candidates = this.#candidates(expectedSource.size, expectedSource.sha256, []);
              if (
                candidates.length > 0 &&
                (yield* tryLinkExistingEffect(
                  this.#transfersRoot,
                  candidates,
                  targetPath,
                  expectedSource.size,
                  expectedSource.sha256,
                  this.#fullInodes,
                ))
              ) {
                stored = expectedSource;
              }
            }
          }
          if (!stored) {
            if (source) yield* attachmentCall(() => copyFileSafe(source.path, targetPath)).pipe(Effect.uninterruptible);
            else if (bytes)
              yield* attachmentCall(() => writeFile(targetPath, bytes, { mode: 0o600 })).pipe(Effect.uninterruptible);
            else throw new Error("Generated image bytes are missing.");
            stored = source
              ? yield* repairedCopyEffect(source.path, targetPath, name, expectedSource ?? undefined)
              : yield* storedFileEffect(targetPath);
            if (stored.size > LOADED_FILE_LIMITS.fileBytes) throw new Error(tooLargeText);
          }
          const generatedAttachment: StoredGeneratedAttachment = {
            ...attachmentRecord(id, name, stored.size, targetPath, stored.sha256, input.mimeType),
            ...(input.ownerAgentId ? { ownerAgentId: input.ownerAgentId } : {}),
            ...(input.ownerThreadId !== undefined ? { ownerThreadId: input.ownerThreadId } : {}),
          };
          yield* writeGeneratedManifestEffect(generatedAttachment);
          yield* this.imageSizes.measure([generatedAttachment]);
          completed = true;
          this.#rememberRecentStored(generatedAttachment);
          return generatedAttachment;
        } catch (error) {
          return yield* attachmentFailure(error);
        }
      }).pipe(
        Effect.ensuring(
          Effect.gen(function* () {
            if (completed) return;
            yield* attachmentCall(() => rm(generatedRoot, { recursive: true, force: true })).pipe(
              Effect.uninterruptible,
            );
          }).pipe(Effect.orDie),
        ),
      ),
    );
  }).bind(this);

  readonly exportAttachment = Effect.fn("AttachmentFiles.exportAttachment")(function* (
    this: AttachmentFiles,
    attachment: StoredAttachment,
    message?: { id: string; index: number },
  ): Effect.fn.Return<ExportedAttachmentFile | null, AttachmentOperationError> {
    const resolved = yield* this.resolveTransfer(attachment);
    if (!resolved) return null;
    return {
      sourcePath: resolved.path,
      relativePath: join(
        "attachments",
        message ? `${message.index + 1}-${safeArchiveSegment(message.id)}` : "generated",
        `${safeArchiveSegment(attachment.id)}-${safeArchiveSegment(attachment.name)}`,
      ),
    };
  }).bind(this);

  readonly supportsHardLinks = Effect.fn("AttachmentFiles.supportsHardLinks")(function* (
    this: AttachmentFiles,
  ): Effect.fn.Return<boolean> {
    if (process.platform === "win32") return false;
    if (this.#hardLinksSupported !== null) return this.#hardLinksSupported;
    const probeId = randomUUID();
    const probeSourceName = `.link-probe-src-${probeId}`;
    const probeTargetName = `.link-probe-dst-${probeId}`;
    const probeSource = join(this.#transfersRoot, probeSourceName);
    const probeTarget = join(this.#transfersRoot, probeTargetName);
    this.#activeProbeNames.add(probeSourceName);
    this.#activeProbeNames.add(probeTargetName);
    const outcome = yield* Effect.gen({ self: this }, function* () {
      yield* attachmentCall(() => mkdir(this.#transfersRoot, { recursive: true, mode: 0o700 }));
      yield* attachmentCall(() => writeFile(probeSource, "p", { mode: 0o600, flag: "wx" }));
      yield* attachmentCall(() => chmod(probeSource, 0o400));
      yield* attachmentCall(() => link(probeSource, probeTarget));
      const [first, second] = yield* attachmentCall(() =>
        Promise.all([lstat(probeSource, { bigint: true }), lstat(probeTarget, { bigint: true })]),
      );
      return first.isFile() &&
        second.isFile() &&
        first.dev === second.dev &&
        first.ino === second.ino &&
        (Number(first.mode) & WRITE_MODE_BITS) === 0 &&
        (Number(second.mode) & WRITE_MODE_BITS) === 0
        ? ("supported" as const)
        : ("unsupported" as const);
    }).pipe(
      Effect.catch((error) => {
        const code = errorCode(error.cause);
        return Effect.succeed(
          code !== null && PERMANENT_HARD_LINK_UNSUPPORTED_CODES.has(code)
            ? ("unsupported" as const)
            : ("transient" as const),
        );
      }),
      Effect.ensuring(
        Effect.gen({ self: this }, function* () {
          yield* attachmentCall(() =>
            Promise.allSettled([rm(probeSource, { force: true }), rm(probeTarget, { force: true })]),
          );
          this.#activeProbeNames.delete(probeSourceName);
          this.#activeProbeNames.delete(probeTargetName);
        }).pipe(Effect.orDie),
      ),
    );
    if (outcome === "supported") {
      this.#hardLinksSupported = true;
      return true;
    }
    if (outcome === "unsupported") this.#hardLinksSupported = false;
    return false;
  }).bind(this);

  readonly cleanLeftoverDedupFiles = Effect.fn("AttachmentFiles.cleanLeftoverDedupFiles")(function* (
    this: AttachmentFiles,
    extraDirectories: readonly string[] = [],
  ): Effect.fn.Return<number> {
    if (process.platform === "win32") return 0;
    const directories = new Set<string>([this.#transfersRoot, ...extraDirectories]);
    const addSubdirs = (root: string) =>
      attachmentCall(() => readdir(root, { withFileTypes: true })).pipe(
        Effect.tap((entries) =>
          Effect.sync(() => {
            for (const entry of entries) {
              if (entry.isDirectory()) directories.add(join(root, entry.name));
            }
          }),
        ),
        Effect.asVoid,
        Effect.catch(() => Effect.void),
      );
    yield* Effect.all([addSubdirs(this.#transfersRoot), addSubdirs(join(this.#transfersRoot, "generated"))], {
      concurrency: 2,
    });
    let removed = 0;
    const activeProbes = this.#activeProbeNames;
    yield* Effect.forEach(
      [...directories],
      (directory) =>
        Effect.gen(function* () {
          const entries = yield* attachmentCall(() => readdir(directory, { withFileTypes: true })).pipe(
            Effect.catch(() => Effect.succeed([])),
          );
          for (const entry of entries) {
            if (!entry.isFile() || !DEDUP_LEFTOVER_FILE.test(entry.name) || activeProbes.has(entry.name)) continue;
            const deleted = yield* Effect.result(
              attachmentCall(() => rm(join(directory, entry.name), { force: true })),
            );
            if (Result.isSuccess(deleted)) removed += 1;
          }
        }),
      { concurrency: 16, discard: true },
    );
    return removed;
  }).bind(this);

  readonly inspectManagedFile = Effect.fn("AttachmentFiles.inspectManagedFile")(function* (
    this: AttachmentFiles,
    attachment: StoredAttachment,
    options: { allowUnsettled?: boolean } = {},
  ): Effect.fn.Return<ManagedFileSnapshot | null, AttachmentOperationError> {
    const before = yield* attachmentCall(() => lstat(attachment.path, { bigint: true })).pipe(
      Effect.catch(() => Effect.succeed(null)),
    );
    if (!before?.isFile() || before.size !== BigInt(attachment.size)) return null;
    if (!options.allowUnsettled && !isSettled(before)) return null;
    const resolved = yield* resolveManagedAttachmentEffect(this.#transfersRoot, attachment);
    if (!resolved) return null;
    const after = yield* attachmentCall(() => lstat(attachment.path, { bigint: true })).pipe(
      Effect.catch(() => Effect.succeed(null)),
    );
    if (
      !after?.isFile() ||
      after.dev !== before.dev ||
      after.ino !== before.ino ||
      after.size !== before.size ||
      after.mtimeNs !== before.mtimeNs ||
      after.ctimeNs !== before.ctimeNs
    ) {
      return null;
    }
    return {
      path: resolved.path,
      dev: after.dev,
      ino: after.ino,
      size: attachment.size,
      mtimeNs: after.mtimeNs,
      ctimeNs: after.ctimeNs,
      sha256: attachment.sha256,
    };
  }).bind(this);

  readonly replaceWithHardLink = Effect.fn("AttachmentFiles.replaceWithHardLink")(function* (
    this: AttachmentFiles,
    canonical: ManagedFileSnapshot,
    duplicate: ManagedFileSnapshot,
  ): Effect.fn.Return<HardLinkReplaceResult, AttachmentOperationError> {
    return yield* this.#withSizeLock(
      canonical.size,
      Effect.gen({ self: this }, function* () {
        if (canonical.dev !== duplicate.dev || canonical.ino === duplicate.ino) return { outcome: "skip" } as const;
        const canonicalInodeKey = `${canonical.dev}:${canonical.ino}`;
        if (this.#fullInodes.has(canonicalInodeKey)) return { outcome: "emlink" } as const;
        const [canonicalNow, duplicateNow] = yield* Effect.all([
          attachmentCall(() => lstat(canonical.path, { bigint: true })).pipe(Effect.catch(() => Effect.succeed(null))),
          attachmentCall(() => lstat(duplicate.path, { bigint: true })).pipe(Effect.catch(() => Effect.succeed(null))),
        ]);
        if (
          !canonicalNow?.isFile() ||
          !duplicateNow?.isFile() ||
          canonicalNow.dev !== canonical.dev ||
          canonicalNow.ino !== canonical.ino ||
          canonicalNow.size !== BigInt(canonical.size) ||
          canonicalNow.mtimeNs !== canonical.mtimeNs ||
          canonicalNow.ctimeNs !== canonical.ctimeNs ||
          duplicateNow.dev !== duplicate.dev ||
          duplicateNow.ino !== duplicate.ino ||
          duplicateNow.size !== BigInt(duplicate.size) ||
          duplicateNow.mtimeNs !== duplicate.mtimeNs ||
          duplicateNow.ctimeNs !== duplicate.ctimeNs
        ) {
          return { outcome: "skip" } as const;
        }
        const lockStatus = yield* lockStoredTransferModeEffect(canonical.path, Number(canonicalNow.mode));
        if (lockStatus === "failed") return { outcome: "skip" } as const;
        let expectedCanonicalCtimeNs = canonicalNow.ctimeNs;
        if (lockStatus === "locked") {
          const afterLock = yield* attachmentCall(() => lstat(canonical.path, { bigint: true })).pipe(
            Effect.catch(() => Effect.succeed(null)),
          );
          if (
            !afterLock?.isFile() ||
            afterLock.dev !== canonical.dev ||
            afterLock.ino !== canonical.ino ||
            afterLock.size !== BigInt(canonical.size) ||
            afterLock.mtimeNs !== canonical.mtimeNs ||
            (Number(afterLock.mode) & WRITE_MODE_BITS) !== 0
          ) {
            return { outcome: "skip" } as const;
          }
          expectedCanonicalCtimeNs = afterLock.ctimeNs;
          if (isSettled(canonicalNow)) rememberVerifiedFile(inodeFingerprint(canonical.sha256, afterLock));
        }
        const temporaryPath = join(dirname(duplicate.path), `.dedup-${randomUUID()}`);
        const fullInodes = this.#fullInodes;
        return yield* Effect.gen(function* () {
          const linked = yield* Effect.result(attachmentCall(() => link(canonical.path, temporaryPath)));
          if (Result.isFailure(linked)) {
            const code = errorCode(linked.failure.cause);
            if (code === "EXDEV" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS")
              return { outcome: "unsupported" } as const;
            if (code === "EMLINK" || code === "EPERM" || code === "EISDIR") {
              rememberFullInode(fullInodes, canonicalInodeKey);
              return { outcome: "emlink" } as const;
            }
            return { outcome: "skip" } as const;
          }
          const [staged, canonicalAfterLink, duplicateBeforeSwap] = yield* Effect.all([
            attachmentCall(() => lstat(temporaryPath, { bigint: true })).pipe(Effect.catch(() => Effect.succeed(null))),
            attachmentCall(() => lstat(canonical.path, { bigint: true })).pipe(
              Effect.catch(() => Effect.succeed(null)),
            ),
            attachmentCall(() => lstat(duplicate.path, { bigint: true })).pipe(
              Effect.catch(() => Effect.succeed(null)),
            ),
          ]);
          if (
            !staged?.isFile() ||
            !canonicalAfterLink?.isFile() ||
            !duplicateBeforeSwap?.isFile() ||
            staged.dev !== canonical.dev ||
            staged.ino !== canonical.ino ||
            staged.size !== BigInt(canonical.size) ||
            staged.mtimeNs !== canonical.mtimeNs ||
            canonicalAfterLink.dev !== canonical.dev ||
            canonicalAfterLink.ino !== canonical.ino ||
            canonicalAfterLink.size !== BigInt(canonical.size) ||
            canonicalAfterLink.mtimeNs !== canonical.mtimeNs ||
            staged.ctimeNs !== canonicalAfterLink.ctimeNs ||
            canonicalAfterLink.ctimeNs < expectedCanonicalCtimeNs ||
            duplicateBeforeSwap.dev !== duplicate.dev ||
            duplicateBeforeSwap.ino !== duplicate.ino ||
            duplicateBeforeSwap.size !== BigInt(duplicate.size) ||
            duplicateBeforeSwap.mtimeNs !== duplicate.mtimeNs ||
            duplicateBeforeSwap.ctimeNs !== duplicate.ctimeNs
          ) {
            return { outcome: "skip" } as const;
          }
          const swapped = yield* Effect.result(attachmentCall(() => rename(temporaryPath, duplicate.path)));
          if (Result.isFailure(swapped)) return { outcome: "skip" } as const;
          const canonicalAfterSwap = yield* attachmentCall(() => lstat(canonical.path, { bigint: true })).pipe(
            Effect.catch(() => Effect.succeed(null)),
          );
          const finalCanonical =
            canonicalAfterSwap?.isFile() === true &&
            canonicalAfterSwap.dev === canonical.dev &&
            canonicalAfterSwap.ino === canonical.ino &&
            canonicalAfterSwap.size === BigInt(canonical.size) &&
            canonicalAfterSwap.mtimeNs === canonical.mtimeNs
              ? canonicalAfterSwap
              : canonicalAfterLink;
          if (isSettled(canonicalNow)) rememberVerifiedFile(inodeFingerprint(canonical.sha256, finalCanonical));
          return {
            outcome: "linked",
            canonical: { ...canonical, ctimeNs: finalCanonical.ctimeNs },
          } as const;
        }).pipe(Effect.ensuring(attachmentCall(() => rm(temporaryPath, { force: true })).pipe(Effect.ignore)));
      }),
    );
  }).bind(this);

  #withSizeLock<A, E, R>(size: number, effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> {
    if (process.platform === "win32" || size <= 0) return effect;
    return Effect.suspend(() => {
      let entry = this.#sizeLocks.get(size);
      if (!entry) {
        entry = { semaphore: Semaphore.makeUnsafe(1), active: 0 };
        this.#sizeLocks.set(size, entry);
      }
      entry.active += 1;
      const locked = entry;
      return locked.semaphore.withPermit(effect).pipe(
        Effect.ensuring(
          Effect.sync(() => {
            locked.active -= 1;
            if (locked.active === 0 && this.#sizeLocks.get(size) === locked) {
              this.#sizeLocks.delete(size);
            }
          }),
        ),
      );
    });
  }

  #withSizeLocks<A, E, R>(sizes: readonly number[], effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> {
    if (process.platform === "win32") return effect;
    const ordered = [...new Set(sizes.filter((size) => size > 0))].sort((a, b) => a - b);
    let wrapped = effect;
    for (let index = ordered.length - 1; index >= 0; index -= 1) {
      const size = ordered[index];
      if (size !== undefined) wrapped = this.#withSizeLock(size, wrapped);
    }
    return wrapped;
  }

  #rememberRecentStored(attachment: StoredAttachment): void {
    if (!this.#existingTransfers || attachment.size <= 0 || !attachment.sha256) return;
    const key = `${attachment.size}:${attachment.sha256}`;
    const list = this.#recentByDigest.get(key);
    if (list) list.push(attachment);
    else this.#recentByDigest.set(key, [attachment]);
    this.#recentSizes.set(attachment.size, (this.#recentSizes.get(attachment.size) ?? 0) + 1);
    this.#recentQueue.push({ key, attachment });
    while (this.#recentQueue.length > RECENT_STORED_LIMIT) {
      const oldest = this.#recentQueue.shift();
      if (!oldest) break;
      const remaining = (this.#recentSizes.get(oldest.attachment.size) ?? 1) - 1;
      if (remaining <= 0) this.#recentSizes.delete(oldest.attachment.size);
      else this.#recentSizes.set(oldest.attachment.size, remaining);
      const digestList = this.#recentByDigest.get(oldest.key);
      if (digestList) {
        const idx = digestList.indexOf(oldest.attachment);
        if (idx >= 0) digestList.splice(idx, 1);
        if (digestList.length === 0) this.#recentByDigest.delete(oldest.key);
      }
    }
  }

  #hasCandidateSize(size: number, batchStored: readonly StoredAttachment[]): boolean {
    if (batchStored.some((attachment) => attachment.size === size)) return true;
    if ((this.#recentSizes.get(size) ?? 0) > 0) return true;
    return this.#existingTransfers?.hasSize(size) ?? false;
  }

  #candidates(size: number, sha256: string, batchStored: readonly StoredAttachment[]): StoredAttachment[] {
    const matches: StoredAttachment[] = [];
    if (this.#existingTransfers) {
      for (const attachment of this.#existingTransfers.candidates(size, sha256)) matches.push(attachment);
    }
    const recent = this.#recentByDigest.get(`${size}:${sha256}`);
    if (recent) {
      for (const attachment of recent) matches.push(attachment);
    }
    for (const attachment of batchStored) {
      if (!attachment.deletedAt && attachment.size === size && attachment.sha256 === sha256) matches.push(attachment);
    }
    return matches;
  }

  #stageOpenedFile = Effect.fn("AttachmentFiles.stageOpenedFile")(function* (
    this: AttachmentFiles,
    source: FileHandle,
    expectedSize: number,
    targetPath: string,
    name: string,
    remainingTotalBytes: number,
    batchStored: readonly StoredAttachment[],
  ): Effect.fn.Return<StoredFile, AttachmentOperationError> {
    if ((yield* this.supportsHardLinks()) && this.#hasCandidateSize(expectedSize, batchStored)) {
      const hashed = yield* hashOpenedFileEffect(source, name, remainingTotalBytes);
      const candidates = this.#candidates(hashed.size, hashed.sha256, batchStored);
      if (
        candidates.length > 0 &&
        (yield* tryLinkExistingEffect(
          this.#transfersRoot,
          candidates,
          targetPath,
          hashed.size,
          hashed.sha256,
          this.#fullInodes,
        ))
      ) {
        return hashed;
      }
    }
    return yield* verifiedCopyEffect(source, targetPath, name, remainingTotalBytes);
  });
}

const VERIFIED_FILES_LIMIT = 4096;
const VERIFIED_FILE_SETTLED_MS = 2_000n;
const verifiedFiles = new Set<string>();

async function canonicalRegularFilePath(path: string): Promise<string | null> {
  const metadata = await lstat(path);
  if (!metadata.isFile()) return null;
  return join(await realpath(dirname(path)), basename(path));
}

function inodeFingerprint(sha256: string, metadata: BigIntStats): string | null {
  if (metadata.ino === 0n) return null;
  return `${sha256}:${metadata.dev}:${metadata.ino}:${metadata.size}:${metadata.mtimeNs}:${metadata.ctimeNs}`;
}

function isSettled(metadata: BigIntStats): boolean {
  const changedMs = (metadata.mtimeNs > metadata.ctimeNs ? metadata.mtimeNs : metadata.ctimeNs) / 1_000_000n;
  return BigInt(Date.now()) - changedMs > VERIFIED_FILE_SETTLED_MS;
}

function rememberVerifiedFile(fingerprint: string | null): void {
  if (!fingerprint) return;
  verifiedFiles.add(fingerprint);
  for (const oldest of verifiedFiles) {
    if (verifiedFiles.size <= VERIFIED_FILES_LIMIT) break;
    verifiedFiles.delete(oldest);
  }
}

const resolveManagedAttachmentEffect = Effect.fn("Attachments.resolveManagedAttachment")(
  function* (
    root: string,
    attachment: StoredAttachment,
  ): Effect.fn.Return<{ path: string; mimeType: string; name: string } | null, AttachmentOperationError> {
    try {
      const [canonicalRoot, canonicalPath] = yield* attachmentCall(() =>
        Promise.all([realpath(root), canonicalRegularFilePath(attachment.path)]),
      );
      if (!canonicalPath || (!isWithin(canonicalRoot, canonicalPath) && !isWrittenWithin([root], attachment.path)))
        return null;
      const metadata = yield* attachmentCall(() => lstat(canonicalPath, { bigint: true }));
      if (!metadata.isFile() || metadata.size !== BigInt(attachment.size)) return null;
      const fingerprint = inodeFingerprint(attachment.sha256, metadata);
      if (!fingerprint || !verifiedFiles.has(fingerprint)) {
        if (
          (yield* sha256File(canonicalPath, attachment.size).pipe(
            Effect.mapError((error) => attachmentFailure(error.cause)),
          )) !== attachment.sha256
        )
          return null;
        if (isSettled(metadata)) rememberVerifiedFile(fingerprint);
      }
      return { path: canonicalPath, mimeType: attachment.mimeType, name: attachment.name };
    } catch {
      return null;
    }
  },
  Effect.catch(() => Effect.succeed(null)),
);

const writeTransferManifestEffect = Effect.fn("Attachments.writeTransferManifest")(function* (
  directory: string,
  manifest: TransferManifest,
): Effect.fn.Return<void, AttachmentOperationError> {
  yield* attachmentCall(() =>
    writeFile(join(directory, TRANSFER_MANIFEST_FILE), `${JSON.stringify(manifest, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    }),
  ).pipe(Effect.uninterruptible);
});

const writeGeneratedManifestEffect = Effect.fn("Attachments.writeGeneratedManifest")(function* (
  attachment: StoredGeneratedAttachment,
): Effect.fn.Return<void, AttachmentOperationError> {
  yield* writeTransferManifestEffect(dirname(attachment.path), {
    version: 2,
    kind: "generated-attachment",
    generatedAttachmentId: attachment.id,
    ...(attachment.ownerAgentId ? { ownerAgentId: attachment.ownerAgentId } : {}),
    ...(attachment.ownerThreadId !== undefined ? { ownerThreadId: attachment.ownerThreadId } : {}),
    createdAt: new Date().toISOString(),
    attachments: [manifestAttachment(attachment)],
  });
});

function attachmentRecord(
  id: string,
  name: string,
  size: number,
  path: string,
  digest: string,
  mimeType?: string,
): StoredAttachment {
  return {
    id,
    name,
    size,
    ...attachmentMetadata(name, mimeType),
    previewUrl: attachmentPreviewUrl(id),
    path,
    sha256: digest,
  };
}

function manifestAttachment(attachment: StoredAttachment): TransferManifest["attachments"][number] {
  return {
    id: attachment.id,
    name: attachment.name,
    relativePath: basename(attachment.path),
    size: attachment.size,
    kind: attachment.kind,
    mimeType: attachment.mimeType,
    previewKind: attachment.previewKind,
    sha256: attachment.sha256,
  };
}

const retryHeldFile = Effect.fn("Attachments.retryHeldFile")(function* (
  operation: () => Promise<void>,
): Effect.fn.Return<void, AttachmentOperationError> {
  for (let attempt = 0; ; attempt += 1) {
    const result = yield* Effect.result(attachmentCall(operation).pipe(Effect.uninterruptible));
    if (Result.isSuccess(result)) return;
    const wait = HELD_FILE_WAITS_MS[attempt];
    if (wait === undefined || !isHeldTargetError(result.failure.cause)) return yield* result.failure;
    yield* Effect.sleep(wait);
  }
});

function realpathWithoutNativeResolver(path: string): Promise<string> {
  const resolver = hasAsarArchiveSegment(path) ? fsWithoutAsarArchives.realpath : realpathByPathParts;
  return new Promise((resolve, reject) => {
    resolver(path, (error, resolved) => (error ? reject(error) : resolve(resolved)));
  });
}

const inspectSourceEffect = Effect.fn("Attachments.inspectSource")(function* (
  sourcePath: string,
): Effect.fn.Return<{ path: string; size: number }, AttachmentOperationError> {
  const path = yield* attachmentCall(() =>
    canonicalPathPreservingHardLink(sourcePath, { lstat: lstatSafe, realpath: realpathSafe }),
  ).pipe(
    Effect.catch(() => attachmentCall(() => realpathWithoutNativeResolver(sourcePath))),
    Effect.orElseSucceed(() => sourcePath),
  );
  const metadata = yield* attachmentCall(() => statSafe(path));
  if (!metadata.isFile())
    return yield* attachmentFailure(
      new Error(sourceText("error.backend.attachmentNotRegularFile", { name: basename(path) })),
    );
  if (metadata.size > MAX_FILE_BYTES)
    return yield* attachmentFailure(
      new Error(sourceText("error.attachment.namedFileOverOneGb", { name: basename(path) })),
    );
  return { path, size: metadata.size };
});

const NAME_UNITS = 180;
const NAME_BYTES = 240;
const ARCHIVE_SEGMENT_UNITS = 120;
const ARCHIVE_SEGMENT_BYTES = 200;
const FLAG_TAG_SEQUENCE_OR_INVISIBLE_FORMAT_CHARACTER =
  /(\u{1F3F4}[\u{E0030}-\u{E0039}\u{E0061}-\u{E007A}]+\u{E007F})|(?![\u200C\u200D])\p{Cf}/gu;
const UNSAFE_NAME_CHARACTERS = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}<>:"/\\|?*[\]]+/gu;
const SHELL_AND_URL_CHARACTERS = /[$`'%]+/gu;
const SPACES_THAT_MODELS_RETYPE = /(?!\u3000)\p{Zs}/gu;
const EDGE_DOTS_AND_SPACES = /^[.\s]+|[.\s]+$/gu;
const WINDOWS_DEVICE_NAME = /^(?:con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])\s*(?:\.|$)/iu;
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });

const decodeSavedNames = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({ attachments: Schema.Array(Schema.Struct({ name: Schema.String, relativePath: Schema.String })) }),
  ),
);

async function savedNameBeside(path: string): Promise<string | null> {
  const index = join(dirname(path), TRANSFER_MANIFEST_FILE);
  const metadata = await lstat(index);
  if (!metadata.isFile() || metadata.size > TRANSFER_MANIFEST_BYTES) return null;
  const saved = Option.getOrNull(decodeSavedNames(await readFile(index, "utf8")));
  return saved?.attachments.find(({ relativePath }) => relativePath === basename(path))?.name ?? null;
}

export function sanitizeName(path: string): string {
  return safeName(path.normalize("NFC"), NAME_UNITS, NAME_BYTES, "attachment");
}

function safeArchiveSegment(value: string): string {
  return storageName(safeName(value, ARCHIVE_SEGMENT_UNITS, ARCHIVE_SEGMENT_BYTES, "item"));
}

function storageName(name: string): string {
  return name.replace(SHELL_AND_URL_CHARACTERS, "-");
}

function safeName(path: string, units: number, bytes: number, fallback: string): string {
  const cleaned = basename(path)
    .replace(FLAG_TAG_SEQUENCE_OR_INVISIBLE_FORMAT_CHARACTER, (_character, flag?: string) => flag ?? "")
    .replace(UNSAFE_NAME_CHARACTERS, "-")
    .replace(SPACES_THAT_MODELS_RETYPE, " ")
    .replace(EDGE_DOTS_AND_SPACES, "");
  const value = limitName(cleaned, units, bytes, fallback).replace(EDGE_DOTS_AND_SPACES, "") || fallback;
  return process.platform === "win32" && WINDOWS_DEVICE_NAME.test(value) ? `_${value}` : value;
}

function limitName(value: string, units: number, bytes: number, fallback: string): string {
  if (fitsName(value, units, bytes)) return value;
  const extension = extname(value);
  const extensionBytes = Buffer.byteLength(extension);
  if (!extension || extension.length >= units || extensionBytes >= bytes) return cutGraphemes(value, units, bytes);
  const stem = cutGraphemes(value.slice(0, -extension.length), units - extension.length, bytes - extensionBytes);
  return `${stem || fallback}${extension}`;
}

function cutGraphemes(value: string, units: number, bytes: number): string {
  let result = "";
  for (const { segment } of graphemes.segment(value)) {
    if (!fitsName(result + segment, units, bytes)) break;
    result += segment;
  }
  return result;
}

function fitsName(value: string, units: number, bytes: number): boolean {
  return value.length <= units && Buffer.byteLength(value) <= bytes;
}

export function fileNameOutsideAsarArchives(name: string): string {
  return extname(name).toLowerCase() === ".asar" ? `${name}_` : name;
}

function uniqueName(name: string, used: Set<string>): string {
  const extension = extname(name);
  const base = name.substring(0, name.length - extension.length);
  for (let suffix = 1; ; suffix++) {
    const file = suffix === 1 ? name : `${base}-${suffix}${extension}`;
    const key = file.toLowerCase();
    if (used.has(key)) continue;
    used.add(key);
    return file;
  }
}

async function copyTransferFile(source: string, directory: string, wanted: string, used: Set<string>): Promise<string> {
  for (;;) {
    const name = uniqueName(wanted, used);
    const target = join(directory, name);
    try {
      await copyFileSafe(source, target, constants.COPYFILE_EXCL);
      return name;
    } catch (cause) {
      if (!isDynamicRecord(cause) || cause.code !== "EEXIST") throw cause;
    }
  }
}

function attachmentMetadata(
  name: string,
  explicitMimeType?: string,
): { kind: AttachmentKind; mimeType: string; previewKind: AttachmentPreviewKind } {
  const inferred = attachmentMimeTypeForName(name);
  const mimeType =
    inferred.startsWith("audio/") ||
    inferred.startsWith("video/") ||
    inferred === "application/zip" ||
    inferred === "image/svg+xml"
      ? inferred
      : explicitMimeType?.trim() || inferred;
  const previewKind: AttachmentPreviewKind = mimeType.startsWith("image/")
    ? "image"
    : mimeType === "application/pdf"
      ? "pdf"
      : mimeType.startsWith("text/") || mimeType === "application/json" || mimeType === "message/rfc822"
        ? "text"
        : "none";
  const svg = mimeType.split(";", 1)[0]?.trim().toLowerCase() === "image/svg+xml";
  return { kind: previewKind === "image" && !svg ? "image" : "file", mimeType, previewKind };
}

const HEIF_BRANDS = new Set(["heic", "heix", "heim", "heis", "hevc", "hevx", "mif1", "mif2", "msf1"]);
const HEIF_HEADER_BYTES = 64;

function isHeifImage(header: Uint8Array): boolean {
  const bytes = Buffer.from(header.subarray(0, HEIF_HEADER_BYTES));
  if (bytes.length < 12 || bytes.toString("latin1", 4, 8) !== "ftyp") return false;
  const end = Math.min(bytes.readUInt32BE(0), bytes.length);
  const brands: string[] = [];
  for (let offset = 8; offset + 4 <= end; offset += offset === 8 ? 8 : 4) {
    brands.push(bytes.toString("latin1", offset, offset + 4));
  }
  return (
    !brands.some((brand) => brand === "avif" || brand === "avis") && brands.some((brand) => HEIF_BRANDS.has(brand))
  );
}

function heifSafeMimeType(name: string, header: Uint8Array, mimeType?: string): string | undefined {
  return attachmentMetadata(name, mimeType).kind === "image" && isHeifImage(header)
    ? "application/octet-stream"
    : mimeType;
}

const heifSafeFileMimeType = Effect.fn("Attachments.heifSafeFileMimeType")(function* (
  name: string,
  path: string,
): Effect.fn.Return<string | undefined, AttachmentOperationError> {
  if (attachmentMetadata(name).kind !== "image") return undefined;
  const header = yield* attachmentCall(async () => {
    const file = await open(path, "r");
    try {
      const buffer = Buffer.alloc(HEIF_HEADER_BYTES);
      const { bytesRead } = await file.read(buffer, 0, buffer.length, 0);
      return buffer.subarray(0, bytesRead);
    } finally {
      await file.close();
    }
  });
  return heifSafeMimeType(name, header);
});

function attachmentPreviewUrl(id: string): string {
  return `openbot-attachment://file/${id}`;
}

export function toAttachmentSummary(attachment: StoredAttachment): AttachmentSummary {
  const metadata = attachmentMetadata(attachment.name, attachment.mimeType);
  return {
    id: attachment.id,
    name: attachment.name,
    size: attachment.size,
    ...metadata,
    previewUrl: attachment.previewUrl ?? null,
  };
}

interface StoredFile {
  size: number;
  sha256: string;
}

const storedFileEffect = Effect.fn("Attachments.storedFile")(function* (
  path: string,
): Effect.fn.Return<StoredFile, AttachmentOperationError> {
  const { size } = yield* attachmentCall(() => statSafe(path));
  const sha256 = yield* sha256File(path, size).pipe(Effect.mapError((error) => attachmentFailure(error.cause)));
  return { size, sha256 };
});

const repairedCopyEffect = Effect.fn("Attachments.repairedCopy")(function* (
  sourcePath: string,
  targetPath: string,
  name: string,
  expectedSource?: StoredFile,
): Effect.fn.Return<StoredFile, AttachmentOperationError> {
  const [expected, copied] = expectedSource
    ? [expectedSource, yield* storedFileEffect(targetPath)]
    : yield* Effect.all([storedFileEffect(sourcePath), storedFileEffect(targetPath)], {
        concurrency: "unbounded",
      });
  if (copied.sha256 === expected.sha256) return copied;
  const { mode } = yield* attachmentCall(() => statSafe(sourcePath));
  yield* attachmentCall(() => rm(targetPath, { force: true })).pipe(Effect.uninterruptible);
  const rewritten = yield* Effect.acquireUseRelease(
    attachmentCall(() => openReadSafe(sourcePath)),
    (source) => verifiedCopyEffect(source, targetPath, name, MAX_TOTAL_BYTES),
    (source) => attachmentCall(() => source.close()).pipe(Effect.orDie),
  );
  yield* attachmentCall(() => chmod(targetPath, mode));
  return rewritten;
});

const createWorkingCopyEffect = Effect.fn("Attachments.createWorkingCopy")(function* (
  originalPath: string,
  targetPath: string,
): Effect.fn.Return<void, AttachmentOperationError> {
  const folder = dirname(targetPath);
  yield* attachmentCall(() => mkdir(folder, { recursive: true, mode: 0o700 }));
  if (yield* attachmentCall(() => fileExists(targetPath))) return;
  const temporaryPath = join(folder, `.${randomUUID()}.tmp`);
  yield* Effect.gen(function* () {
    yield* attachmentCall(() => copyFile(originalPath, temporaryPath, constants.COPYFILE_EXCL));
    yield* repairedCopyEffect(originalPath, temporaryPath, basename(targetPath));
    yield* attachmentCall(() => chmod(temporaryPath, 0o600));
    yield* attachmentCall(() => publishWithoutReplace(temporaryPath, targetPath));
  }).pipe(Effect.ensuring(Effect.ignore(attachmentCall(() => rm(temporaryPath, { force: true })))));
}, Effect.uninterruptible);

async function fileExists(path: string): Promise<boolean> {
  try {
    return (await stat(path)).isFile();
  } catch (error) {
    if (errorCode(error) === "ENOENT") return false;
    throw error;
  }
}

async function publishWithoutReplace(temporaryPath: string, targetPath: string): Promise<void> {
  try {
    await link(temporaryPath, targetPath);
  } catch (error) {
    if (errorCode(error) === "EEXIST") return;
    if (!(await fileExists(targetPath))) await rename(temporaryPath, targetPath);
  }
}

const sha256BytesEffect = Effect.fn("Attachments.sha256Bytes")(function* (
  bytes: Uint8Array,
): Effect.fn.Return<string, AttachmentOperationError> {
  if (bytes.byteLength >= 4 * 1024 * 1024) {
    return Buffer.from(
      yield* attachmentCall(() =>
        webcrypto.subtle.digest(
          "SHA-256",
          bytes.buffer instanceof ArrayBuffer
            ? Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)
            : Buffer.from(bytes),
        ),
      ),
    ).toString("hex");
  }
  return createHash("sha256").update(bytes).digest("hex");
});

function rememberFullInode(fullInodes: Set<string>, inodeKey: string): void {
  fullInodes.add(inodeKey);
  for (const oldest of fullInodes) {
    if (fullInodes.size <= FULL_INODES_LIMIT) break;
    fullInodes.delete(oldest);
  }
}

const lockStoredTransferModeEffect = Effect.fn("Attachments.lockStoredTransferMode")(function* (
  path: string,
  mode: number,
): Effect.fn.Return<"already-locked" | "locked" | "failed"> {
  if (process.platform === "win32") return "failed";
  if ((mode & WRITE_MODE_BITS) === 0) return "already-locked";
  const readOnlyMode = mode & 0o777 & ~WRITE_MODE_BITS;
  const changed = yield* Effect.result(attachmentCall(() => chmod(path, readOnlyMode)));
  return Result.isSuccess(changed) ? "locked" : "failed";
});

const tryLinkExistingEffect = Effect.fn("Attachments.tryLinkExisting")(function* (
  transfersRoot: string,
  candidates: readonly StoredAttachment[],
  targetPath: string,
  size: number,
  sha256: string,
  fullInodes: Set<string>,
): Effect.fn.Return<boolean, AttachmentOperationError> {
  if (candidates.length === 0) return false;
  const triedInodes = new Set<string>();
  for (let index = candidates.length - 1; index >= 0; index -= 1) {
    const candidate = candidates[index];
    if (!candidate || candidate.deletedAt || candidate.size !== size || candidate.sha256 !== sha256) continue;
    const before = yield* attachmentCall(() => lstat(candidate.path, { bigint: true })).pipe(
      Effect.catch(() => Effect.succeed(null)),
    );
    if (!before?.isFile() || before.size !== BigInt(size)) continue;
    const inodeKey = `${before.dev}:${before.ino}`;
    if (triedInodes.has(inodeKey) || fullInodes.has(inodeKey)) continue;
    triedInodes.add(inodeKey);
    const resolved = yield* resolveManagedAttachmentEffect(transfersRoot, candidate);
    if (!resolved) continue;
    const confirmed = yield* attachmentCall(() => lstat(candidate.path, { bigint: true })).pipe(
      Effect.catch(() => Effect.succeed(null)),
    );
    if (
      !confirmed?.isFile() ||
      confirmed.dev !== before.dev ||
      confirmed.ino !== before.ino ||
      confirmed.size !== before.size ||
      confirmed.mtimeNs !== before.mtimeNs ||
      confirmed.ctimeNs !== before.ctimeNs
    ) {
      continue;
    }
    const lockStatus = yield* lockStoredTransferModeEffect(resolved.path, Number(confirmed.mode));
    if (lockStatus === "failed") continue;
    if (lockStatus === "locked") {
      const afterLock = yield* attachmentCall(() => lstat(resolved.path, { bigint: true })).pipe(
        Effect.catch(() => Effect.succeed(null)),
      );
      if (
        !afterLock?.isFile() ||
        afterLock.dev !== confirmed.dev ||
        afterLock.ino !== confirmed.ino ||
        afterLock.size !== confirmed.size ||
        afterLock.mtimeNs !== confirmed.mtimeNs ||
        (Number(afterLock.mode) & WRITE_MODE_BITS) !== 0
      ) {
        continue;
      }
      if (isSettled(confirmed)) rememberVerifiedFile(inodeFingerprint(sha256, afterLock));
    }
    const linked = yield* Effect.result(attachmentCall(() => link(resolved.path, targetPath)));
    if (Result.isFailure(linked)) {
      const code = errorCode(linked.failure.cause);
      if (code === "EEXIST") return yield* linked.failure;
      if (code === "EXDEV" || code === "ENOTSUP" || code === "EOPNOTSUPP" || code === "ENOSYS") return false;
      if (code === "EMLINK" || code === "EPERM" || code === "EISDIR") rememberFullInode(fullInodes, inodeKey);
      continue;
    }
    const [after, canonicalAfter] = yield* Effect.all([
      attachmentCall(() => lstat(targetPath, { bigint: true })).pipe(Effect.catch(() => Effect.succeed(null))),
      attachmentCall(() => lstat(resolved.path, { bigint: true })).pipe(Effect.catch(() => Effect.succeed(null))),
    ]);
    const sameInode =
      after?.isFile() === true &&
      canonicalAfter?.isFile() === true &&
      after.dev === confirmed.dev &&
      after.ino === confirmed.ino &&
      after.size === BigInt(size) &&
      after.mtimeNs === confirmed.mtimeNs &&
      canonicalAfter.dev === confirmed.dev &&
      canonicalAfter.ino === confirmed.ino &&
      canonicalAfter.size === BigInt(size) &&
      canonicalAfter.mtimeNs === confirmed.mtimeNs &&
      after.ctimeNs === canonicalAfter.ctimeNs &&
      (Number(after.mode) & WRITE_MODE_BITS) === 0;
    if (sameInode) {
      if (isSettled(confirmed)) rememberVerifiedFile(inodeFingerprint(sha256, canonicalAfter));
      return true;
    }
    yield* attachmentCall(() => rm(targetPath, { force: true })).pipe(Effect.ignore);
  }
  return false;
});

const linkTransferFileEffect = Effect.fn("Attachments.linkTransferFile")(function* (
  transfersRoot: string,
  candidates: readonly StoredAttachment[],
  directory: string,
  wanted: string,
  used: Set<string>,
  size: number,
  sha256: string,
  fullInodes: Set<string>,
): Effect.fn.Return<string | null, AttachmentOperationError> {
  for (;;) {
    const name = uniqueName(wanted, used);
    const target = join(directory, name);
    const linked = yield* Effect.result(
      tryLinkExistingEffect(transfersRoot, candidates, target, size, sha256, fullInodes),
    );
    if (Result.isSuccess(linked)) {
      if (linked.success) return name;
      used.delete(name.toLowerCase());
      return null;
    }
    if (errorCode(linked.failure.cause) === "EEXIST") continue;
    used.delete(name.toLowerCase());
    return yield* linked.failure;
  }
});

const hashOpenedFileEffect = Effect.fn("Attachments.hashOpenedFile")(function* (
  source: FileHandle,
  name: string,
  remainingTotalBytes: number,
): Effect.fn.Return<StoredFile, AttachmentOperationError> {
  const buffer = Buffer.allocUnsafe(64 * 1024);
  const hash = createHash("sha256");
  let position = 0;
  for (;;) {
    const { bytesRead } = yield* attachmentCall(() => source.read(buffer, 0, buffer.byteLength, position));
    if (bytesRead === 0) return { size: position, sha256: hash.digest("hex") };
    const nextPosition = position + bytesRead;
    if (nextPosition > MAX_FILE_BYTES)
      return yield* attachmentFailure(new Error(sourceText("error.attachment.namedFileOverOneGb", { name })));
    if (nextPosition > remainingTotalBytes)
      return yield* attachmentFailure(new Error(sourceText("error.attachment.totalOverTwoGb")));
    hash.update(buffer.subarray(0, bytesRead));
    position = nextPosition;
  }
});

const verifiedCopyEffect = Effect.fn("Attachments.verifiedCopy")(function* (
  source: FileHandle,
  targetPath: string,
  name: string,
  remainingTotalBytes: number,
): Effect.fn.Return<StoredFile, AttachmentOperationError> {
  const expectedSha256 = yield* copyOpenedFileEffect(source, targetPath, name, remainingTotalBytes);
  const stored = yield* storedFileEffect(targetPath);
  if (stored.sha256 !== expectedSha256)
    return yield* attachmentFailure(new Error(sourceText("error.backend.attachmentCopyFailed", { name })));
  return stored;
});

const copyOpenedFileEffect = Effect.fn("Attachments.copyOpenedFile")(
  (source: FileHandle, targetPath: string, name: string, remainingTotalBytes: number) =>
    Effect.acquireUseRelease(
      attachmentCall(() => open(targetPath, "wx", 0o600)),
      (target) =>
        Effect.gen(function* () {
          const buffer = Buffer.allocUnsafe(64 * 1024);
          const hash = createHash("sha256");
          let position = 0;
          for (;;) {
            const { bytesRead } = yield* attachmentCall(() => source.read(buffer, 0, buffer.byteLength, position));
            if (bytesRead === 0) return hash.digest("hex");
            const nextPosition = position + bytesRead;
            if (nextPosition > MAX_FILE_BYTES)
              return yield* attachmentFailure(new Error(sourceText("error.attachment.namedFileOverOneGb", { name })));
            if (nextPosition > remainingTotalBytes)
              return yield* attachmentFailure(new Error(sourceText("error.attachment.totalOverTwoGb")));
            hash.update(buffer.subarray(0, bytesRead));
            let written = 0;
            while (written < bytesRead) {
              const result = yield* attachmentCall(() =>
                target.write(buffer, written, bytesRead - written, position + written),
              );
              if (result.bytesWritten === 0)
                return yield* attachmentFailure(new Error(sourceText("error.backend.attachmentCopyFailed", { name })));
              written += result.bytesWritten;
            }
            position = nextPosition;
          }
        }),
      (target) => attachmentCall(() => target.close()).pipe(Effect.orDie),
    ),
);
