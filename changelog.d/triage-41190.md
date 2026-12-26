### Fixed

- On Windows, OpenCode agents no longer get "opencode-pty request timed out" for a command that can still
  run. Before, a busy computer could cause this, and an agent could run the same command again. An agent on
  a joined Windows server needs this version on that server.
