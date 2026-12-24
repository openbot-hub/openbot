const RTL_LETTER = /[֐-ࣿיִ-﷿ﹰ-ﻼ\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;
const LETTER = /\p{L}/u;
const NON_PROSE = /@\[[^\]\r\n]*\]\([^)\r\n]*\)|`[^`\n]*`|https?:\/\/\S+/gu;

export type TextDirection = "ltr" | "rtl";

export function textDirection(text: string): TextDirection | undefined {
  const letter = LETTER.exec(text)?.[0];
  if (!letter) return undefined;
  return RTL_LETTER.test(letter) ? "rtl" : "ltr";
}

const LABEL_END = /[:：]$/u;

function latinFirstLineReadsRightToLeft(line: string): boolean {
  let rightToLeftWords = 0;
  let latinWords = 0;
  for (const word of line.split(/\s+/u)) {
    const direction = textDirection(word);
    if (direction === "rtl") rightToLeftWords += 1;
    else if (direction === "ltr") {
      if (rightToLeftWords === 0 && LABEL_END.test(word)) return false;
      latinWords += 1;
    }
  }
  return rightToLeftWords > latinWords;
}

const SYMBOL = /\p{So}/u;

function startsWithSymbol(line: string): boolean {
  const firstLetter = LETTER.exec(line);
  return firstLetter !== null && SYMBOL.test(line.slice(0, firstLetter.index));
}

export function blockDirectionOverride(text: string): "rtl" | undefined {
  let needsOverride = false;
  for (const line of text.split("\n")) {
    const direction = textDirection(line);
    if (direction === "rtl" && startsWithSymbol(line)) needsOverride = true;
    if (direction !== "ltr") continue;
    if (!latinFirstLineReadsRightToLeft(line)) return undefined;
    needsOverride = true;
  }
  return needsOverride ? "rtl" : undefined;
}

export type VotedDirection = TextDirection | "unclear";

const LOWERCASE_START = /^\P{L}*\p{Ll}/u;
const SENTENCE_LOWERCASE_WORDS = 2;
const GREETING_END = /,\s*$/u;

function countWords(words: readonly string[], direction: TextDirection): number {
  return words.filter((word) => textDirection(word) === direction).length;
}

function readsAsLatinSentence(line: string): boolean {
  const words = line.split(/\s+/u).filter((word) => textDirection(word) !== undefined);
  const firstRightToLeft = words.findIndex((word) => textDirection(word) === "rtl");
  if (firstRightToLeft === -1 || GREETING_END.test(line)) return true;
  const lowercaseWordsBefore = words.slice(1, firstRightToLeft).filter((word) => LOWERCASE_START.test(word)).length;
  const rest = words.slice(firstRightToLeft);
  return lowercaseWordsBefore >= SENTENCE_LOWERCASE_WORDS || countWords(rest, "ltr") >= countWords(rest, "rtl");
}

function hasMoreRightToLeftWords(line: string): boolean {
  const words = line.split(/\s+/u);
  return countWords(words, "rtl") > countWords(words, "ltr");
}

export function votedTextDirection(text: string): VotedDirection | undefined {
  const direction = blockDirectionOverride(text) ?? textDirection(text);
  if (direction !== "ltr") return direction;
  const holdsSentence = text.split("\n").some((line) => textDirection(line) === "ltr" && readsAsLatinSentence(line));
  return holdsSentence ? "ltr" : "unclear";
}

function writtenLines(text: string): string[] {
  const lines = text.split("\n");
  return lines.length > 1 && !hasMoreRightToLeftWords(lines.at(-1) ?? "") ? lines.slice(0, -1) : lines;
}

export function surroundingDirectionOverride(
  text: string,
  surroundings: TextDirection | undefined,
  beingWritten: boolean,
): "rtl" | undefined {
  if (surroundings !== "rtl" || textDirection(text) !== "ltr") return undefined;
  if (!beingWritten) return votedTextDirection(text) === "unclear" ? "rtl" : undefined;
  const lines = writtenLines(text);
  const settled = lines.every((line) => textDirection(line) !== "ltr" || hasMoreRightToLeftWords(line));
  return settled && votedTextDirection(lines.join("\n")) !== "ltr" ? "rtl" : undefined;
}

export function voteDirection(votes: readonly (VotedDirection | undefined)[]): VotedDirection | undefined {
  const count = (direction: VotedDirection) => votes.filter((vote) => vote === direction).length;
  const rightToLeft = count("rtl");
  const leftToRight = count("ltr");
  const unclear = count("unclear");
  if (rightToLeft > leftToRight) return "rtl";
  if (leftToRight > rightToLeft + unclear) return "ltr";
  return rightToLeft + unclear > 0 ? "unclear" : undefined;
}

function proseLine(line: string): string | undefined {
  const prose = line.replace(NON_PROSE, " ");
  return textDirection(prose) || !textDirection(line) ? prose : undefined;
}

export function plainTextDirectionOverride(text: string): "rtl" | undefined {
  const lines = text.split("\n").map(proseLine);
  if (!lines.every((line): line is string => line !== undefined)) return undefined;
  return blockDirectionOverride(lines.join("\n"));
}

export function hasRightToLeftCharacter(text: string): boolean {
  return RTL_LETTER.test(text);
}

export function hasRightToLeftLetter(text: string): boolean {
  for (const character of text) if (LETTER.test(character) && RTL_LETTER.test(character)) return true;
  return false;
}
