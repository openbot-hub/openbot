### Fixed

- Keep the reason in the chat when your message fails before the agent starts, for example when the
  provider refuses the chat, or when a file of a waiting message is gone. Before, the error was lost
  after a reload, a restart or your next message, and the message looked like a normal one with no
  reply. The reason now stays under the message, in the main chat and in threads. For an agent on a
  server, the server must also be on the new version.
