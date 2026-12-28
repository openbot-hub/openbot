import { APP_LANGUAGES, type AppLanguage } from "@openbot/contracts/app-language";
import type { HourCycle } from "@openbot/contracts/ipc";

export type TranslatedLocale = Exclude<AppLanguage, "system">;

export const TRANSLATED_LOCALES = APP_LANGUAGES.filter((language) => language !== "system");

function isTranslatedLocale(value: string): value is TranslatedLocale {
  return TRANSLATED_LOCALES.some((locale) => locale === value);
}

const TRADITIONAL_CHINESE_REGIONS: ReadonlySet<string> = new Set(["tw", "hk", "mo"]);

function chineseScript(subtags: readonly string[]): TranslatedLocale {
  if (subtags.includes("hans")) return "zh";
  if (subtags.includes("hant") || subtags.some((subtag) => TRADITIONAL_CHINESE_REGIONS.has(subtag))) return "zh-Hant";
  return "zh";
}

export function localeSubtags(tag: string): readonly string[] {
  const subtags = tag.toLowerCase().split(/[-_]/u);
  if (subtags[0] === "in") subtags[0] = "id";
  if (subtags[0] === "iw") subtags[0] = "he";
  return subtags;
}

function systemTranslatedLocale(systemLocale: string): TranslatedLocale {
  const subtags = localeSubtags(systemLocale);
  const language = subtags[0] ?? "";
  if (language === "zh") return chineseScript(subtags);
  if (language === "yue") return subtags.includes("hans") ? "zh" : "zh-Hant";
  return isTranslatedLocale(language) ? language : "en";
}

export function resolveLocale(language: AppLanguage, systemLocale: string): TranslatedLocale {
  if (language !== "system") return language;
  return systemTranslatedLocale(systemLocale);
}

export function formatLocale(language: AppLanguage, systemLocale: string, hourCycle?: HourCycle): string {
  return withHourCycle(dateLocale(language, systemLocale), hourCycle);
}

export function withHourCycle(tag: string, hourCycle: HourCycle | undefined): string {
  if (!hourCycle) return tag;
  try {
    return new Intl.Locale(tag, { hourCycle }).toString();
  } catch {
    return tag;
  }
}

function languageFamily(tag: string): string {
  const language = localeSubtags(tag)[0] ?? "";
  return language === "yue" ? "zh" : language;
}

function withScriptOf(systemTag: string, locale: TranslatedLocale): string {
  const { hourCycle } = new Intl.DateTimeFormat(systemTag, { hour: "numeric" }).resolvedOptions();
  const { script } = new Intl.Locale(locale).maximize();
  return new Intl.Locale(systemTag, { ...(script ? { script } : {}), ...(hourCycle ? { hourCycle } : {}) }).toString();
}

function dateLocale(language: AppLanguage, systemLocale: string): string {
  const locale = resolveLocale(language, systemLocale);
  if (language !== "system" && languageFamily(systemLocale) !== languageFamily(locale)) return locale;
  const systemTranslated = systemTranslatedLocale(systemLocale);
  try {
    const systemTag = Intl.getCanonicalLocales(systemLocale)[0];
    if (!systemTag) return locale;
    return systemTranslated === locale ? systemTag : withScriptOf(systemTag, locale);
  } catch {
    return locale;
  }
}

export const RIGHT_TO_LEFT_LANGUAGES: ReadonlySet<string> = new Set([
  "ar",
  "ckb",
  "dv",
  "fa",
  "he",
  "iw",
  "ps",
  "sd",
  "ug",
  "ur",
  "yi",
]);

export type LayoutDirection = "ltr" | "rtl";

export function localeDirection(locale: string): LayoutDirection {
  const language = localeSubtags(locale)[0] ?? "";
  return RIGHT_TO_LEFT_LANGUAGES.has(language) ? "rtl" : "ltr";
}
