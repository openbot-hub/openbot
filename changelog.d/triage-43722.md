### Fixed

- When an agent asks a teammate, and the teammate accepts the work and then waits for its own thread, a channel or an
  event, the first agent now waits quietly. Before, it repeated that the work was still running, and it often did not
  get the result. On a joined server, the server must also be on the new version.
