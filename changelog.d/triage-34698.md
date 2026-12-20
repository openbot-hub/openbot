### Fixed

- A routine of a Claude agent now waits up to 2.5 minutes at its start for MCP apps that failed to
  connect, and tries them again with a longer time between tries. Before, it waited only 30 seconds,
  so a short outage or a slow sign-in renewal removed the tools of these apps for the whole run, and
  the routine skipped its work. An app whose sign-in ended does not make the routine wait, and Stop
  ends the wait. Update the server too, when your agent runs on a joined server.
