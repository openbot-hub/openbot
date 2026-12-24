import { liveVoiceLanguages } from "@openbot/contracts/team-protocol/live-voice-v1";
import { dictationLanguageCode } from "@/features/chat/model/voice-dictation";
import { AUTOMATIC_DICTATION_LANGUAGE, useDictationLanguage } from "@/features/settings/model/dictation-language";
import { savedPreferredLanguages } from "./voice-models";

export function spokenLanguages(usesDictationLanguage: boolean): string[] {
  const chosen = useDictationLanguage.getState().value;
  return liveVoiceLanguages(
    usesDictationLanguage && chosen !== AUTOMATIC_DICTATION_LANGUAGE ? dictationLanguageCode(chosen) : null,
    savedPreferredLanguages(),
  );
}
