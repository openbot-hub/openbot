import { NativeEventEmitter, NativeModules } from "react-native";
import { keepFilePacketsAsText } from "@/features/workspace/model/file-packets";

export type LiveVoiceWebRtcModule = typeof import("react-native-webrtc");

export const hasWebRtcNativeModule = Boolean(NativeModules.WebRTCModule);

let loaded: LiveVoiceWebRtcModule | null | undefined;

export function getLiveVoiceWebRtc(): LiveVoiceWebRtcModule | null {
  if (loaded !== undefined) return loaded;
  if (!NativeModules.WebRTCModule) {
    loaded = null;
    return null;
  }
  new NativeEventEmitter(NativeModules.WebRTCModule).addListener("dataChannelReceiveMessage", keepFilePacketsAsText);
  loaded = require("react-native-webrtc");
  return loaded ?? null;
}
