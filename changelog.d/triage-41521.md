### Fixed

- A waiting thread now says what it waits for. When another thread of the agent works on a different
  provider account, it says "Waiting for other work of this agent to finish." When a provider restart
  waits, it says that the agent restarts by itself when the running tasks end. Before, both said
  "Waiting for the agent to restart.", as if you had to restart the server. On a joined server, the
  server must also be on the new version.
