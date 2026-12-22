### Fixed

- Keep a shell variable such as `$PASS` or `${DB_PASSWORD}` in a link that an agent writes, for example
  a database address in a command. Before, the chat showed `[redacted]` in its place, and the copied
  command saved that text as the password. A real password in a link stays hidden. On a joined server,
  the server must also be on the new version.
