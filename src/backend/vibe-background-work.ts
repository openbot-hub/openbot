import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SessionUpdate } from "@agentclientprotocol/sdk";
import { Option, Schema } from "effect";
import { mistralHomeDirectory } from "./process-confinement";
import { isRecord } from "./protocol";

export interface AcpOwnWork {
  started(update: SessionUpdate): string | null;
  runs(sessionId: string, id: string): boolean | null;
}

const SUBAGENT_START_MS = 30_000;
const SUBAGENT = /^child-[0-9a-f]+$/u;
const COMMAND = /^process-[0-9a-f-]+$/u;
const SubagentSummary = Schema.Struct({
  entry: Schema.Struct({
    session: Schema.Struct({
      status: Schema.Struct({ type: Schema.String }),
      updatedAt: Schema.Finite,
      tokenUsage: Schema.optional(Schema.Unknown),
    }),
  }),
});
const decodeSubagentSummary = Schema.decodeUnknownOption(Schema.fromJsonString(SubagentSummary));
const decodeCommandState = Schema.decodeUnknownOption(
  Schema.fromJsonString(Schema.Struct({ finalized: Schema.Boolean })),
);

function startedWork(update: SessionUpdate): string | null {
  if (update.sessionUpdate !== "tool_call_update" || update.status !== "completed") return null;
  const subagent = isRecord(update._meta) ? update._meta.child_session_id : undefined;
  if (typeof subagent === "string" && SUBAGENT.test(subagent)) return subagent;
  const command = isRecord(update.rawOutput) ? update.rawOutput.processId : undefined;
  return typeof command === "string" && COMMAND.test(command) ? command : null;
}

function readSaved(...path: string[]): string | null {
  try {
    return readFileSync(join(mistralHomeDirectory(), "logs", "session", "unified", ...path), "utf8");
  } catch {
    return null;
  }
}

function subagentRuns(id: string): boolean | null {
  const summary = decodeSubagentSummary(readSaved(id, "listing-summary.json"));
  if (Option.isNone(summary)) return null;
  const { status, updatedAt, tokenUsage } = summary.value.entry.session;
  const notStartedYet = status.type === "idle" && !tokenUsage && Date.now() - updatedAt < SUBAGENT_START_MS;
  return status.type === "running" || notStartedYet;
}

function commandRuns(sessionId: string, id: string): boolean | null {
  const state = decodeCommandState(readSaved(sessionId, "processes", id, "output-state.json"));
  return Option.isSome(state) ? !state.value.finalized : null;
}

export const VIBE_OWN_WORK: AcpOwnWork = {
  started: startedWork,
  runs: (sessionId, id) => (SUBAGENT.test(id) ? subagentRuns(id) : commandRuns(sessionId, id)),
};
