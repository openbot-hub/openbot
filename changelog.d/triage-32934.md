### Fixed

- Compact now on an OpenCode chat that is already compacted no longer shows "Compacting this chat
  failed", and a second click no longer stops automatic compaction. Before, OpenBot counted OpenCode's
  "Nothing to compact yet" answer as a failed compaction. When a chat is almost full and OpenCode
  cannot compact it, OpenBot now says that the chat does not fit in the model's context window. On a
  joined server, the server must also be on the new version.
