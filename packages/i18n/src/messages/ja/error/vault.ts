import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "US や DE のような 2 文字の国コードを入力してください。",
} as const satisfies PartialTranslation<typeof source>;
