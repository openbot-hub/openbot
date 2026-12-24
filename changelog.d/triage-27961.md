### Fixed

- When the model of a channel lead does not start in time, the lead now moves to its automatic backup
  model and the channel sends the message on. Before, the channel stopped with "Routing failed". With no
  backup model ready, the channel now says that the lead did not answer in time. On a joined server, the
  server must also be on the new version.
