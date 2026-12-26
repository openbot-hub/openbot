import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { SessionUpdate } from "@agentclientprotocol/sdk";
import { Option, Schema } from "effect";
import { mistralHomeDirectory } from "./process-confinement";
import { isRecord } from "./protocol";

export type AcpOwnWorkStep = { started: string } | { ended: string | "any" };

export interface AcpOwnWork {
  step(update: SessionUpdate): AcpOwnWorkStep | null;
  runs(id: string): boolean | null;
}

const CHILD_START_MS = 30_000;
const CHILD_SESSION = /^child-[0-9a-f]+$/u;
const ChildSummary = Schema.Struct({
  entry: Schema.Struct({
    session: Schema.Struct({
      status: Schema.Struct({ type: Schema.String }),
      updatedAt: Schema.Finite,
      tokenUsage: Schema.optional(Schema.Unknown),
    }),
  }),
});
const decodeChildSummary = Schema.decodeUnknownOption(Schema.fromJsonString(ChildSummary));
const ProcessOutput = Schema.Struct({ processId: Schema.String, status: Schema.String });
const decodeProcessOutput = Schema.decodeUnknownOption(ProcessOutput);
const decodeWaitOutput = Schema.decodeUnknownOption(
  Schema.Struct({ structured_content: Schema.Struct({ reason: Schema.Literal("input_available") }) }),
);

function ownWorkStep(update: SessionUpdate): AcpOwnWorkStep | null {
  if (update.sessionUpdate !== "tool_call_update" || update.status !== "completed") return null;
  const child = isRecord(update._meta) ? update._meta.child_session_id : undefined;
  if (typeof child === "string" && CHILD_SESSION.test(child)) return { started: child };
  const process = decodeProcessOutput(update.rawOutput);
  if (Option.isSome(process)) {
    const { processId, status } = process.value;
    return status === "running" ? { started: processId } : { ended: processId };
  }
  return Option.isSome(decodeWaitOutput(update.rawOutput)) ? { ended: "any" } : null;
}

function childRuns(id: string): boolean | null {
  if (!CHILD_SESSION.test(id)) return null;
  try {
    const path = join(mistralHomeDirectory(), "logs", "session", "unified", id, "listing-summary.json");
    const summary = decodeChildSummary(readFileSync(path, "utf8"));
    if (Option.isNone(summary)) return null;
    const { status, updatedAt, tokenUsage } = summary.value.entry.session;
    const notStartedYet = status.type === "idle" && !tokenUsage && Date.now() - updatedAt < CHILD_START_MS;
    return status.type === "running" || notStartedYet;
  } catch {
    return null;
  }
}

export const VIBE_OWN_WORK: AcpOwnWork = { step: ownWorkStep, runs: childRuns };
