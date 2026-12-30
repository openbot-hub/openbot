import {
  AUTOMATIC_VOICE_LANGUAGE,
  multilingualVoiceModelId,
  type OpenBotDesktopApi,
  type VoiceSettings,
} from "@openbot/contracts/ipc";
import { TRADITIONAL_CHINESE } from "@openbot/contracts/team-protocol/gemini-live-voice-v1";
import { LIVE_VOICE_LANGUAGES_LIMIT, liveVoiceLanguages } from "@openbot/contracts/team-protocol/live-voice-v1";
import { localeSubtags, resolveLocale } from "@openbot/i18n/locale";
import { currentText } from "@openbot/ui/text";
import { shownVoiceLanguage } from "../settings/voice-model-catalog";

export const systemLocales = (): string[] => [currentText().format.locale, ...navigator.languages];

const TRADITIONAL_CHINESE_REGIONS: ReadonlySet<string> = new Set(["tw", "hk", "mo"]);

const isTraditionalChinese = (locale: string) => resolveLocale("system", locale) === TRADITIONAL_CHINESE;

export function geminiLiveLanguages(languages: readonly string[], locales = systemLocales()): string[] {
  const chineseLocales = locales.filter((locale) => localeSubtags(locale)[0] === "zh");
  if (!chineseLocales[0] || !isTraditionalChinese(chineseLocales[0])) return [...languages];
  const region = chineseLocales
    .filter(isTraditionalChinese)
    .flatMap(localeSubtags)
    .find((subtag) => TRADITIONAL_CHINESE_REGIONS.has(subtag));
  const cantonese = region === "hk" || region === "mo";
  const chinese = cantonese ? ["yue", TRADITIONAL_CHINESE] : [TRADITIONAL_CHINESE];
  const codes = languages.flatMap((language) => (language === "zh" ? chinese : language));
  return [...new Set(codes)].slice(0, LIVE_VOICE_LANGUAGES_LIMIT);
}

function chosenDictationLanguage(settings: VoiceSettings, serverDictates: boolean) {
  const shown = shownVoiceLanguage(settings, serverDictates);
  const englishOnlyModel = shown === "en" && settings.language !== "en";
  const languageSelectedModel =
    settings.language !== AUTOMATIC_VOICE_LANGUAGE &&
    settings.modelId === multilingualVoiceModelId([settings.language]);
  const modelLanguage = shown === AUTOMATIC_VOICE_LANGUAGE || englishOnlyModel ? null : shown;
  return languageSelectedModel ? settings.language : modelLanguage;
}

export const automaticWithoutPreferredLanguages = (settings: VoiceSettings, serverDictates: boolean): boolean =>
  liveVoiceLanguages(chosenDictationLanguage(settings, serverDictates), null, systemLocales()).length === 0;

export async function savedVoiceLanguages(
  voice: Pick<OpenBotDesktopApi["voice"], "getSettings" | "getServer">,
): Promise<string[]> {
  try {
    const [settings, server] = await Promise.all([voice.getSettings(), voice.getServer()]);
    const spoken = chosenDictationLanguage(settings, server?.routes.dictation === true);
    return liveVoiceLanguages(spoken, settings.preferredLanguages, systemLocales());
  } catch {
    return [];
  }
}
