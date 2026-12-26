### Fixed

- A ChatGPT agent no longer waits without end for a command that is stuck. After 10 minutes, the agent looks at the
  command again: it can continue to wait, stop the command, or tell you. The command itself keeps running, so long builds
  still finish. For an agent on a server, the server must also be on this version.
