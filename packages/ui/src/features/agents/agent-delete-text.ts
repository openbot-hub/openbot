export function agentDeleteDescriptionKey(choices: {
  providerHistoryDeleted?: boolean | undefined;
  deleteStopsWork?: boolean | undefined;
}) {
  if (choices.deleteStopsWork) return "sidebar.delete.agentDescriptionStopsWork";
  return choices.providerHistoryDeleted
    ? "sidebar.delete.agentDescriptionWithProviderHistory"
    : "sidebar.delete.agentDescription";
}
