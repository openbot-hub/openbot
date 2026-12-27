export const cloudEnabled = process.env.OPENBOT_CLOUD_ENABLED === "true";

export function accountApiEnabled(apiUrl: string): boolean {
  if (cloudEnabled) return true;
  if (!process.env.OPENBOT_AUTH_API_URL) return false;
  const hostname = new URL(apiUrl).hostname.replace(/\.+$/u, "");
  return hostname !== "openbot.run" && !hostname.endsWith(".openbot.run");
}
