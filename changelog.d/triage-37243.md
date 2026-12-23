### Fixed

- When a damaged encrypted connection stops a Cursor agent, the chat says that Cursor lost its
  connection, a routine run shows as failed, and an automatic backup model can take over. Before, the
  raw "SSL routines" error was the agent's reply and the run showed as succeeded.
