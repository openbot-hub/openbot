import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "Introduce un código de país de dos letras, como US o DE.",
} as const satisfies PartialTranslation<typeof source>;
