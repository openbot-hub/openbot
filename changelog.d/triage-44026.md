### Fixed

- When Claude cannot start for a message, for example because a skill file is in iCloud and does not download, the message
  no longer waits forever. After about 5 minutes, the chat or channel says that Claude did not open the chat in time, and
  the agent continues with the next message. On a joined server, the server must also be on the new version.
