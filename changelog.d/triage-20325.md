### Fixed

- An agent that starts a routine and then waits for it now continues your request when the routine
  ends. Before, the wait stayed at "Waiting" until the routine ran again. On a joined server, the
  server must also be on the new version.
- The card of a routine run keeps its result when the agent continues your request after the run.
  Before, the card of a finished run changed back to "Queued".
