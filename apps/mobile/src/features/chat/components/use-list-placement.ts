import { useLayoutEffect, useRef } from "react";
import type { ChatListRow } from "../model/chat-list-view";
import { firstAddedRow, rowsReplaced } from "../model/chat-rows-update";

interface PlacementInput {
  conversationKey: string;
  rows: readonly ChatListRow[];
  requested: number;
  focusId: string | null;
  focusUnread: boolean;
  focusIndex: number;
}

interface Placement {
  key: string;
  generation: number;
  index: number | null;
  focusId: string | null;
}

interface Drawn extends PlacementInput {
  placement: Placement;
}

function needsPlacement(drawn: Drawn, next: PlacementInput): boolean {
  if (drawn.conversationKey !== next.conversationKey || drawn.requested !== next.requested) return true;
  if (drawn.rows.length === 0) return next.rows.length > 0;
  if (rowsReplaced(drawn.rows, next.rows)) return true;
  return !next.focusUnread && next.focusId !== null && next.focusId !== drawn.placement.focusId;
}

function nextPlacement(drawn: Drawn | null, next: PlacementInput): Placement {
  if (drawn && !needsPlacement(drawn, next)) return drawn.placement;
  const generation = drawn ? drawn.placement.generation + 1 : 0;
  const focused = next.focusId !== null && next.focusId !== drawn?.placement.focusId;
  return {
    key: `${next.conversationKey}:${generation}`,
    generation,
    index: focused ? next.focusIndex : null,
    focusId: next.focusId,
  };
}

export function useListPlacement(input: PlacementInput) {
  const drawn = useRef<Drawn | null>(null);
  const placement = nextPlacement(drawn.current, input);
  const previousRows = drawn.current?.placement === placement ? drawn.current.rows : null;
  const added = previousRows && previousRows !== input.rows ? firstAddedRow(previousRows, input.rows) : null;
  useLayoutEffect(() => {
    drawn.current = { ...input, placement };
  });
  return { placement, added };
}
