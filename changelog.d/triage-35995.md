### Fixed

- An agent that writes to a busy teammate now learns why its message waits. Before, some messages
  went into the teammate's running turn and others stayed in the queue with no reason, so the
  sending agent could not explain the wait or react to it. Now it is told why the message waits,
  that it starts by itself, and that you can click Steer when it is urgent. Update the server too,
  when your agents run on a joined server.
