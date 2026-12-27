### Fixed

- You can change an agent's provider while a scheduled routine waits for the old provider to start.
  This applies to routines that inherit the agent's model and provider.
  Before, the waiting routine could block the change. The routine now runs on the new provider.
  A pending provider change takes effect before the agent starts its next turn.
  On a joined server, the server must also be on the new version.
