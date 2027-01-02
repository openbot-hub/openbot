import type { AppTextKey } from "@openbot/i18n";

export type BrowserUserAgentPreset = "iphone" | "android" | "desktop";
export type BrowserUserAgentChoice = "default" | BrowserUserAgentPreset | "custom";

export const BROWSER_USER_AGENT_PRESETS = {
  iphone:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  android:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36",
  desktop:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Safari/537.36",
} as const satisfies Record<BrowserUserAgentPreset, string>;

export const BROWSER_USER_AGENT_CHOICES = [
  "default",
  "iphone",
  "android",
  "desktop",
  "custom",
] as const satisfies readonly BrowserUserAgentChoice[];

export const BROWSER_USER_AGENT_LABELS = {
  default: "browser.userAgent.default",
  iphone: "browser.userAgent.iphone",
  android: "browser.userAgent.android",
  desktop: "browser.userAgent.desktop",
  custom: "browser.userAgent.custom",
} as const satisfies Record<BrowserUserAgentChoice, AppTextKey>;

const PRESET_NAMES = ["iphone", "android", "desktop"] as const satisfies readonly BrowserUserAgentPreset[];

export function browserUserAgentChoice(userAgent: string | null): BrowserUserAgentChoice {
  if (userAgent === null) return "default";
  return PRESET_NAMES.find((name) => BROWSER_USER_AGENT_PRESETS[name] === userAgent) ?? "custom";
}

export function browserUserAgentChoiceOf(value: string): BrowserUserAgentChoice | undefined {
  return BROWSER_USER_AGENT_CHOICES.find((choice) => choice === value);
}
