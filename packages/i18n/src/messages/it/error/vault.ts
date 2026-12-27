import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "Inserisci un codice paese di due lettere, ad esempio US o DE.",
} as const satisfies PartialTranslation<typeof source>;
