import { AUTOMATIC_VOICE_LANGUAGE, type OpenBotDesktopApi } from "@openbot/contracts/ipc";
import { liveVoiceLanguages } from "@openbot/contracts/team-protocol/live-voice-v1";
import { currentText } from "@openbot/ui/text";
import { shownVoiceLanguage } from "../settings/voice-model-catalog";

const LOCALE_LANGUAGE_COUNT = 3;

export function spokenLocaleLanguages(): string[] {
  const locales = [currentText().format.locale, ...navigator.languages];
  const languages = locales.map((locale) => locale.toLowerCase().split(/[-_]/u)[0] ?? "");
  return liveVoiceLanguages(null, languages).slice(0, LOCALE_LANGUAGE_COUNT);
}

export async function savedVoiceLanguages(
  voice: Pick<OpenBotDesktopApi["voice"], "getSettings" | "getServer">,
): Promise<string[]> {
  try {
    const [settings, server] = await Promise.all([voice.getSettings(), voice.getServer()]);
    const shown = shownVoiceLanguage(settings, server?.routes.dictation === true);
    return liveVoiceLanguages(
      shown === AUTOMATIC_VOICE_LANGUAGE ? null : shown,
      settings.preferredLanguages ?? spokenLocaleLanguages(),
    );
  } catch {
    return spokenLocaleLanguages();
  }
}
