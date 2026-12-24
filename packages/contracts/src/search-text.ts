export interface SearchMatchPart {
  text: string;
  match: boolean;
}

const PLAIN_LETTERS: Readonly<Record<string, string>> = {
  æ: "ae",
  đ: "d",
  ð: "d",
  ħ: "h",
  ı: "i",
  ł: "l",
  ŋ: "n",
  ø: "o",
  œ: "oe",
  ß: "ss",
  þ: "th",
  ŧ: "t",
};
const SPECIAL_LETTER = new RegExp(`[${Object.keys(PLAIN_LETTERS).join("")}]`, "gu");
const LETTER_THAT_GROWS = /[æœßþ]/iu;
const NON_ASCII = /[^\p{ASCII}]/u;
const MARKED_LATIN_LETTER = /[a-z]\p{M}+|(?![a-z])\p{Script=Latin}\p{M}*/gu;
const HANGUL_OR_MARKED_CHARACTER =
  /(?:[\u1100-\u1112][\u1161-\u1175]|[\uac00-\ud7a3])[\u11a8-\u11c2]?|\P{M}\p{M}*|\p{M}+/gu;

export function plainLatinLetters(lowercase: string): string {
  return lowercase.replace(SPECIAL_LETTER, (letter) => PLAIN_LETTERS[letter] ?? letter);
}

export function foldLetters(text: string): string {
  const lowercase = text.toLowerCase();
  if (!NON_ASCII.test(text)) return lowercase;
  return lowercase
    .normalize("NFC")
    .replaceAll("ς", "σ")
    .replace(MARKED_LATIN_LETTER, (letter) => plainLatinLetters(letter.normalize("NFD").replace(/\p{M}/gu, "")));
}

export function foldSearchText(text: string): string {
  return foldLetters(text.trim().replace(/\s+/gu, " "));
}

function keepsPositions(text: string, folded: string): boolean {
  return folded.length === text.length && !LETTER_THAT_GROWS.test(text) && text.normalize("NFC") === text;
}

interface SearchRange {
  start: number;
  end: number;
}

function findSearchRanges(text: string, query: string): SearchRange[] {
  const needle = foldSearchText(query);
  if (!needle) return [];
  const folded = foldLetters(text);
  const found: number[] = [];
  for (let at = folded.indexOf(needle); at >= 0; at = folded.indexOf(needle, at + needle.length)) found.push(at);
  if (found.length === 0) return [];
  if (keepsPositions(text, folded)) return found.map((start) => ({ start, end: start + needle.length }));
  const starts: number[] = [];
  const ends: number[] = [];
  const sizes = new Map<string, number>();
  for (const { 0: character, index } of text.matchAll(HANGUL_OR_MARKED_CHARACTER)) {
    const size = sizes.get(character) ?? foldLetters(character).length;
    sizes.set(character, size);
    for (let unit = 0; unit < size; unit += 1) {
      starts.push(index);
      ends.push(index + character.length);
    }
  }
  if (starts.length !== folded.length) return [];
  const ranges: SearchRange[] = [];
  for (const at of found) {
    const start = starts[at] ?? 0;
    const end = ends[at + needle.length - 1] ?? text.length;
    if (start >= (ranges.at(-1)?.end ?? 0)) ranges.push({ start, end });
  }
  return ranges;
}

export function searchMatchParts(text: string, query: string): SearchMatchPart[] {
  const parts: SearchMatchPart[] = [];
  let cursor = 0;
  for (const { start, end } of findSearchRanges(text, query)) {
    if (start > cursor) parts.push({ text: text.slice(cursor, start), match: false });
    parts.push({ text: text.slice(start, end), match: true });
    cursor = end;
  }
  if (cursor < text.length || parts.length === 0) parts.push({ text: text.slice(cursor), match: false });
  return parts;
}

export function searchSnippet(text: string, query: string, lead = 32): string {
  const index = findSearchRanges(text, query)[0]?.start ?? -1;
  if (index <= lead) return text;
  const start = index - lead;
  const wordStart = text.indexOf(" ", start);
  return `…${text.slice(wordStart >= 0 && wordStart < index ? wordStart + 1 : start)}`;
}
