export interface ChoiceOption {
  readonly index: number;
  readonly label: string;
  readonly text?: string;
  readonly value: string;
  readonly disabled: boolean;
}

type ChoiceMatchResult =
  | { readonly status: "picked"; readonly option: ChoiceOption; readonly rank: number }
  | { readonly status: "ambiguous"; readonly options: readonly ChoiceOption[]; readonly rank: number }
  | { readonly status: "disabled"; readonly option: ChoiceOption; readonly rank: number }
  | { readonly status: "missing" };

const UNIT_GROUPS: readonly (readonly string[])[] = [
  ["lb", "pound"],
  ["oz", "ounce"],
  ["fl oz", "fluid ounce"],
  ["mg", "milligram"],
  ["g", "gram"],
  ["kg", "kilo", "kilogram"],
  ["ml", "milliliter", "millilitre"],
  ["l", "liter", "litre"],
  ["gal", "gallon"],
  ["qt", "quart"],
  ["pt", "pint"],
  ["mm", "millimeter", "millimetre"],
  ["cm", "centimeter", "centimetre"],
  ["m", "meter", "metre"],
  ["km", "kilometer", "kilometre"],
  ["in", "inch", "inches", '"', "”", "″"],
  ["ft", "foot", "feet", "'", "’", "′"],
  ["yd", "yard"],
  ["mi", "mile"],
  ["min", "minute"],
  ["h", "hr", "hour"],
  ["day"],
  ["wk", "week"],
  ["mo", "month"],
  ["yr", "year"],
  ["night"],
  ["ct", "count"],
  ["pc", "piece"],
];

const UNIT_MAP = new Map<string, string>(
  UNIT_GROUPS.flatMap((group) => {
    const canonical = group[0] ?? "";
    return group.map((alias) => [alias, canonical] as const);
  }),
);

function normalizeChoiceSpace(text: unknown): string {
  return String(text ?? "")
    .replace(/[\u200B\u2060\uFEFF\u00AD]/gu, "")
    .replace(/\s+/gu, " ")
    .trim();
}

