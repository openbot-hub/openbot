import type { DatabaseSync } from "node:sqlite";
import type { OpenBotMigration } from "./migration";
import { isDynamicRecord } from "./runtime-values";

export const V88_AGENT_ROUTINE_CHECK_IN_COLUMN_SQL = "check_in INTEGER CHECK(check_in IN (0, 1))";

export const V88_CHECK_IN_INSTRUCTION = [
  "Check in on your own: find what needs the user now.",
  "Read your memories, search your past chats, and use the apps and tools that you can already reach, such as mail, calendar, tasks and files.",
  "Look for a date or a deadline that comes soon, a reply or a promise that waits, a question that is still open, and a change in something that the user cares about.",
  "Only read and check. Do not send, post, pay, buy, delete or change anything outside OpenBot.",
  "When something needs the user, write two or three short sentences: what you found, why it matters now, and what you can do next.",
  "Do not tell the user again about a finding that you already told them, unless it changed.",
  "When a check repeats and a fixed routine can do it better, offer that routine in one sentence.",
  "When nothing needs the user, send nothing.",
].join("\n");

function markCheckInRoutines(db: DatabaseSync): void {
  const columns = db.prepare("PRAGMA table_info(projection_agent_routines)").all();
  if (!columns.some((existing) => isDynamicRecord(existing) && existing.name === "check_in"))
    db.exec(`ALTER TABLE projection_agent_routines ADD COLUMN ${V88_AGENT_ROUTINE_CHECK_IN_COLUMN_SQL}`);
  db.prepare("UPDATE projection_agent_routines SET check_in = 1 WHERE trim(instruction, char(9, 10, 13, 32)) = ?").run(
    V88_CHECK_IN_INSTRUCTION,
  );
}

export const migration: OpenBotMigration = {
  version: 88,
  name: "agent-routine-check-in",
  up: markCheckInRoutines,
};
