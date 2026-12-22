### Fixed

- An agent now continues its work after a task that it started ends. Since 0.90.0, the answer of the
  task showed in the main chat, but the agent did not see it until the next message. The answer still
  shows at once, and the agent does not write a new message when it has nothing to add. On a joined
  server, the server must also be on the new version.
