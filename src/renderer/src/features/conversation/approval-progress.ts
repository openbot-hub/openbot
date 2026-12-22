import type { AgentApproval } from "@openbot/contracts/ipc";
import type { MediaApprovalProgress } from "@openbot/ui/features/conversation/MediaApprovalCard";
import { createMemo } from "solid-js";

interface ApprovalRun {
  turn: string;
  seen: Set<string>;
  shown: Set<string>;
  lowerBound: boolean;
}

function turnOf(approval: AgentApproval): string {
  return JSON.stringify([approval.agentId, approval.threadId, approval.turnId]);
}

function fromSnapshot(approval: AgentApproval): boolean {
  return "truncated" in approval;
}

export function createApprovalProgress(
  shown: () => AgentApproval | undefined,
  waiting: () => readonly AgentApproval[] | undefined,
  listComplete: () => boolean,
) {
  let run: ApprovalRun | undefined;
  return createMemo((): MediaApprovalProgress | undefined => {
    const current = shown();
    if (!current) return undefined;
    const complete = listComplete();
    const turn = turnOf(current);
    const id = String(current.requestId);
    const sameTurn = (waiting() ?? []).filter((approval) => turnOf(approval) === turn);
    if (run?.turn !== turn || !run.seen.has(id)) {
      const cut = !complete && [current, ...sameTurn].some(fromSnapshot);
      run = { turn, seen: new Set([id]), shown: new Set(), lowerBound: cut };
    }
    for (const approval of sameTurn) {
      const approvalId = String(approval.requestId);
      if (!complete && !run.seen.has(approvalId) && fromSnapshot(approval)) run.lowerBound = true;
      run.seen.add(approvalId);
    }
    if (complete) run.lowerBound = false;
    run.shown.add(id);
    return run.seen.size > 1
      ? { position: run.shown.size, total: run.seen.size, lowerBound: run.lowerBound }
      : undefined;
  });
}
