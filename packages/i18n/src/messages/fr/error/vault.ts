import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "Saisissez un code pays à deux lettres, comme US ou DE.",
} as const satisfies PartialTranslation<typeof source>;
