const MAX_OPEN_LEVELS = 32;
const PARTIAL_ESCAPE = /^\\(?:u[0-9A-Fa-f]{0,3})?$/u;
const TRAILING_COMMA = /,\s*$/u;
const SCALAR_CHARACTER = /[-+.\w]/u;

interface CutPoint {
  openings: number[];
  stringStart: number | null;
  escapeStart: number;
}

export interface CompletedJson {
  json: string;
  ending: string;
  closers: string;
}

type JsonField = string | number | boolean | object | null;

interface NamedValue {
  name?: JsonField;
  value?: JsonField;
}

function findCutPoint(text: string): CutPoint | null {
  const openings: number[] = [];
  let stringStart: number | null = null;
  let escapeStart = -1;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (stringStart !== null) {
      if (char === "\\") {
        escapeStart = index;
        index += 1;
      } else if (char === '"') stringStart = null;
      continue;
    }
    if (char === '"') stringStart = index;
    else if (char === "{" || char === "[") openings.push(index);
    else if (char === "}" || char === "]") {
      openings.pop();
      if (openings.length === 0) return null;
    }
  }
  return openings.length === 0 ? null : { openings, stringStart, escapeStart };
}

function withoutTrailingScalar(text: string): string {
  let end = text.trimEnd().length;
  while (end > 0 && SCALAR_CHARACTER.test(text.charAt(end - 1))) end -= 1;
  return text.slice(0, end);
}

function parses(text: string): boolean {
  try {
    JSON.parse(text);
    return true;
  } catch {
    return false;
  }
}

function withoutPartialEscape(text: string, cut: CutPoint): string {
  if (cut.stringStart === null || cut.escapeStart < cut.stringStart) return text;
  return PARTIAL_ESCAPE.test(text.slice(cut.escapeStart)) ? text.slice(0, cut.escapeStart) : text;
}

function completeAt(text: string, cut: CutPoint): CompletedJson | null {
  const closers = cut.openings
    .map((opening) => (text[opening] === "{" ? "}" : "]"))
    .reverse()
    .join("");
  const head = withoutPartialEscape(text, cut);
  const endings =
    cut.stringStart === null
      ? [
          [head, ""],
          [head, ":null"],
          [head, "null"],
          [head.replace(TRAILING_COMMA, ""), ""],
          [withoutTrailingScalar(head), "null"],
        ]
      : [
          [head, '"'],
          [head, '…":null'],
        ];
  for (const [start, ending = ""] of endings) {
    const json = start + ending + closers;
    if (parses(json)) return { json, ending, closers };
  }
  return null;
}

function mayBeSecretValue(objectText: string, endsInString: boolean): boolean {
  const fields: NamedValue = JSON.parse(objectText);
  if (!Object.hasOwn(fields, "value")) return false;
  if (typeof fields.name !== "string") return true;
  return fields.value === null ? endsInString : typeof fields.value === "string" || typeof fields.value === "object";
}

export function completeCutJson(text: string): CompletedJson | null {
  const cut = findCutPoint(text);
  return cut && completeAt(text, cut);
}

export function findUncertainTail(text: string, hidesSecret: (cutString: string) => boolean): number | null {
  const cut = findCutPoint(text);
  if (!cut) return null;
  if (cut.openings.length > MAX_OPEN_LEVELS) return 0;
  const settled = cut.stringStart === null ? text : text.slice(0, cut.stringStart);
  const completed = completeAt(settled, { ...cut, stringStart: null });
  if (!completed) return 0;
  const { json } = completed;
  const endsInString = cut.stringStart !== null;
  const uncertainValue = cut.openings.find(
    (opening, depth) =>
      text[opening] === "{" && mayBeSecretValue(json.slice(opening, json.length - depth), endsInString),
  );
  if (uncertainValue !== undefined) return uncertainValue;
  if (cut.stringStart === null) return null;
  const cutString: string = JSON.parse(`${withoutPartialEscape(text, cut).slice(cut.stringStart)}"`);
  return hidesSecret(cutString) ? cut.stringStart : null;
}
