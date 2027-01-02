import { createOpenBotLogger } from "@openbot/logging";
import { Effect } from "effect";
import { HttpsProxyAgent } from "https-proxy-agent";
import { ProxyAgent } from "undici";
import { proxyUrlFromRules } from "../../proxy-rules";

const logger = createOpenBotLogger("whatsapp");

export type WhatsAppProxyResolver = (url: string) => Effect.Effect<string>;

export const WHATSAPP_SOCKET_PROXY_URL = "https://web.whatsapp.com/ws/chat";
export const WHATSAPP_WEB_VERSION_URL = "https://web.whatsapp.com/sw.js";
export const WHATSAPP_MEDIA_PROXY_URL = "https://mmg.whatsapp.net/";

const PROXY_LOOKUP_TIMEOUT_MS = 15_000;

export async function resolveWhatsAppProxyUrl(
  resolveProxy: WhatsAppProxyResolver | undefined,
  url: string,
  options: { timeoutMs?: number; signal?: AbortSignal } = {},
): Promise<string | null> {
  if (!resolveProxy || options.signal?.aborted) return null;
  const timeoutMs = options.timeoutMs ?? PROXY_LOOKUP_TIMEOUT_MS;
  try {
    const rules = await Effect.runPromise(
      Effect.suspend(() => resolveProxy(url)).pipe(
        Effect.timeoutOrElse({
          duration: timeoutMs,
          orElse: () =>
            Effect.sync(() => {
              logger.warn("The proxy settings did not answer in time. WhatsApp connects directly.");
              return "DIRECT";
            }),
        }),
      ),
      options.signal ? { signal: options.signal } : undefined,
    );
    return proxyUrlFromRules(rules);
  } catch {
    if (!options.signal?.aborted) {
      logger.warn("WhatsApp could not read the proxy settings. It connects directly.");
    }
    return null;
  }
}

export function createWhatsAppProxyAgent(proxyUrl: string): HttpsProxyAgent<string> {
  return new HttpsProxyAgent(proxyUrl);
}

export function createWhatsAppFetchProxy(proxyUrl: string): ProxyAgent | undefined {
  if (!URL.canParse(proxyUrl)) return undefined;
  return new ProxyAgent(proxyUrl);
}
