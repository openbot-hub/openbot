### Fixed

- A message to a Grok agent starts also when a different Grok agent finishes at the same moment.
  Before, OpenBot could close the chat while it opened it, and the message failed with "Internal
  error: failed to set session model". This occurred mostly when agents sent messages to each
  other. For agents on a server, update the server too.
