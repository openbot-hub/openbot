### Fixed

- An OpenCode agent no longer calls a tool again and again with wrong arguments without end. Before, the turn stopped only when the agent repeated the exact same call, so an agent that changed its arguments a little on each try kept failing until you clicked Stop. Now OpenBot stops the turn when calls to the same tool fail in 8 replies of the agent in a row, and tells you that the agent repeated a failed step. Several failed calls in one reply count once, and terminal commands do not count. For a server that you joined, the server must also be on the new version.
