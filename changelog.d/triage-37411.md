### Fixed

- With Background compaction on, a busy Claude chat now uses the compaction that it prepared. Before, OpenBot
  often discarded it when the agent used several tools at the same time or got a message during its work, and
  you waited for a second compaction. On a joined server, the server must also be on the new version.