function foldChoiceText(text: unknown): string {
  const folded = normalizeChoiceSpace(text)
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .normalize("NFC")
    .replace(/(?<!\p{N})['\u2018\u2019\u02bc](?!\p{N})/gu, "")
    .replace(/(?<!\p{N})[.,\-\u2010\u2011\u2012\u2013\u2014](?!\p{N})/gu, " ")
    .replace(/\s+/gu, " ")
    .trim()
    .toLowerCase();
  return folded === "" ? normalizeChoiceSpace(text) : folded;
}

function joinChoiceText(text: unknown): string {
  return foldChoiceText(text).replace(/[\s'\u2018\u2019\u02bc\-\u2010-\u2015]+/gu, (run, at: number, all: string) => {
    const before = all[at - 1] ?? "";
    const after = all[at + run.length] ?? "";
    const digits = /\p{N}/u.test(before) && /\p{N}/u.test(after);
    const sign = /^\s.*[-\u2010-\u2015]$/u.test(run) && /\p{N}/u.test(after);
    return !/[\p{L}\p{N}]/u.test(before) || !/[\p{L}\p{N}]/u.test(after) || digits || sign ? run : "";
  });
}

function unitAmount(text: unknown): string | undefined {
  const read = normalizeChoiceSpace(text)
    .toLowerCase()
    .replace(/\.(?!\p{N})/gu, " ")
    .replace(/\s+/gu, " ")
    .trim();
  const match = /^(\p{N}*[.,]?\p{N}+)[ -]?(\p{L}+(?: \p{L}+)?|["'”’″′])$/u.exec(read);
  if (!match) return undefined;
  const [, number, rawUnit = ""] = match;
  const canonical =
    UNIT_MAP.get(rawUnit) ??
    (rawUnit.length > 2 && rawUnit.endsWith("s") ? UNIT_MAP.get(rawUnit.slice(0, -1)) : undefined);
  return number === undefined || canonical === undefined ? undefined : `${number} ${canonical}`;
}

export function readBackMatches(shown: string, wanted: string): boolean {
  const cleanShown = foldChoiceText(shown);
  const cleanWanted = foldChoiceText(wanted);
  if (cleanShown === cleanWanted) return true;
  const shownUnit = unitAmount(shown);
  const wantedUnit = unitAmount(wanted);
  if (shownUnit !== undefined && wantedUnit !== undefined && shownUnit === wantedUnit) return true;
  return joinChoiceText(shown) === joinChoiceText(wanted);
}

function sameOptionIdentity(left: ChoiceOption, right: ChoiceOption): boolean {
  return (
    left.value !== "" &&
    left.value === right.value &&
    normalizeChoiceSpace(left.label) === normalizeChoiceSpace(right.label)
  );
}

function resolveMatchedRank(matched: readonly ChoiceOption[], rank: number): ChoiceMatchResult {
  const first = matched[0];
  if (!first) return { status: "missing" };
  if (matched.length > 1 && matched.some((candidate) => !sameOptionIdentity(candidate, first))) {
    return { status: "ambiguous", options: matched, rank };
  }
  const enabled = matched.find((candidate) => !candidate.disabled);
  return enabled ? { status: "picked", option: enabled, rank } : { status: "disabled", option: first, rank };
}

export function rankChoices(options: readonly ChoiceOption[], wantedList: readonly string[]): ChoiceMatchResult {
  if (wantedList.length === 0) return { status: "missing" };
  if (wantedList.every((item) => item === "")) {
    const emptyValue = options.filter((option) => option.value === "");
    if (emptyValue.length > 0) return resolveMatchedRank(emptyValue, 0);
    const emptyLabel = options.filter((option) => option.label === "" || option.text === "");
    if (emptyLabel.length > 0) return resolveMatchedRank(emptyLabel, 1);
    return { status: "missing" };
  }
  const exactRawWanted = new Set(wantedList);
  const rawWanted = wantedList.map((item) => item.trim()).filter((item) => item !== "");
  if (rawWanted.length === 0) return { status: "missing" };
  const exactWanted = new Set(rawWanted);
  const normWanted = new Set(rawWanted.map((item) => normalizeChoiceSpace(item).toLowerCase()));
  const foldedWanted = new Set(rawWanted.map(foldChoiceText).filter((item) => item !== ""));
  const unitWanted = new Set(rawWanted.map(unitAmount).filter((item): item is string => item !== undefined));
  const joinedWanted = new Set(rawWanted.map(joinChoiceText).filter((item) => item !== ""));

  const prepared = options.map((option) => {
    const text = option.text ?? option.label;
    return {
      option,
      exactValue: option.value,
      exactLabel: option.label,
      exactText: text,
      rawLabel: option.label.trim(),
      rawText: text.trim(),
      rawValue: option.value.trim(),
      normLabel: normalizeChoiceSpace(option.label).toLowerCase(),
      normText: normalizeChoiceSpace(text).toLowerCase(),
      normValue: normalizeChoiceSpace(option.value).toLowerCase(),
      foldedLabel: foldChoiceText(option.label),
      foldedText: foldChoiceText(text),
      foldedValue: foldChoiceText(option.value),
      amount: unitAmount(option.label) ?? unitAmount(text),
      joinedLabel: joinChoiceText(option.label),
      joinedText: joinChoiceText(text),
    };
  });

  const predicates: readonly ((entry: (typeof prepared)[number]) => boolean)[] = [
    (entry) => entry.exactValue !== "" && exactRawWanted.has(entry.exactValue),
    (entry) => exactRawWanted.has(entry.exactLabel) || exactRawWanted.has(entry.exactText),
    (entry) => entry.rawValue !== "" && exactWanted.has(entry.rawValue),
    (entry) => exactWanted.has(entry.rawLabel) || exactWanted.has(entry.rawText),
    (entry) => normWanted.has(entry.normLabel) || normWanted.has(entry.normText),
    (entry) => entry.normValue !== "" && normWanted.has(entry.normValue),
    (entry) => foldedWanted.has(entry.foldedLabel) || foldedWanted.has(entry.foldedText),
    (entry) => entry.foldedValue !== "" && foldedWanted.has(entry.foldedValue),
    (entry) => entry.amount !== undefined && unitWanted.has(entry.amount),
    (entry) => joinedWanted.has(entry.joinedLabel) || joinedWanted.has(entry.joinedText),
  ];

  for (let rank = 0; rank < predicates.length; rank += 1) {
    const predicate = predicates[rank];
    if (!predicate) continue;
    const matched = prepared.filter(predicate).map((entry) => entry.option);
    if (matched.length > 0) return resolveMatchedRank(matched, rank);
  }
  return { status: "missing" };
}

export function formatIsoDate(iso: string, format: string, locale = "en-US"): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/u.exec(iso.trim());
  if (!match) throw new Error(`Invalid ISO calendar date: ${iso}`);
  const [, year = "", month = "", day = ""] = match;
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
  if (
    date.getUTCFullYear() !== Number(year) ||
    date.getUTCMonth() !== Number(month) - 1 ||
    date.getUTCDate() !== Number(day)
  ) {
    throw new Error(`Invalid ISO calendar date: ${iso}`);
  }
  const monthName = (style: "long" | "short") => {
    try {
      return new Intl.DateTimeFormat(locale, { month: style, timeZone: "UTC" }).format(date);
    } catch {
      return new Intl.DateTimeFormat("en-US", { month: style, timeZone: "UTC" }).format(date);
    }
  };
  const tokens: Readonly<Record<string, string>> = {
    YYYY: year,
    YY: year.slice(2),
    MMMM: monthName("long"),
    MMM: monthName("short"),
    MM: month,
    M: String(Number(month)),
    DD: day,
    D: String(Number(day)),
  };
  return format.replace(/YYYY|YY|MMMM|MMM|MM|M|DD|D/gu, (token) => tokens[token] ?? token);
}

export function datePartCandidates(iso: string, format: string, locale = "en-US"): string[] {
  const tokens = format.match(/YYYY|YY|MMMM|MMM|MM|M|DD|D/gu) ?? [];
  const kinds = new Set(tokens.map((token) => token[0]));
  if (kinds.size !== 1) return [formatIsoDate(iso, format, locale)];
  const [kind] = kinds;
  const first = formatIsoDate(iso, format, locale);
  const forms: Record<string, readonly string[]> = {
    Y: ["YYYY", "YY"],
    M: ["MMMM", "MMM", "MM", "M"],
    D: ["DD", "D"],
  };
  const list = [first, ...(forms[kind ?? ""] ?? []).map((token) => formatIsoDate(iso, token, locale))];
  if (kind === "M") {
    list.push(formatIsoDate(iso, "MMMM", "en-US"), formatIsoDate(iso, "MMM", "en-US"));
  }
  return [...new Set(list)];
}
