import type { DatabaseSync } from "node:sqlite";
import { foldSearchText } from "@openbot/contracts/search-text";

export const COLLAPSE_WHITESPACE_FUNCTION = "openbot_collapse_whitespace";

export const LOWERCASE_FUNCTION = "openbot_lowercase";

export const FOLD_SEARCH_TEXT_FUNCTION = "openbot_fold_search_text";

export function registerTextFunctions(db: DatabaseSync): void {
  db.function(COLLAPSE_WHITESPACE_FUNCTION, { deterministic: true }, (value) =>
    typeof value === "string" ? value.replace(/\s+/gu, " ") : value,
  );
  db.function(LOWERCASE_FUNCTION, { deterministic: true }, (value) =>
    typeof value === "string" ? value.toLowerCase() : value,
  );
  db.function(FOLD_SEARCH_TEXT_FUNCTION, { deterministic: true }, (value) =>
    typeof value === "string" ? foldSearchText(value) : value,
  );
}
