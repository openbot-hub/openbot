import { existsSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import type { VoiceTranscriptionContext } from "@openbot/contracts/ipc";
import {
  joinTinyAsrWords,
  normalizeTinyAsrLanguage,
  TINYASR_LID_FILE,
  TINYASR_PACKS,
  TINYASR_PARA_FILE,
  type TinyAsrPack,
  type TinyAsrWord,
  tinyAsrCodeForLanguage,
  tinyAsrPackForLanguage,
} from "@openbot/contracts/tinyasr-models";
import type * as Koffi from "koffi";

const MAX_LOADED_PACKS = 3;
const PACK_IDLE_TTL_MS = 600_000;
const MAX_TINYASR_THREADS = 4;
const TINYASR_BEAM_WIDTH = 4;
const TINYASR_CONTEXT_SCORE = 1.5;
const ERROR_BUFFER_BYTES = 512;
const LANG_BUFFER_BYTES = 32;
const requireModule = createRequire(import.meta.url);

export function tinyAsrLibraryName(platform: NodeJS.Platform = process.platform): string {
  if (platform === "darwin") return "libtinyasr.dylib";
  if (platform === "win32") return "tinyasr.dll";
  return "libtinyasr.so";
}

interface TinyAsrFfi {
  tinyasr_load_file: (asrPath: string, vadPath: string, err: Buffer, errLen: number) => unknown;
  tinyasr_set_para_file: (model: unknown, paraPath: string, err: Buffer, errLen: number) => number;
  tinyasr_set_threads: (model: unknown, threads: number) => void;
  tinyasr_free: (model: unknown) => void;
  tinyasr_file_new: (model: unknown, lang: string, beam: number, err: Buffer, errLen: number) => unknown;
  tinyasr_file_set_context: (
    file: unknown,
    title: string | null,
    description: string | null,
    caption: string | null,
    score: number,
  ) => void;
  tinyasr_file_push: (file: unknown, pcm: Float32Array, count: number) => void;
  tinyasr_file_finish: (file: unknown) => void;
  tinyasr_file_next: (file: unknown) => string | null;
  tinyasr_file_free: (file: unknown) => void;
  tinylid_load: (model: Uint8Array, len: number) => unknown;
  tinylid_set_vad: (model: unknown, vad: Uint8Array, len: number) => number;
  tinylid_set_threads: (model: unknown, threads: number) => void;
  tinylid_detect: (
    model: unknown,
    audio: Float32Array,
    count: number,
    candidates: string,
    langOut: Buffer,
    langLen: number,
    probOut: Float32Array,
  ) => number;
  tinylid_free: (model: unknown) => void;
}

interface LoadedPack {
  key: string;
  handle: unknown;
  lastUsedAt: number;
}

interface LoadedLid {
  key: string;
  handle: unknown;
}

let loadedLibrary: { path: string; ffi: TinyAsrFfi } | null = null;
const loadedPacks = new Map<string, LoadedPack>();
let packEvictTimer: NodeJS.Timeout | null = null;
let loadedLid: LoadedLid | null = null;

function schedulePackEviction(): void {
  if (packEvictTimer) clearTimeout(packEvictTimer);
  packEvictTimer = null;
  if (loadedPacks.size === 0 || !loadedLibrary) return;
  let earliestExpiry = Number.POSITIVE_INFINITY;
  for (const pack of loadedPacks.values()) {
    const expiry = pack.lastUsedAt + PACK_IDLE_TTL_MS;
    if (expiry < earliestExpiry) earliestExpiry = expiry;
  }
  const delayMs = Math.max(1_000, earliestExpiry - Date.now());
  packEvictTimer = setTimeout(() => {
    evictExpiredPacks();
  }, delayMs);
  packEvictTimer.unref();
}

function evictExpiredPacks(now = Date.now()): void {
  if (!loadedLibrary) return;
  for (const [key, pack] of loadedPacks) {
    if (now - pack.lastUsedAt >= PACK_IDLE_TTL_MS) {
      loadedPacks.delete(key);
      loadedLibrary.ffi.tinyasr_free(pack.handle);
    }
  }
  schedulePackEviction();
}

function readCString(buffer: Buffer): string {
  const zero = buffer.indexOf(0);
  return buffer.subarray(0, zero >= 0 ? zero : buffer.length).toString("utf8");
}

function loadTinyAsrLibrary(libraryPath: string): TinyAsrFfi {
  if (loadedLibrary?.path === libraryPath) return loadedLibrary.ffi;
  const koffi: typeof Koffi = requireModule("koffi");
  const library = koffi.load(libraryPath);
  const ffi: TinyAsrFfi = {
    tinyasr_load_file: library.func("void* tinyasr_load_file(const char*, const char*, char*, size_t)"),
    tinyasr_set_para_file: library.func("int tinyasr_set_para_file(void*, const char*, char*, size_t)"),
    tinyasr_set_threads: library.func("void tinyasr_set_threads(void*, uint32_t)"),
    tinyasr_free: library.func("void tinyasr_free(void*)"),
    tinyasr_file_new: library.func("void* tinyasr_file_new(const void*, const char*, uint32_t, char*, size_t)"),
    tinyasr_file_set_context: library.func(
      "void tinyasr_file_set_context(void*, const char*, const char*, const char*, float)",
    ),
    tinyasr_file_push: library.func("void tinyasr_file_push(void*, const float*, size_t)"),
    tinyasr_file_finish: library.func("void tinyasr_file_finish(void*)"),
    tinyasr_file_next: library.func("const char* tinyasr_file_next(void*)"),
    tinyasr_file_free: library.func("void tinyasr_file_free(void*)"),
    tinylid_load: library.func("void* tinylid_load(const uint8_t*, size_t)"),
    tinylid_set_vad: library.func("int32_t tinylid_set_vad(void*, const uint8_t*, size_t)"),
    tinylid_set_threads: library.func("void tinylid_set_threads(void*, uint32_t)"),
    tinylid_detect: library.func(
      "int32_t tinylid_detect(const void*, const float*, size_t, const char*, char*, size_t, float*)",
    ),
    tinylid_free: library.func("void tinylid_free(void*)"),
  };
  loadedLibrary = { path: libraryPath, ffi };
  return ffi;
}

function tinyAsrThreads(numThreads: number): number {
  return Math.max(1, Math.min(numThreads, MAX_TINYASR_THREADS));
}

function getOrLoadPack(
  ffi: TinyAsrFfi,
  packPath: string,
  vadPath: string,
  paraPath: string | null,
  threads: number,
): LoadedPack {
  const key = [packPath, vadPath, paraPath ?? "", threads].join("\n");
  const existing = loadedPacks.get(key);
  if (existing) {
    existing.lastUsedAt = Date.now();
    loadedPacks.delete(key);
    loadedPacks.set(key, existing);
    schedulePackEviction();
    return existing;
  }
  const errorBuffer = Buffer.alloc(ERROR_BUFFER_BYTES);
  const handle = ffi.tinyasr_load_file(packPath, vadPath, errorBuffer, errorBuffer.length);
  if (!handle) {
    const reason = readCString(errorBuffer) || "tinyasr_load_file returned null";
    throw new TinyAsrFailure("model-load-failed", reason);
  }
  if (paraPath && existsSync(paraPath)) {
    errorBuffer.fill(0);
    ffi.tinyasr_set_para_file(handle, paraPath, errorBuffer, errorBuffer.length);
  }
  ffi.tinyasr_set_threads(handle, threads);
  while (loadedPacks.size >= MAX_LOADED_PACKS) {
    const oldest = loadedPacks.keys().next().value;
    if (oldest === undefined) break;
    const evicted = loadedPacks.get(oldest);
    loadedPacks.delete(oldest);
    if (evicted) ffi.tinyasr_free(evicted.handle);
  }
  const created: LoadedPack = { key, handle, lastUsedAt: Date.now() };
  loadedPacks.set(key, created);
  schedulePackEviction();
  return created;
}

function getOrLoadLid(ffi: TinyAsrFfi, lidPath: string, vadPath: string, threads: number): LoadedLid | null {
  if (!existsSync(lidPath) || !existsSync(vadPath)) return null;
  const key = [lidPath, vadPath, threads].join("\n");
  if (loadedLid?.key === key) return loadedLid;
  if (loadedLid) {
    ffi.tinylid_free(loadedLid.handle);
    loadedLid = null;
  }
  const lidBytes = readFileSync(lidPath);
  const handle = ffi.tinylid_load(lidBytes, lidBytes.byteLength);
  if (!handle) return null;
  const vadBytes = readFileSync(vadPath);
  ffi.tinylid_set_vad(handle, vadBytes, vadBytes.byteLength);
  ffi.tinylid_set_threads(handle, threads);
  loadedLid = { key, handle };
  return loadedLid;
}

function installedPacksIn(modelDirectory: string): TinyAsrPack[] {
  return TINYASR_PACKS.filter((entry) => existsSync(join(modelDirectory, entry.unpackedName)));
}

interface CandidateChoice {
  language: string;
  code: string;
  pack: TinyAsrPack;
}

function resolveCandidates(
  installed: readonly TinyAsrPack[],
  requested: readonly string[] | undefined,
): CandidateChoice[] {
  const installedIds = new Set(installed.map((pack) => pack.id));
  const choices: CandidateChoice[] = [];
  const seen = new Set<string>();
  const addLanguage = (language: string) => {
    const normalized = normalizeTinyAsrLanguage(language);
    if (seen.has(normalized)) return;
    const pack = tinyAsrPackForLanguage(normalized);
    const code = tinyAsrCodeForLanguage(normalized);
    if (!pack || !code || !installedIds.has(pack.id)) return;
    seen.add(normalized);
    choices.push({ language: normalized, code, pack });
  };
  if (requested && requested.length > 0) {
    for (const language of requested) addLanguage(language);
  }
  if (choices.length === 0) {
    for (const pack of installed) {
      for (const language of pack.languages) addLanguage(language);
    }
  }
  return choices;
}

function parseWordsChunk(raw: string): TinyAsrWord[] {
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) return [];
  const words: TinyAsrWord[] = [];
  for (const item of parsed) {
    if (typeof item === "object" && item !== null && "text" in item && typeof item.text === "string") {
      const joinFlag = "join" in item && item.join === true;
      words.push(joinFlag ? { text: item.text, join: true } : { text: item.text });
    }
  }
  return words;
}

