import { deflateSync } from "node:zlib";

const REPEAT_LOOP_COMPRESSION_RATIO = 2.4;
const MAXIMUM_LETTERS_PER_SECOND = 12;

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
  const letters = Array.from(text).filter((character) => /[\p{L}\p{N}]/u.test(character)).length;
  return letters > audioSeconds * MAXIMUM_LETTERS_PER_SECOND && compressionRatio(text) > REPEAT_LOOP_COMPRESSION_RATIO;
}
