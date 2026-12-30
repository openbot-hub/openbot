### Fixed

- The subagents of an OpenCode agent no longer wait without end after the agent is stopped. When the agent only waits for
  them, they continue and the agent reports their result. When you stop an agent in the middle of its own work, its
  subagents also stop and show as stopped. For an agent on a server, the server must also be on the new version.
