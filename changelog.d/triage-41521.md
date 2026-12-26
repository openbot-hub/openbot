### Fixed

- A waiting thread or channel message now says what it waits for. When a provider restart waits, it says
  that the agent restarts when the running tasks end. When another thread of the agent works on a
  different provider account, it says that it waits for other work of the agent. Before, both only said
  that they wait for a restart, as if you had to restart the server. On a joined server, the server must
  also be on the new version for the second text.
