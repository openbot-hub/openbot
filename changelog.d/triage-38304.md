### Fixed

- Stop the background work of a Claude thread when you archive it, or when the agent closes it. Before, a
  command that the thread started kept running, and the agent worked on in the closed thread when the
  command ended. This also stops a development server that the thread started. On a joined server, the
  server must also be on the new version.
