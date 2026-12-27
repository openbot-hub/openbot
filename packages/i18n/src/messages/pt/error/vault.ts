import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "Digite um código de país de duas letras, como US ou DE.",
} as const satisfies PartialTranslation<typeof source>;
