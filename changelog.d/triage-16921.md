### Fixed

- Telegram messages that people send while OpenBot restarts or is off for up to 10 minutes now reach it
  when it connects again, and it answers the ones that mention it. Before, they were lost. A very busy
  group can still lose some.
- When OpenBot was off or not connected for longer, an agent that reads a Telegram chat now knows for
  which time messages can be missing. Before, it could say that nobody wrote. The missing messages are
  still in Telegram. On a joined server, the server must also be on the new version.
