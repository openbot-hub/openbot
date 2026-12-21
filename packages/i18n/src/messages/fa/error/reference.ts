import type { PartialTranslation } from "../../../message";
import type { messages as source } from "../../en/error/reference";

export const messages = {
  "error.reference.label": "کد خطا: {code}",
  "error.reference.copy": "کپی کد خطا",
  "error.reference.copied": "کد خطا کپی شد",
} as const satisfies PartialTranslation<typeof source>;
