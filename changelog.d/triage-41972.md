### Fixed

- Tell agents why a workflow step waits. When a step in a separate thread waited, for example for a
  usage limit, the agent list showed its agent as ready with no waiting messages, and the run gave no
  reason. An agent could start the same work again. Now both give the reason, and the time when the
  limit ends if it is known. On a joined server, the server must also have this version.
