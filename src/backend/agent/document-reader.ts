import { existsSync } from "node:fs";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { INPUT_LIMITS } from "@openbot/contracts/input-limits";
import { Duration, Effect, Schema } from "effect";
import { z } from "zod";
import type { PdfTextReply, PdfTextRequest } from "./pdf-text-worker";

export const READ_DOCUMENT_MAX_FILE_BYTES = 50 * 1024 * 1024;
const READ_DEADLINE = Duration.seconds(60);

export const readDocumentToolShape = {
  path: z.string().min(1).max(INPUT_LIMITS.path).describe("An absolute path, or a path in your workspace."),
  firstPage: z.number().int().min(1).optional().describe("The first page to read. Default 1."),
};

export const readDocumentToolSchema = z.strictObject(readDocumentToolShape);

class DocumentReadFailed extends Schema.TaggedError<DocumentReadFailed>()("DocumentReadFailed", {
  reason: Schema.String,
}) {}

function workerPath(): string {
  const built = join(import.meta.dirname, "pdf-text-worker.js");
  return existsSync(built) ? built : join(import.meta.dirname, "pdf-text-worker.ts");
}

function runPdfTextWorker(request: PdfTextRequest, signal: AbortSignal): Promise<PdfTextReply> {
  const worker = new Worker(workerPath(), { workerData: request });
  const stop = () => void worker.terminate();
  signal.addEventListener("abort", stop, { once: true });
  return new Promise<PdfTextReply>((resolve, reject) => {
    worker.once("message", resolve);
    worker.once("error", reject);
    worker.once("exit", () => reject(new Error("The PDF worker stopped.")));
  }).finally(() => {
    signal.removeEventListener("abort", stop);
    stop();
  });
}

export const readPdfText = Effect.fn("DocumentReader.readPdfText")(function* (bytes: Uint8Array, firstPage: number) {
  const reply = yield* Effect.tryPromise({
    try: (signal) => runPdfTextWorker({ bytes, firstPage }, signal),
    catch: () => new DocumentReadFailed({ reason: "OpenBot could not read this PDF." }),
  }).pipe(
    Effect.timeoutOrElse({
      duration: READ_DEADLINE,
      orElse: () => Effect.fail(new DocumentReadFailed({ reason: "Reading the PDF took too long." })),
    }),
  );
  if ("failure" in reply) return yield* new DocumentReadFailed({ reason: reply.failure });
  return reply.reading;
});
