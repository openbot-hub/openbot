import { stripVTControlCharacters } from "node:util";
import { sourceText } from "@openbot/i18n/source";
import { createOpenBotLogger } from "@openbot/logging";
import { Option, Schema } from "effect";
import { NETWORK_FAILURE_TEXT } from "./acp-sign-in";
import { signInReason } from "./provider-client-effects";

const logger = createOpenBotLogger("kimi-sign-in");

const KIMI_CLI_NETWORK_FAILURE = /\bcannot connect to host\b|\bconnection timeout to host\b/iu;

const LOGIN_FAILED = /^Login (?:failed|cancelled):([\s\S]*)$/mu;

const decodeErrorEvent = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ type: Schema.Literal("error"), message: Schema.String })),
);

export function kimiSignInFailure(output: string): string | null {
  const text = stripVTControlCharacters(output)
    .split("\n")
    .map((line) => Option.match(decodeErrorEvent(line), { onNone: () => line, onSome: (event) => event.message }))
    .join("\n");
  const failure = LOGIN_FAILED.exec(text);
  if (!failure) return null;
  const reason = signInReason(failure[1]);
  logger.warn("A Kimi sign-in failed.", { reason });
  if (!reason) return sourceText("error.provider.acpSignInFailed");
  if (NETWORK_FAILURE_TEXT.test(reason) || KIMI_CLI_NETWORK_FAILURE.test(reason))
    return sourceText("error.provider.acpSignInNetwork");
  return sourceText("error.provider.acpSignInFailedReason", { reason });
}
