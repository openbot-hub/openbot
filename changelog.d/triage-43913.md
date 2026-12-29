### Fixed

- When a computer or server has no room for one more process, a message to an agent no longer fails at once
  with "spawn /usr/bin/setpriv EAGAIN". The message waits, and OpenBot tries to start the agent again for up to
  two minutes. If that does not help, you see in plain words what happened and what you can do. On a joined
  server, the server must also be on the new version.
