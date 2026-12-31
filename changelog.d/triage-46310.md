### Fixed

- OpenBot no longer stops for many seconds when an agent sends one message to many agents, or when a server
  with many waiting agents becomes low on memory. Before, each change in the queue of an agent also updated the
  chat of every agent that had ever written to it. On a server, this needs the new version on the server.
