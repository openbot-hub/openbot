import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "Wpisz dwuliterowy kod kraju, na przykład US lub DE.",
} as const satisfies PartialTranslation<typeof source>;
