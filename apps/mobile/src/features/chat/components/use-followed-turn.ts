import type { ConversationMessage } from "@openbot/contracts/ipc";
import { useEffect, useRef, useState } from "react";
import { latestTurnId, turnIdAfter } from "../model/turn-thinking";

const REPLY_START_WAIT_MS = 10_000;
const REPLY_ENDED_WAIT_MS = 1_500;

export interface FollowedReply {
  loaded: boolean;
  runningTurnId: string | null;
  replyMessages: readonly ConversationMessage[];
}

export function useFollowedTurnId(conversation: FollowedReply, openedTurnId: string): string | null {
  const [followed, setFollowed] = useState<string | null>(openedTurnId || null);
  const [previous, setPrevious] = useState<string | null | undefined>(undefined);
  if (followed !== null || !conversation.loaded) return followed;
  const next =
    conversation.runningTurnId ?? (previous === undefined ? null : turnIdAfter(conversation.replyMessages, previous));
  if (next !== null) setFollowed(next);
  else if (previous === undefined) setPrevious(latestTurnId(conversation.replyMessages));
  return next;
}

export function useReplyMissing(awaiting: boolean, replyExpected: boolean): boolean {
  const [missing, setMissing] = useState(false);
  const expectedBefore = useRef(false);
  useEffect(() => {
    if (replyExpected) expectedBefore.current = true;
    if (!awaiting || replyExpected) {
      setMissing(false);
      return;
    }
    const timer = setTimeout(
      () => setMissing(true),
      expectedBefore.current ? REPLY_ENDED_WAIT_MS : REPLY_START_WAIT_MS,
    );
    return () => clearTimeout(timer);
  }, [awaiting, replyExpected]);
  return awaiting && missing;
}
