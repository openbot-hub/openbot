import { WHISPER_LANGUAGES } from "@openbot/contracts/ipc";
import { isOneOf } from "@openbot/contracts/runtime-values";

const LANGUAGE_NAMES = new Intl.DisplayNames(["en"], { type: "language" });
const STANDARD_CODES: Readonly<Record<string, string>> = { jw: "jv", no: "nb" };

const knownLanguages = (languages: readonly string[] | undefined) =>
  (languages ?? []).filter((language) => isOneOf(WHISPER_LANGUAGES, language));

export function spokenLanguagesInstruction(languages: readonly string[] | undefined): string {
  const names = knownLanguages(languages).map((language) => LANGUAGE_NAMES.of(language) ?? language);
  if (names.length === 0) return "";
  return (
    ` The user's languages, most used first: ${names.join(", ")}. ` +
    "Take short or unclear speech as one of these languages. " +
    "If the user clearly speaks a different language, follow it."
  );
}

export function spokenLanguageTags(languages: readonly string[] | undefined): string[] {
  return knownLanguages(languages).map((language) => STANDARD_CODES[language] ?? language);
}
