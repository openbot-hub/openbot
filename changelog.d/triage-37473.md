### Fixed

- Keep an OpenCode or Pi chat working after a command prints text that some model providers refuse,
  such as the output of `wsl` on Windows. Before, the provider refused the task, and a Pi chat then
  failed on every message. A chat that was blocked by this works again. On a joined server, the
  server must also be on the new version.
