### Fixed

- A Claude agent that waits for its own background helper no longer stops with "The agent stopped
  before the request was done. It cannot continue by itself again." when you ask how the work goes.
  The agent now waits for the helper and answers by itself when the helper is done. When your
  message asks for new work, the agent still continues it. A background command, such as a dev
  server, works as before. For agents on a server, update the server too.
