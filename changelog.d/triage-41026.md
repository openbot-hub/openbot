### Fixed

- When a message to a teammate waits because the server runs as many threads as its limit allows, or is low on
  memory, the agent that sent it now knows why. It can tell you about the wait when the message is urgent. Before,
  the agent saw only that the message was queued. A joined server must be on this version.
