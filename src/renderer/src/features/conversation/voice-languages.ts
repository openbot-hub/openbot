import {
  AUTOMATIC_VOICE_LANGUAGE,
  multilingualVoiceModelId,
  type OpenBotDesktopApi,
  PREFERRED_VOICE_LANGUAGES_LIMIT,
  type VoiceModelStatus,
  type VoiceSettings,
  type WhisperLanguage,
} from "@openbot/contracts/ipc";
import { TRADITIONAL_CHINESE } from "@openbot/contracts/team-protocol/gemini-live-voice-v1";
import { LIVE_VOICE_LANGUAGES_LIMIT, liveVoiceLanguages } from "@openbot/contracts/team-protocol/live-voice-v1";
import { localeSubtags, resolveLocale } from "@openbot/i18n/locale";
import { toast } from "@openbot/ui";
import { currentText } from "@openbot/ui/text";
import { shownVoiceLanguage } from "../settings/voice-model-catalog";
import { announceVoiceSettings } from "../settings/voice-settings-channel";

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

export function withSpokenLanguage(
  language: WhisperLanguage,
  known: readonly WhisperLanguage[] | null,
): WhisperLanguage[] {
  return [...new Set<WhisperLanguage>([language, ...(known ?? ["en"])])].slice(0, PREFERRED_VOICE_LANGUAGES_LIMIT);
}

export function tinyAsrInstalled(
  settings: VoiceSettings,
  phase: VoiceModelStatus["phase"] | undefined,
  serverDictates: boolean,
): boolean {
  return settings.modelId === "tinyasr" && !serverDictates && (phase === "ready" || phase === "downloading");
}

export async function saveSpokenLanguage(
  voice: Pick<
    OpenBotDesktopApi["voice"],
    "getSettings" | "setSettings" | "getServer" | "getModelStatus" | "downloadModel"
  >,
  spoken: WhisperLanguage,
): Promise<void> {
  const [settings, server, before] = await Promise.all([
    voice.getSettings(),
    voice.getServer(),
    voice.getModelStatus(),
  ]);
  const { modelId, language, preferredLanguages } = settings;
  await voice.setSettings({ modelId, language, preferredLanguages: withSpokenLanguage(spoken, preferredLanguages) });
  announceVoiceSettings();
  if (!tinyAsrInstalled(settings, before.phase, server?.routes.dictation === true)) return;
  const { t, errorMessage } = currentText();
  const downloadFailed = (error: unknown) => toast.error(errorMessage(error, t("settings.voice.downloadFailed")));
  try {
    const status = await voice.getModelStatus();
    if (status.modelId !== "tinyasr" || status.phase !== "missing") return;
    const downloaded = await voice.downloadModel({ modelId: "tinyasr" });
    if (downloaded.phase === "error") downloadFailed(downloaded.message);
  } catch (error) {
    downloadFailed(error);
  }
}
