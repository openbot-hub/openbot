const RTL_LETTER = /[֐-ࣿיִ-﷿ﹰ-ﻼ\u{10800}-\u{10fff}\u{1e800}-\u{1efff}]/u;
const LETTER = /\p{L}/u;
const NON_PROSE = /@\[[^\]\r\n]*\]\([^)\r\n]*\)|`[^`\n]*`|https?:\/\/\S+/gu;

export function textDirection(text: string): "ltr" | "rtl" | undefined {
  const letter = LETTER.exec(text)?.[0];
  if (!letter) return undefined;
  return RTL_LETTER.test(letter) ? "rtl" : "ltr";
}

export function firstTextDirection(texts: Iterable<string>): "ltr" | "rtl" | undefined {
  for (const text of texts) {
    const direction = plainTextDirectionOverride(text) ?? textDirection(text);
    if (direction) return direction;
  }
  return undefined;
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

function proseLine(line: string): string | undefined {
  const prose = line.replace(NON_PROSE, " ");
  return textDirection(prose) || !textDirection(line) ? prose : undefined;
}

export function plainTextDirectionOverride(text: string): "rtl" | undefined {
  const lines = text.split("\n").map(proseLine);
  if (!lines.every((line): line is string => line !== undefined)) return undefined;
  return blockDirectionOverride(lines.join("\n"));
}

export function hasRightToLeftLetter(text: string): boolean {
  for (const character of text) if (LETTER.test(character) && RTL_LETTER.test(character)) return true;
  return false;
}

const NUMBER = String.raw`\p{Nd}+(?:[.,٫٬]\p{Nd}+)*`;
const UNIT = [
  String.raw`(?:[KMGTPkmgt]i?[Bb]|bytes?|bits?)(?:ps|\/s)?`,
  "[kMG]?Hz|fps|dpi|dB",
  "[nµμm]s|secs?|mins?|hrs?",
  String.raw`(?:[mck]m|[mk]g)(?:\/h)?|[ck]m²|m[lL]|lbs?|oz`,
  "[kMG]Wh?|Wh|mAh|[mk]V",
  "px|pt|r?em",
  "°[CF]",
].join("|");
const MEMORY_KIND = String.raw`\p{Zs}(?:V?RAM|ROM|SSD|HDD|NVMe|(?:LP)?DDR\d\w*)`;
const QUANTITY_START = String.raw`(?<![\p{Script=Latin}\p{Nd}_*\/\\.]|\p{Nd}[,:٫٬–—-])(?:(?<![\p{L}\p{M}])[-+−])?`;
const QUANTITY_END = String.raw`(?![\p{L}\p{N}_\/\\]|[.-][\p{L}\p{N}])`;
const QUANTITY = new RegExp(
  String.raw`${QUANTITY_START}${NUMBER}(?:(?:[-–—\/]|\p{Zs}?×\p{Zs}?)${NUMBER}){0,3}\p{Zs}{1,2}(?:${UNIT})(?:${MEMORY_KIND})?${QUANTITY_END}`,
  "gu",
);

export function hasQuantity(text: string): boolean {
  return text.search(QUANTITY) >= 0;
}

interface TextRange {
  start: number;
  end: number;
}

export interface QuantityPart {
  text: string;
  quantity: boolean;
}

export function lineStartDirection(line: string): "ltr" | undefined {
  let balance = 0;
  for (const word of line.replace(QUANTITY, " ").split(/\s+/u)) {
    const direction = textDirection(word);
    if (direction) balance += direction === "ltr" ? 1 : -1;
  }
  return balance > 0 ? "ltr" : undefined;
}

const HIDDEN_CHARACTER = "\ufffc";

function withoutRanges(text: string, ranges: readonly TextRange[]): string {
  return ranges.reduce(
    (shown, { start, end }) => shown.slice(0, start) + HIDDEN_CHARACTER.repeat(end - start) + shown.slice(end),
    text,
  );
}

function lastLetterDirection(text: string): "ltr" | "rtl" | undefined {
  let direction: "ltr" | "rtl" | undefined;
  for (const character of text) direction = textDirection(character) ?? direction;
  return direction;
}

export function splitQuantities(
  text: string,
  directionBefore: "ltr" | "rtl" | undefined,
  keepWhole: readonly TextRange[] = [],
): { parts: QuantityPart[]; directionAfter: "ltr" | "rtl" | undefined } {
  const prose = withoutRanges(text, keepWhole);
  const parts: QuantityPart[] = [];
  let direction = directionBefore;
  let read = 0;
  let written = 0;
  for (const match of prose.matchAll(QUANTITY)) {
    const end = match.index + match[0].length;
    direction = lastLetterDirection(prose.slice(read, match.index)) ?? direction;
    read = end;
    if (direction === "ltr") continue;
    if (match.index > written) parts.push({ text: text.slice(written, match.index), quantity: false });
    parts.push({ text: match[0], quantity: true });
    written = end;
  }
  if (written < text.length) parts.push({ text: text.slice(written), quantity: false });
  return { parts, directionAfter: lastLetterDirection(prose.slice(read)) ?? direction };
}
