### Fixed

- Agents no longer lose ordinary words when they read earlier messages or their memories again. Before, OpenBot hid the
  word after a label such as "Secretaria:" or "tokens:", and the agent could then write `[redacted]` in its reply. Saved
  passwords and keys stay hidden. On a joined server, the server must also be on the new version. Replies that already
  show `[redacted]` do not change.
