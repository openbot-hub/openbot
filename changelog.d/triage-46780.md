### Fixed

- A routine whose check script lost its permission to run now works again by itself on macOS and Linux. Before, the
  check could not start, so the agent started at each scheduled time and used your plan although nothing was new. On a
  server, this needs the new version on the server.
