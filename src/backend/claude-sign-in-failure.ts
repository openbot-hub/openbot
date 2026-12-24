import { stripVTControlCharacters } from "node:util";
import { sourceText } from "@openbot/i18n/source";
import { signInReason } from "./provider-client-effects";

const LOGIN_NOT_SAVED = /couldn.t save your login/iu;
const FAILURE_LINE = /^(?:couldn.t log in|login failed):\s*(\S.*)$/imu;
const STACK_TRACE = /^\s+at\s\S/mu;
const LINK = /\b(?:https?|wss?|file):\/\/\S+|\bwww\.\S+/giu;
const SIGN_IN_VALUE =
  /\b(code|state|code_challenge|code_verifier|access_token|refresh_token|id_token)(\s*=\s*|["']\s*:\s*)["']?[^\s&"',;)]+["']?/giu;
const LONG_CODE = /[\w-]{32,}(?:#[\w-]+)?/gu;

export function claudeSignInFailure(output: string, exitErrors: string | null): string | null {
  if (LOGIN_NOT_SAVED.test(output)) return sourceText("error.provider.claudeLoginNotSaved");
  const reason = exitErrors === null ? null : claudeFailureReason(exitErrors);
  return reason ? sourceText("error.provider.acpSignInFailedReason", { reason }) : null;
}

function claudeFailureReason(errors: string): string | null {
  const text = stripVTControlCharacters(errors).replace(/\r\n?/gu, "\n");
  const line = FAILURE_LINE.exec(text)?.[1] ?? (STACK_TRACE.test(text) ? "" : text);
  const cleaned = line
    .replace(/[\p{Cc}\p{Cf}]/gu, " ")
    .replace(LINK, "…")
    .replace(SIGN_IN_VALUE, "$1=[redacted]")
    .replace(LONG_CODE, "[redacted]")
    .trim()
    .replace(/[\s:(…]+$/u, "");
  return /\p{L}/u.test(cleaned.replaceAll("[redacted]", "")) ? signInReason(cleaned) : null;
}
