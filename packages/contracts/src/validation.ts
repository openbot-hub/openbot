import { INPUT_LIMITS } from "./input-limits";

const DOMAIN_LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/iu;
const EMAIL_LOCAL_PART_PATTERN = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+$/u;
export const ONE_TIME_CODE_ALPHABET = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
export const ONE_TIME_CODE_LENGTH = 8;
const UUID_V4_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
const TEAM_HOST_PATTERN = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?)-([a-z2-7]{8})-host\.openbot\.run$/u;
const TEAM_HOST_SLUG_MIN_LENGTH = 6;
const TEAM_HOST_SLUG_MAX_LENGTH = 44;
const ACCOUNT_NAME_UNSAFE_CHARACTER_PATTERN = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}]/u;
const ACCOUNT_NAME_FORMAT_CHARACTER_PATTERN = /\p{Cf}/u;
const ACCOUNT_NAME_ALLOWED_FORMAT_CHARACTERS = new Set(["\u200c", "\u200d"]);
const ACCOUNT_NAME_JOINER_NEIGHBOR_PATTERN = /[\p{L}\p{M}\p{N}\p{S}]/u;

export type ProfileNameValidationError = "required" | "unsafe" | "too-short" | "too-long";

export interface ProfileNameValidationResult {
  name: string;
  error: ProfileNameValidationError | null;
}

export function normalizeAccountName(value: string): string {
  return value
    .normalize("NFC")
    .replace(/\p{Zs}+/gu, " ")
    .trim();
}

export function hasUnsafeAccountNameCharacters(value: string): boolean {
  if (ACCOUNT_NAME_UNSAFE_CHARACTER_PATTERN.test(value)) return true;
  const characters = [...value];
  return characters.some((character, index) => {
    if (!ACCOUNT_NAME_FORMAT_CHARACTER_PATTERN.test(character)) return false;
    if (!ACCOUNT_NAME_ALLOWED_FORMAT_CHARACTERS.has(character)) return true;
    const previous = characters[index - 1];
    const next = characters[index + 1];
    return (
      previous === undefined ||
      next === undefined ||
      !ACCOUNT_NAME_JOINER_NEIGHBOR_PATTERN.test(previous) ||
      !ACCOUNT_NAME_JOINER_NEIGHBOR_PATTERN.test(next)
    );
  });
}

export function validateProfileName(value: string): ProfileNameValidationResult {
  const name = normalizeAccountName(value);
  if (hasUnsafeAccountNameCharacters(value)) return { name, error: "unsafe" };
  const length = countVisibleCharacters(name);
  if (length === 0) return { name, error: "required" };
  if (length < INPUT_LIMITS.profileNameMin) return { name, error: "too-short" };
  if (length > INPUT_LIMITS.profileName || name.length > INPUT_LIMITS.accountName) {
    return { name, error: "too-long" };
  }
  return { name, error: null };
}

function countVisibleCharacters(value: string): number {
  if (!Intl.Segmenter) return [...value].length;
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(value)].length;
}

export function isValidHostname(value: string, requireDot = true): boolean {
  if (value.length === 0 || value.length > INPUT_LIMITS.hostname || (requireDot && !value.includes("."))) {
    return false;
  }
  return value.split(".").every((label) => label.length <= 63 && DOMAIN_LABEL_PATTERN.test(label));
}

export function normalizeEmailAddress(value: string): string | null {
  const normalized = value.trim().toLowerCase();
  const parts = normalized.split("@");
  if (
    normalized.length > INPUT_LIMITS.email ||
    parts.length !== 2 ||
    !parts[0] ||
    parts[0].length > 64 ||
    !EMAIL_LOCAL_PART_PATTERN.test(parts[0]) ||
    !parts[1] ||
    !isValidHostname(parts[1])
  ) {
    return null;
  }
  return normalized;
}

export function normalizeOneTimeCode(value: string): string | null {
  const normalized = value.toUpperCase().replace(/[\s-]/gu, "");
  return normalized.length === ONE_TIME_CODE_LENGTH &&
    [...normalized].every((character) => ONE_TIME_CODE_ALPHABET.includes(character))
    ? normalized
    : null;
}

