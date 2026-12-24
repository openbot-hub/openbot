### Fixed

- An agent that works with other agents no longer gets an automatic order to stop a run too early
  because OpenBot missed the end of your long message. When you send a long message while other agents
  work, OpenBot now reads all of it, up to 12,000 characters, before it decides whether the request is
  done. Before, it read only the first 600 characters. On a joined server, the server must also be on
  this version.
