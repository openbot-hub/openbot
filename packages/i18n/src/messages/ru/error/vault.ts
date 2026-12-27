import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "Введите двухбуквенный код страны, например US или DE.",
} as const satisfies PartialTranslation<typeof source>;
