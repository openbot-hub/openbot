### Fixed

- With "Background compaction" on, a long Claude or Pi chat now tries again when a compaction that it prepared in the
  background fails, up to two times. Before, one failure made the chat stop and compact while you waited. The log also says
  why a prepared compaction was not made or not used. On a joined server, the server must also be on this version.
