import { type LogValue, toLogValue } from "@openbot/logging";

const WEB_ADDRESS = /https?:\/\/\S+/giu;

export function faultLogValue(error: unknown): LogValue {
  if (!(error instanceof Error)) return toLogValue(typeof error === "string" ? withoutAddressPaths(error) : error);
  return toLogValue({
    name: error.name,
    message: withoutAddressPaths(error.message),
    ...(error.stack === undefined ? {} : { stack: withoutAddressPaths(error.stack) }),
  });
}

function withoutAddressPaths(text: string): string {
  return text.replace(WEB_ADDRESS, (address) => URL.parse(address)?.origin ?? "[address]");
}
