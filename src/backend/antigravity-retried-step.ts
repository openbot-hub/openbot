import { join } from "node:path";
import { createOpenBotLogger } from "@openbot/logging";
import { ANTIGRAVITY_CONVERSATION_ID, readAntigravityDatabase } from "./antigravity-subagent-usage";

const logger = createOpenBotLogger("antigravity-retried-step");
const STEP_MESSAGE_ID = /^step-(?<index>\d+)$/u;
const REPLY_STEP = 15;
const ERROR_STEP = 17;
const FAILED_STATUS = 7;
let reportedUnreadable = false;

const RETRIED_STEP = `SELECT 1 FROM steps AS failed
JOIN steps AS error ON error.idx = failed.idx + 1
WHERE failed.idx = ? AND failed.step_type = ${REPLY_STEP} AND failed.status = ${FAILED_STATUS}
AND error.step_type = ${ERROR_STEP}
AND EXISTS (SELECT 1 FROM steps AS retry WHERE retry.idx > error.idx AND retry.step_type = ${REPLY_STEP})`;

export function antigravityStepRetried(root: string, sessionId: string, messageId: string): boolean {
  const index = STEP_MESSAGE_ID.exec(messageId)?.groups?.index;
  if (index === undefined || !ANTIGRAVITY_CONVERSATION_ID.test(sessionId)) return false;
  const path = join(root, "conversations", `${sessionId}.db`);
  try {
    return readAntigravityDatabase(path, (database) => database.prepare(RETRIED_STEP).get(Number(index)) !== undefined);
  } catch (error) {
    if (!reportedUnreadable)
      logger.warn("An Antigravity conversation could not be read for a retried reply.", { error });
    reportedUnreadable = true;
    return false;
  }
}
