### Fixed

- A routine or a message no longer fails with "database is locked" when OpenBot's database is busy just as
  the work starts. It now waits and starts by itself. If the database stays busy for about 1 minute, the
  chat tells you. On a joined server, the server must also be on the new version.