export class TinyAsrFailure extends Error {
  constructor(
    readonly category: "runtime-unavailable" | "model-load-failed" | "inference-failed",
    readonly detail?: string,
  ) {
    super(detail ?? category);
  }
}

export interface TinyAsrTranscribeOptions {
  libraryPath: string;
  modelDirectory: string;
  speechDetector: string;
  language: string;
  candidateLanguages?: readonly string[] | undefined;
  numThreads: number;
  context?: VoiceTranscriptionContext | undefined;
  samples: Float32Array;
}

export function transcribeWithTinyAsr(options: TinyAsrTranscribeOptions): string {
  let ffi: TinyAsrFfi;
  try {
    ffi = loadTinyAsrLibrary(options.libraryPath);
  } catch (error) {
    throw new TinyAsrFailure("runtime-unavailable", error instanceof Error ? error.message : String(error));
  }
  const threads = tinyAsrThreads(options.numThreads);
  const installed = installedPacksIn(options.modelDirectory);
  if (installed.length === 0) throw new TinyAsrFailure("model-load-failed", "No TinyASR language packs installed.");
  const paraCandidate = join(options.modelDirectory, TINYASR_PARA_FILE.unpackedName);
  const paraPath = existsSync(paraCandidate) ? paraCandidate : null;
  const lidPath = join(options.modelDirectory, TINYASR_LID_FILE.unpackedName);

  const explicit = options.language.trim();
  let chosen: CandidateChoice | undefined;
  if (explicit) {
    const normalized = normalizeTinyAsrLanguage(explicit);
    const pack = tinyAsrPackForLanguage(normalized);
    const code = tinyAsrCodeForLanguage(normalized);
    if (pack && code && existsSync(join(options.modelDirectory, pack.unpackedName))) {
      chosen = { language: normalized, code, pack };
    }
  }

  const candidates = chosen ? [chosen] : resolveCandidates(installed, options.candidateLanguages);
  const primary = candidates[0];
  if (!primary) throw new TinyAsrFailure("model-load-failed", "No matching TinyASR language pack found.");

  if (options.samples.length === 0) {
    getOrLoadPack(
      ffi,
      join(options.modelDirectory, primary.pack.unpackedName),
      options.speechDetector,
      paraPath,
      threads,
    );
    if (candidates.length > 1) getOrLoadLid(ffi, lidPath, options.speechDetector, threads);
    return "";
  }

  let selected = primary;
  if (chosen || candidates.length <= 1) {
    if (loadedLid) {
      ffi.tinylid_free(loadedLid.handle);
      loadedLid = null;
    }
  } else {
    const lid = getOrLoadLid(ffi, lidPath, options.speechDetector, threads);
    if (lid) {
      const candidateList = candidates.map((entry) => entry.code).join(",");
      const langOut = Buffer.alloc(LANG_BUFFER_BYTES);
      const probOut = new Float32Array(1);
      const detected = ffi.tinylid_detect(
        lid.handle,
        options.samples,
        options.samples.length,
        candidateList,
        langOut,
        langOut.length,
        probOut,
      );
      if (detected === 0) return "";
      if (detected === 1) {
        const detectedCode = readCString(langOut);
        const match = candidates.find((entry) => entry.code.toLowerCase() === detectedCode.toLowerCase());
        if (match) selected = match;
      }
    }
  }

  const model = getOrLoadPack(
    ffi,
    join(options.modelDirectory, selected.pack.unpackedName),
    options.speechDetector,
    paraPath,
    threads,
  );
  const errorBuffer = Buffer.alloc(ERROR_BUFFER_BYTES);
  const file = ffi.tinyasr_file_new(model.handle, selected.code, TINYASR_BEAM_WIDTH, errorBuffer, errorBuffer.length);
  if (!file) {
    const reason = readCString(errorBuffer) || "tinyasr_file_new failed";
    throw new TinyAsrFailure("inference-failed", reason);
  }
  try {
    const title = options.context?.title?.trim() || null;
    const description = options.context?.description?.trim() || null;
    if (title || description) {
      ffi.tinyasr_file_set_context(file, title, description, null, TINYASR_CONTEXT_SCORE);
    }
    ffi.tinyasr_file_push(file, options.samples, options.samples.length);
    ffi.tinyasr_file_finish(file);
    const words: TinyAsrWord[] = [];
    while (true) {
      const raw = ffi.tinyasr_file_next(file);
      if (!raw) break;
      words.push(...parseWordsChunk(raw));
    }
    return joinTinyAsrWords(words);
  } catch (error) {
    if (error instanceof TinyAsrFailure) throw error;
    throw new TinyAsrFailure("inference-failed", error instanceof Error ? error.message : String(error));
  } finally {
    ffi.tinyasr_file_free(file);
  }
}

export function clearTinyAsrCache(): void {
  if (packEvictTimer) clearTimeout(packEvictTimer);
  packEvictTimer = null;
  if (!loadedLibrary) return;
  for (const pack of loadedPacks.values()) loadedLibrary.ffi.tinyasr_free(pack.handle);
  loadedPacks.clear();
  if (loadedLid) {
    loadedLibrary.ffi.tinylid_free(loadedLid.handle);
    loadedLid = null;
  }
}
