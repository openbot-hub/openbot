import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "Gib einen Ländercode aus zwei Buchstaben ein, zum Beispiel US oder DE.",
} as const satisfies PartialTranslation<typeof source>;
