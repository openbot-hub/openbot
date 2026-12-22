### Fixed

- Show "Waiting for other work of this agent to finish." on a thread that waits to move to a backup
  model after the model failed, for example after an empty answer. Before, the thread said "Waiting
  for the provider usage limit to reset." also when no usage limit was reached. Update the server
  too, when your agent runs on a joined server.
