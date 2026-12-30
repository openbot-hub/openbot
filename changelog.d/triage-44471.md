### Fixed

- Automatic compaction now continues in Pi chats with long turns, such as routines that run many steps. Before,
  OpenBot could count the work of the next turn as the result of a compaction, show "Compaction does not make this
  chat smaller", and let the chat grow with each run. On a joined server, the server must also be on the new version.
