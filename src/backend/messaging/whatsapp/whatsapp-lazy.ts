import { makeWASocket } from "@openbot/whatsapp/baileys";
import { makeOpenBotSignalRepository } from "@openbot/whatsapp/signal-repository";
import type { LazyWhatsAppBundle } from "../messaging-service";
import type { VoiceWaveformReader } from "../voice-notes";
import { WhatsAppConnect } from "./whatsapp-connect";
import { whatsAppDriver } from "./whatsapp-driver";
import type { WhatsAppProxyResolver } from "./whatsapp-proxy";
import { WhatsAppRuntime } from "./whatsapp-runtime";

export interface WhatsAppBundleOptions {
  resolveProxy?: WhatsAppProxyResolver;
}

export function createWhatsAppBundle(
  root: string,
  waveform: VoiceWaveformReader,
  options: WhatsAppBundleOptions = {},
): LazyWhatsAppBundle {
  const runtime = new WhatsAppRuntime({
    root,
    createSocket: (config) => makeWASocket(config),
    makeSignalRepository: makeOpenBotSignalRepository,
    ...(options.resolveProxy ? { resolveProxy: options.resolveProxy } : {}),
  });
  return { runtime, driver: whatsAppDriver({ runtime, waveform }), WhatsAppConnect };
}

export { WhatsAppConnect };
