### Fixed

- A browser tab that closed while an agent used it no longer shows a "Provider error" alert. Before,
  the alert could say "Object has been destroyed" although the provider had no fault, and the agent
  could lose the result of an action or a script that was complete.
