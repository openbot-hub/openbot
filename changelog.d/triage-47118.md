### Fixed

- See when a command of an OpenCode agent failed. The steps of the agent show it as failed, with its
  output under "Show error", and a model that continues the task knows that the command failed. Before,
  each command that ended was shown as done, also when it failed.
