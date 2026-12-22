### Fixed

- When an OpenCode agent stops because the chat filled the model's context window, the chat now
  says so, and tells you to compact the context or start a new chat. Before, it told you to set a
  larger Max output for the model, which did not help.
