### Fixed

- An OpenCode agent no longer waits without end when it continues a subagent from before an update, a
  restart or a long pause. It now starts a new subagent for the work that is not finished. For agents
  on a server, the server must also be on this version.
