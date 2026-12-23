import type { OpenBotDesktopApi } from "@openbot/contracts/ipc";

export type VoiceCapturePort = Pick<
  OpenBotDesktopApi["voice"],
  | "getSettings"
  | "onModelStatus"
  | "prepareModel"
  | "transcribe"
  | "startStream"
  | "appendStream"
  | "finishStream"
  | "cancelStream"
>;

export interface SpeechPort {
  selectionSpeech: OpenBotDesktopApi["selectionSpeech"];
  voice: Pick<
    OpenBotDesktopApi["voice"],
    | "getSpeechSettings"
    | "predictTurnEnd"
    | "detectSpeech"
    | "getGeminiLiveStatus"
    | "setSpeechSettings"
    | "getSpeechModelStatus"
    | "getModelStatuses"
    | "downloadSpeechModel"
    | "onSpeechModelStatus"
    | "speak"
    | "warmSpeech"
    | "prepareAgent"
    | "keepRecording"
    | "getServer"
    | "onServerSettings"
  >;
  agent: Pick<OpenBotDesktopApi["agent"], "readConversationPage" | "discardDraftAttachment">;
}

export function speechPort(): SpeechPort {
  return window.openbot;
}
