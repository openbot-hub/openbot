import { readFileSync } from "node:fs";
import { isAbsolute, join } from "node:path";

export const OPENCODE_INFINITE_SETTINGS_FILE = "openbot-opencode-infinite-v1.json";

export interface OpenCodeInfiniteSettings {
  readonly enabled: boolean;
  readonly sidecarPath: string | null;
}

const DEFAULT_SETTINGS: OpenCodeInfiniteSettings = {
  enabled: false,
  sidecarPath: null,
};

export function readOpenCodeInfiniteSettings(userDataPath: string): OpenCodeInfiniteSettings {
  try {
    const contents = readFileSync(join(userDataPath, OPENCODE_INFINITE_SETTINGS_FILE), "utf8");
    return decodeOpenCodeInfiniteSettings(JSON.parse(contents));
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function decodeOpenCodeInfiniteSettings(value: unknown): OpenCodeInfiniteSettings {
  if (
    typeof value !== "object" ||
    value === null ||
    !("version" in value) ||
    value.version !== 1 ||
    !("settings" in value) ||
    typeof value.settings !== "object" ||
    value.settings === null
  ) return DEFAULT_SETTINGS;
  const settings = value.settings as Record<string, unknown>;
  if (typeof settings.enabled !== "boolean") return DEFAULT_SETTINGS;
  const sidecarPath =
    settings.sidecarPath === null || settings.sidecarPath === undefined
      ? null
      : typeof settings.sidecarPath === "string" && settings.sidecarPath.trim()
        ? settings.sidecarPath.trim()
        : null;
  if (sidecarPath !== null && !isAbsolute(sidecarPath)) return DEFAULT_SETTINGS;
  return { enabled: settings.enabled, sidecarPath };
}
