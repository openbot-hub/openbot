### Fixed

- Move an agent back to its own model after its usage limit ends, also while a task, routine or
  channel task of the agent still runs. Before, new messages ran on the backup model until all work of
  the agent stopped, sometimes for hours. Now new messages wait until the running work ends, and then
  run on the own model. Update the server too, when your agent runs on a joined server.
