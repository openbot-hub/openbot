import { deflateSync } from "node:zlib";

const REPEAT_LOOP_COMPRESSION_RATIO = 2.4;
const LONGEST_LOOP_CHECK_SECONDS = 60;
const MAXIMUM_LETTERS_PER_SECOND = 12;
const SHORT_AUDIO_SECONDS = 10;
const SHORT_AUDIO_MAXIMUM_LETTERS_PER_SECOND = 10;

function compressionRatio(text: string): number {
  const codes = new Map<string, number>();
  const characters = Uint8Array.from(text, (character) => {
    const code = codes.get(character) ?? codes.size % 256;
    codes.set(character, code);
    return code;
  });
  return characters.byteLength === 0 ? 0 : characters.byteLength / deflateSync(characters).byteLength;
}

export function isDenseRepeatLoop(text: string, audioSeconds: number): boolean {
  if (audioSeconds > LONGEST_LOOP_CHECK_SECONDS) return false;
  const letters = Array.from(text).filter((character) => /[\p{L}\p{N}]/u.test(character)).length;
  const lettersPerSecond =
    audioSeconds <= SHORT_AUDIO_SECONDS ? SHORT_AUDIO_MAXIMUM_LETTERS_PER_SECOND : MAXIMUM_LETTERS_PER_SECOND;
  return letters > audioSeconds * lettersPerSecond && compressionRatio(text) > REPEAT_LOOP_COMPRESSION_RATIO;
}
