import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/vault";

export const messages = {
  "error.vault.countryInvalid": "US 또는 DE와 같은 두 글자 국가 코드를 입력하세요.",
} as const satisfies PartialTranslation<typeof source>;
