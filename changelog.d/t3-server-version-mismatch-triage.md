### Fixed

- A server or computer with a very large message history starts again. Before, OpenBot stopped at
  start with "Invalid string length" and the server stayed in safe mode. Update the server too, when
  your agents run on a joined server.
- OpenBot starts faster after a crash or an update when it has a lot of data on a slow disk. Before,
  the database check could keep a large server offline for more than 30 minutes. Update the server
  too, when your agents run on a joined server.
