import { deflateSync } from "node:zlib";
import type { VoiceTranscriptionEngine } from "./voice-transcription-protocol";

const SAMPLE_RATE = 16_000;
export const WHISPER_TOKENS_PER_SECOND = 15;
const WHISPER_MAXIMUM_TOKENS = 224;
const TOKEN_LIMIT_SHARE = 0.9;
const REPEAT_LOOP_COMPRESSION_RATIO = 2.4;
const REPEATED_LETTER_RUN = 10;
const REPEATED_LETTER_SHARE = 0.6;
const MIN_SINGLE_WORD_REPEATS = 15;
const MIN_PHRASE_WORDS = 2;
const MAX_PHRASE_WORDS = 12;
const MIN_LONG_PHRASE_REPEATS = 4;
const MIN_LONG_PHRASE_TOTAL_WORDS = 16;
const MIN_SHORT_PHRASE_REPEATS = 5;
const MIN_SHORT_PHRASE_TOTAL_WORDS = 12;
const MIN_UNSPACED_UNIT_LENGTH = 2;
const MAX_UNSPACED_UNIT_LENGTH = 24;
const MIN_UNSPACED_REPEATS = 5;
const MIN_UNSPACED_TOTAL_CHARS = 16;

const WORD_PATTERN = /[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu;
const UNSPACED_SCRIPT =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

export interface DecodedTranscript {
  text: string;
  tokens: number;
}

export function isDecodedRepeatLoop(
  engine: VoiceTranscriptionEngine,
  { text, tokens }: DecodedTranscript,
  samples: number,
): boolean {
  if (hasTextRepeatLoop(text)) return true;
  if (engine !== "whisper") return false;
  const tokenLimit = Math.min(Math.floor((samples / SAMPLE_RATE) * WHISPER_TOKENS_PER_SECOND), WHISPER_MAXIMUM_TOKENS);
  const stoppedAtLimit = tokens >= tokenLimit * TOKEN_LIMIT_SHARE;
  return stoppedAtLimit && compressionRatio(text) > REPEAT_LOOP_COMPRESSION_RATIO;
}

export function hasTextRepeatLoop(text: string): boolean {
  return isMostlyOneRepeatedLetter(text) || hasRepeatedWordPhrase(text) || hasRepeatedUnspacedPhrase(text);
}

function isMostlyOneRepeatedLetter(text: string): boolean {
  const letters = Array.from(text).filter((character) => /\p{L}/u.test(character));
  let longestRun = 0;
  let run = 0;
  letters.forEach((letter, index) => {
    run = letter === letters[index - 1] ? run + 1 : 1;
    longestRun = Math.max(longestRun, run);
  });
  return longestRun >= REPEATED_LETTER_RUN && longestRun >= letters.length * REPEATED_LETTER_SHARE;
}

function hasRepeatedWordPhrase(text: string): boolean {
  const words = Array.from(text.toLowerCase().matchAll(WORD_PATTERN), (match) => match[0]);
  if (words.length < MIN_SHORT_PHRASE_TOTAL_WORDS) return false;
  if (hasSingleWordRun(words)) return true;
  const maxUnit = Math.min(MAX_PHRASE_WORDS, Math.floor(words.length / MIN_LONG_PHRASE_REPEATS));
  for (let unit = MIN_PHRASE_WORDS; unit <= maxUnit; unit += 1) {
    if (hasConsecutiveUnitLoop(words, unit, isPhraseLoopCount)) return true;
  }
  return false;
}

function hasSingleWordRun(words: readonly string[]): boolean {
  let run = 1;
  for (let index = 1; index < words.length; index += 1) {
    run = words[index] === words[index - 1] ? run + 1 : 1;
    if (run >= MIN_SINGLE_WORD_REPEATS) return true;
  }
  return false;
}

function isPhraseLoopCount(repeats: number, unit: number): boolean {
  const total = repeats * unit;
  return (
    (repeats >= MIN_SHORT_PHRASE_REPEATS && total >= MIN_SHORT_PHRASE_TOTAL_WORDS) ||
    (repeats >= MIN_LONG_PHRASE_REPEATS && total >= MIN_LONG_PHRASE_TOTAL_WORDS)
  );
}

function hasRepeatedUnspacedPhrase(text: string): boolean {
  if (!UNSPACED_SCRIPT.test(text)) return false;
  const chars = Array.from(text).filter((character) => /[\p{L}\p{N}]/u.test(character));
  if (chars.length < MIN_UNSPACED_TOTAL_CHARS) return false;
  const maxUnit = Math.min(MAX_UNSPACED_UNIT_LENGTH, Math.floor(chars.length / MIN_UNSPACED_REPEATS));
  for (let unit = MIN_UNSPACED_UNIT_LENGTH; unit <= maxUnit; unit += 1) {
    if (hasConsecutiveUnitLoop(chars, unit, isUnspacedLoopCount)) return true;
  }
  return false;
}

function isUnspacedLoopCount(repeats: number, unit: number): boolean {
  return repeats >= MIN_UNSPACED_REPEATS && repeats * unit >= MIN_UNSPACED_TOTAL_CHARS;
}

function hasConsecutiveUnitLoop(
  items: readonly string[],
  unit: number,
  isLoop: (repeats: number, unit: number) => boolean,
): boolean {
  for (let start = 0; start + unit * 2 <= items.length; start += 1) {
    let repeats = 1;
    let offset = start + unit;
    while (offset + unit <= items.length && sameSlice(items, start, offset, unit)) {
      repeats += 1;
      if (isLoop(repeats, unit)) return true;
      offset += unit;
    }
  }
  return false;
}

function sameSlice(items: readonly string[], leftStart: number, rightStart: number, length: number): boolean {
  for (let step = 0; step < length; step += 1) {
    if (items[leftStart + step] !== items[rightStart + step]) return false;
  }
  return true;
}

function compressionRatio(text: string): number {
  const codes = new Map<string, number>();
  const characters = Uint8Array.from(text, (character) => {
    const code = codes.get(character) ?? codes.size % 256;
    codes.set(character, code);
    return code;
  });
  return characters.byteLength === 0 ? 0 : characters.byteLength / deflateSync(characters).byteLength;
}