export function letterCodeCharacters(text: string): string {
  return text.replace(/[^0-9A-Za-z]/gu, "");
}

const CODE_PART = "[A-Za-z]*[0-9][0-9A-Za-z]*";
const CODE_SPACE = "[^\\S\\n]{1,2}";
const CODE_DASH = "[-\\u2010-\\u2015.·•_]";
const WHOLE_CODE = codePattern(CODE_PART);
const SPLIT_DIGIT_CODES = [codePattern("[0-9]+", CODE_SPACE), codePattern("[0-9]{3,}", CODE_DASH)];
const SPLIT_LETTER_CODES = [codePattern(CODE_PART, CODE_SPACE), codePattern(CODE_PART, CODE_DASH)];

function codePattern(part: string, separator?: string): RegExp {
  const more = separator ? `(?:${separator}${part})+` : "";
  return new RegExp(`(?<![0-9A-Za-z])${part}${more}(?![0-9A-Za-z])`, "gu");
}

export function pastedLetterCode(text: string, length: number): string {
  const characters = letterCodeCharacters(text);
  if (characters.length <= length) return characters;
  const find = (pattern: RegExp) =>
    [...text.matchAll(pattern)]
      .map((match) => ({ at: match.index, code: letterCodeCharacters(match[0]) }))
      .filter(({ code }) => code.length === length);
  const letterCodes = SPLIT_LETTER_CODES.flatMap(find).filter(({ code }) => /[A-Za-z]/u.test(code));
  const codes = [...find(WHOLE_CODE), ...SPLIT_DIGIT_CODES.flatMap(find), ...letterCodes].sort((a, b) => a.at - b.at);
  const code = codes.find((item) => !/^[A-Za-z]+[0-9]+$/u.test(item.code)) ?? codes[0];
  if (code) return code.code;
  const digits = characters.replace(/[^0-9]/gu, "");
  const capitals = (text.match(/[0-9A-Za-z]+/gu) ?? []).filter(
    (word) => word.length === length && /^[A-Z]+$/u.test(word),
  );
  return digits.length !== length && capitals.length === 1 && capitals[0] ? capitals[0] : digits.slice(0, length);
}

export function isUuidV4(value: string): boolean {
  return UUID_V4_PATTERN.test(value);
}

export function isOpenBotTeamApiHostname(value: string): boolean {
  const match = TEAM_HOST_PATTERN.exec(value);
  return Boolean(match && !value.startsWith("vnc-") && isValidTeamHostSlug(match[1]));
}

export type ServerNameIssue = "length" | "control-characters";

export function serverNameIssue(value: string): ServerNameIssue | null {
  const name = value.trim();
  if (name.length < INPUT_LIMITS.serverNameMin || name.length > INPUT_LIMITS.serverName) return "length";
  return /\p{Cc}/u.test(name) ? "control-characters" : null;
}

export function slugifyTeamServerName(value: string): string {
  const normalized = value
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/gu, "")
    .toLowerCase();
  return normalized
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")
    .slice(0, TEAM_HOST_SLUG_MAX_LENGTH)
    .replace(/-+$/gu, "");
}

function isValidTeamHostSlug(value: string | undefined): boolean {
  return Boolean(
    value &&
      value.length >= TEAM_HOST_SLUG_MIN_LENGTH &&
      value.length <= TEAM_HOST_SLUG_MAX_LENGTH &&
      !value.includes("--"),
  );
}

export function legacyAgentId(agentId: string): string {
  if (!agentId.startsWith("agent-") || !isGeneratedAgentId(agentId)) return agentId;
  return `bot-${agentId.slice("agent-".length)}`;
}

export function isGeneratedAgentId(agentId: string): boolean {
  const prefix = agentId.startsWith("agent-") ? "agent-" : agentId.startsWith("bot-") ? "bot-" : null;
  return prefix !== null && isUuidV4(agentId.slice(prefix.length));
}
