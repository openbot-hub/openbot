### Fixed

- A routine's check script no longer runs out of time because the computer went to sleep. The check now goes on after the
  computer wakes, so a check that finds nothing new does not start the agent. If the check itself fails, for example
  because its connection was lost during the sleep, the agent still starts. On a joined server, the server must also be
  on the new version.
