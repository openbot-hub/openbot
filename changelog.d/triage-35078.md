### Fixed

- A Gemini agent that waits for a command that it runs in the background now continues when the
  command ends, also when OpenBot changes its skills or settings during the wait. Before, the change
  closed the agent's session at once, so "Waiting for background work…" went away and the agent did not
  continue until you sent a new message. The change now applies before your next message. Update the
  server too, when your agent runs on a joined server.
