import { isDynamicRecord, isString } from "../runtime-values";
import { GEMINI_LIVE_VOICE_LIMITS, type GeminiLiveVoiceEvent } from "./gemini-live-voice-v1";

export const GEMINI_LIVE_VOICE_UPDATES_CAPABILITY = "gemini-live-voice-updates-v1";

export const GEMINI_LIVE_VOICE_UPDATE_EVENT = "gemini-live-voice-update";

export interface GeminiLiveVoiceUpdateEvent {
  type: typeof GEMINI_LIVE_VOICE_UPDATE_EVENT;
  sessionId: string;
  text: string;
}

export type GeminiLiveVoiceWireEvent = GeminiLiveVoiceEvent | GeminiLiveVoiceUpdateEvent;

export function geminiLiveVoiceUpdateEvent(value: unknown): GeminiLiveVoiceUpdateEvent | null {
  if (!isDynamicRecord(value) || value.type !== GEMINI_LIVE_VOICE_UPDATE_EVENT) return null;
  const { sessionId, text } = value;
  if (
    !isString(sessionId) ||
    sessionId.length === 0 ||
    sessionId.length > 128 ||
    !isString(text) ||
    text.length > GEMINI_LIVE_VOICE_LIMITS.answer
  )
    throw new Error("Invalid Gemini live voice update.");
  return { type: GEMINI_LIVE_VOICE_UPDATE_EVENT, sessionId, text };
}
