### Fixed

- A channel works again when the saved records of an agent's conversation in it are missing. Before, each message to that
  agent failed with "FOREIGN KEY constraint failed", also after a restart.
