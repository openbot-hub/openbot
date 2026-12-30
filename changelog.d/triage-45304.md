### Fixed

- When a script of an agent reports a finished job with a small mistake in the wait ID, the waiting chat now continues.
  Before, the chat kept waiting and nobody saw why. The agent first checks that the event belongs to that wait. When no
  open wait fits, the answer to the script says so. On a joined server, the server must be on the new version.
