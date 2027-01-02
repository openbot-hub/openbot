const shownSinceLoad = new Set<string>();

export function takeDashboardChartArrival(serverId: string, cardId: string): boolean {
  const key = JSON.stringify([serverId, cardId]);
  if (shownSinceLoad.has(key)) return false;
  shownSinceLoad.add(key);
  return true;
}
