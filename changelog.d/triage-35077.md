### Fixed

- Move an agent back to its own model when its usage limit ends, also while its backup provider
  needs sign-in. Before, queued messages and routines waited for a sign-in to the backup provider,
  for hours, although the agent's own model was available again. Update the server too, when your
  agent runs on a joined server.
