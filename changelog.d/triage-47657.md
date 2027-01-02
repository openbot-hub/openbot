### Fixed

- On Linux and macOS, you can now delete an agent when something in its folder cannot be removed, for example
  files of another user, a connected drive, or a program that still writes there. Before, the delete failed each
  time with "The agent data could not be removed completely. Retry deleting the agent.", and the agent stayed in
  the list. Now the agent goes at once, and OpenBot removes the rest of its folder later by itself. If it cannot,
  one message tells you what to do. On a joined server, the server must also be on this version.
