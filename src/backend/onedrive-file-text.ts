import type { DynamicRecord } from "@openbot/contracts/runtime-values";
import { Effect } from "effect";
import { readPdfText, startThatFits, TEXT_BYTES } from "./agent/document-reader";
import { htmlToText } from "./html-text";
import { readLimitedBody } from "./limited-body";
import {
  GraphToolError,
  GraphUnauthorizedError,
  graphHttpError,
  MICROSOFT_GRAPH_API_URL,
  type MicrosoftGraphMcpOptions,
} from "./microsoft-graph-client";
import { type OfficeTextKind, officeText } from "./office-text";

export const ONEDRIVE_MAX_FILE_BYTES = 25 * 1024 * 1024;
const DOWNLOAD_TIMEOUT_MS = 45_000;

type FileKind = OfficeTextKind | "pdf" | "html" | "text";

const TEXT_EXTENSIONS: ReadonlySet<string> = new Set([
  "bat",
  "c",
  "cfg",
  "conf",
  "cpp",
  "cs",
  "css",
  "csv",
  "go",
  "h",
  "ics",
  "ini",
  "java",
  "js",
  "json",
  "jsonl",
  "kt",
  "log",
  "md",
  "markdown",
  "php",
  "ps1",
  "py",
  "rb",
  "rs",
  "sh",
  "sql",
  "srt",
  "svg",
  "swift",
  "tex",
  "toml",
  "ts",
  "tsv",
  "tsx",
  "txt",
  "vtt",
  "xml",
  "yaml",
  "yml",
]);

export function oneDriveFileKind(name: string, mimeType: string | null): FileKind | null {
  const dot = name.lastIndexOf(".");
  const extension = dot === -1 ? "" : name.slice(dot + 1).toLowerCase();
  if (extension === "pdf" || extension === "docx" || extension === "pptx" || extension === "xlsx") return extension;
  if (extension === "docm" || extension === "pptm" || extension === "xlsm")
    return extension === "docm" ? "docx" : extension === "pptm" ? "pptx" : "xlsx";
  if (extension === "html" || extension === "htm") return "html";
  if (TEXT_EXTENSIONS.has(extension) || mimeType?.toLowerCase().startsWith("text/")) return "text";
  return null;
}

export const downloadOneDriveFile = Effect.fn("OneDriveMcp.downloadFile")(function* (
  token: string,
  itemId: string,
  signal: AbortSignal | undefined,
  options: MicrosoftGraphMcpOptions,
): Effect.fn.Return<Uint8Array, GraphUnauthorizedError | GraphToolError> {
  const run = options.fetch ?? fetch;
  const baseUrl = (options.apiUrl ?? MICROSOFT_GRAPH_API_URL).replace(/\/+$/u, "");
  const timeout = AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS);
  const stop = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const failed = () => new GraphToolError({ message: "Could not download the file from OneDrive. Try again." });
  const answer = yield* Effect.tryPromise({
    try: () =>
      run(`${baseUrl}/me/drive/items/${encodeURIComponent(itemId)}/content`, {
        method: "GET",
        headers: { Authorization: `Bearer ${token}` },
        redirect: "manual",
        signal: stop,
      }),
    catch: failed,
  });
  if (answer.status === 200) return yield* limitedFile(answer);
  yield* Effect.promise(() => answer.body?.cancel().catch(() => undefined) ?? Promise.resolve());
  if (answer.status === 401) return yield* new GraphUnauthorizedError();
  if (answer.status < 300 || answer.status >= 400) return yield* graphHttpError(answer.status, null);
  const location = answer.headers.get("location") ?? "";
  if (!URL.canParse(location) || new URL(location).protocol !== "https:") return yield* failed();
  const file = yield* Effect.tryPromise({
    try: () => run(location, { method: "GET", redirect: "error", signal: stop }),
    catch: failed,
  });
  if (!file.ok) {
    yield* Effect.promise(() => file.body?.cancel().catch(() => undefined) ?? Promise.resolve());
    return yield* failed();
  }
  return yield* limitedFile(file);
});

function limitedFile(response: Response): Effect.Effect<Uint8Array, GraphToolError> {
  return readLimitedBody(
    response,
    ONEDRIVE_MAX_FILE_BYTES,
    (reason) =>
      new GraphToolError({
        message:
          reason === "too-large"
            ? "The file is larger than 25 MB, so OpenBot cannot read it. Give the user the link to the file."
            : "Could not download the file from OneDrive. Try again.",
      }),
  );
}

function decodeText(bytes: Uint8Array): string {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

function plainFileText(bytes: Uint8Array, kind: Exclude<FileKind, "pdf">): { text: string; complete: boolean } {
  if (kind === "docx" || kind === "pptx" || kind === "xlsx") return officeText(bytes, kind);
  const text = decodeText(bytes);
  if (text.includes("\0")) throw new Error("The file is not a text file.");
  return { text: kind === "html" ? htmlToText(text) : text, complete: true };
}

export const oneDriveFileText = Effect.fn("OneDriveMcp.fileText")(function* (
  bytes: Uint8Array,
  kind: FileKind,
  place: { firstPage: number | undefined; offset: number },
): Effect.fn.Return<DynamicRecord, GraphToolError> {
  if (kind === "pdf") {
    const reading = yield* readPdfText(
      bytes,
      { firstPage: place.firstPage ?? 1, offset: place.offset },
      (text) => text,
      "read_file",
    ).pipe(Effect.mapError((error) => new GraphToolError({ message: error.reason })));
    return { ...reading };
  }
  if (place.firstPage !== undefined && place.firstPage !== 1)
    return yield* new GraphToolError({ message: "Only PDF files have pages. Use offset for other files." });
  const { text, complete } = yield* Effect.try({
    try: () => plainFileText(bytes, kind),
    catch: () =>
      new GraphToolError({
        message: "OpenBot could not read the text of this file. Give the user the link to the file.",
      }),
  });
  if (place.offset > 0 && place.offset >= text.length)
    return yield* new GraphToolError({ message: `The file has only ${text.length} characters.` });
  const rest = text.slice(place.offset);
  const shown = startThatFits(rest, TEXT_BYTES);
  const nextOffset = shown.length < rest.length ? place.offset + shown.length : null;
  const notes = [
    ...(text.trim() ? [] : ["The file has no text."]),
    ...(nextOffset === null ? [] : [`Call read_file again with offset ${nextOffset} for the next part.`]),
    ...(complete ? [] : ["The file has more text than OpenBot can read. The end is not included."]),
    ...(kind === "xlsx" ? ["Dates in a spreadsheet can show as serial numbers."] : []),
  ];
  return { totalLength: text.length, nextOffset, note: notes.join(" ") || null, text: shown };
});
