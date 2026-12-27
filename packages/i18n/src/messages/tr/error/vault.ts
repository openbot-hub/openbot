import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "US veya DE gibi iki harfli bir ülke kodu girin.",
} as const satisfies PartialTranslation<typeof source>;
