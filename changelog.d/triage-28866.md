### Fixed

- An OpenCode agent that continues by itself after a background job can run commands and edit files
  again. Before, its first command or edit could wait forever, and the next message then failed with
  "OpenCode stopped responding". Stop now also ends a command in such a turn. On a server, the server
  must also be on this version.
