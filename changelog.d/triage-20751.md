### Fixed

- A call to a signed-in MCP app, such as Google Calendar or Gmail, that gets no answer for 5 minutes now
  fails with a clear message, and the agent continues its turn. Before, an OpenCode agent could stay busy
  for 30 minutes, then the full turn failed, and scheduled runs were skipped meanwhile.
