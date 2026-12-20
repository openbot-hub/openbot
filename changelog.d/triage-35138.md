### Fixed

- On macOS, Hermes agents with "Workspace only" access start again with Hermes 1.0 and later. Before,
  each message failed with "Hermes stopped before it answered (exit code 1). hermes: install state is
  not writable by this user". Update the server too, when your agent runs on a joined server on macOS.
