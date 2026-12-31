### Fixed

- The warning that a provider failed a request and tries again no longer stays above the message box
  of an agent that is not working. It came from a routine, a thread or a channel, and it asked you to
  stop a turn that was not in that chat. A thread now shows each retry on its activity line, also when
  the model is at capacity. On a server, this needs the new version on the server.
