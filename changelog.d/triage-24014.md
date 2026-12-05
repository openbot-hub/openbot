### Fixed

- A message to a custom agent that runs Hermes Agent with a command other than `hermes`, for example
  `hermes-acp`, now waits and starts when the agent is free after its process stopped during a turn.
  Before, each message failed with "Internal error: session_busy". For an agent on a joined server,
  the server must also be on the new version.
