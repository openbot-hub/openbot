import type { EmailErrorCode } from "@openbot/contracts/ipc";
import type { MobileTextKey } from "@openbot/i18n/mobile";

export const COMPOSE_ERROR_KEYS = {
  auth: "error.email.auth",
  "app-password": "error.email.appPassword",
  "oauth-only": "error.email.oauthOnly",
  network: "error.email.network",
  tls: "error.email.tls",
  timeout: "error.email.timeout",
  server: "error.email.server",
  keywords: "error.email.keywords",
  duplicate: "error.email.duplicate",
  missing: "error.email.missing",
  "too-large": "error.email.tooLarge",
  "files-gone": "error.email.filesGone",
  limit: "error.email.limit",
} as const satisfies Record<EmailErrorCode, MobileTextKey>;
