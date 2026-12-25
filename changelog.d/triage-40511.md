### Fixed

- An OpenCode agent now continues its work when the model provider refuses a request with a general
  error in the middle of a task or a routine. OpenBot starts a new session with the chat history and
  the completed steps, and the agent continues from there one time. Before, the task stopped with no
  report, and you could not tell what was done. On a joined server, the server must also have this
  version.
