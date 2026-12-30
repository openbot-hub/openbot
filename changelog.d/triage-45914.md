### Fixed

- An agent that waits for an event, such as the end of a long job or a scheduled fallback run, now does the rest of
  your request first. Before, it stopped as soon as it opened the wait, also when it could do other work, and stayed
  idle until the event came or you sent a message. When all the open work needs the event, the agent still waits. On a
  joined server, the server must also be on the new version.
