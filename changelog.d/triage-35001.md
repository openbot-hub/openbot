### Fixed

- Keep an agent on the model that you choose while it works on a backup model after a usage limit or a
  provider error, also when you choose the backup model that it already uses, for example with a new
  effort. Before, the agent went back to its old model when the limit ended, and your choice was lost.
  A change of the effort only still goes with the agent back to its old model. Update the server too,
  when your agent runs on a joined server.
