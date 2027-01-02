import type { DashboardCard } from "@openbot/contracts/ipc";
import { untrack } from "solid-js";
import { readStored, writeStored } from "../../stored-value";

const FIRST_VISIT_NEW_MS = 60 * 60_000;

const shownKey = (serverId: string) => `openbot:dashboard-shown-charts:${serverId}`;

function olderCards(cards: readonly DashboardCard[]): string[] {
  const since = Date.now() - FIRST_VISIT_NEW_MS;
  return cards.filter((card) => Date.parse(card.updatedAt) < since).map((card) => card.id);
}

export function createDashboardChartArrivals(input: {
  serverId: () => string;
  cards: () => readonly DashboardCard[];
}): (cardId: string) => boolean {
  return (cardId) => {
    const key = shownKey(untrack(input.serverId));
    const cards = untrack(input.cards);
    const present = new Set(cards.map((card) => card.id));
    const stored = readStored(key);
    const shown = stored === null ? olderCards(cards) : stored.split("\n").filter((id) => present.has(id));
    const first = !shown.includes(cardId);
    writeStored(key, (first ? [...shown, cardId] : shown).join("\n"));
    return first;
  };
}
