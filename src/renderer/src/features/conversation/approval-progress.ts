import type { AgentApproval } from "@openbot/contracts/ipc";
import type { MediaApprovalProgress } from "@openbot/ui/features/conversation/MediaApprovalCard";
import { createMemo } from "solid-js";

interface ApprovalRun {
  turn: string;
  seen: Set<string>;
  shown: Set<string>;
}

function turnOf(approval: AgentApproval): string {
  return JSON.stringify([approval.agentId, approval.threadId, approval.turnId]);
}

export function createApprovalProgress(
  shown: () => AgentApproval | undefined,
  waiting: () => readonly AgentApproval[] | undefined,
) {
  let run: ApprovalRun | undefined;
  return createMemo((): MediaApprovalProgress | undefined => {
    const current = shown();
    if (!current) return undefined;
    const turn = turnOf(current);
    const id = String(current.requestId);
    if (run?.turn !== turn || !run.seen.has(id)) run = { turn, seen: new Set([id]), shown: new Set() };
    for (const approval of waiting() ?? []) if (turnOf(approval) === turn) run.seen.add(String(approval.requestId));
    run.shown.add(id);
    return run.seen.size > 1 ? { position: run.shown.size, total: run.seen.size } : undefined;
  });
}
