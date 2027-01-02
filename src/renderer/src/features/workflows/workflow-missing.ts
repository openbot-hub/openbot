import { matchingSourceKeys } from "@openbot/i18n";
import { normalizeMessage } from "@openbot/user-errors/reference";

export function isWorkflowMissing(error: unknown): boolean {
  return matchingSourceKeys(normalizeMessage(error)).includes("error.workflow.missing");
}
