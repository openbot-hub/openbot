### Fixed

- In a thread or routine with its own model, the hidden check that lets an agent finish its work, and the title of a new
  thread, now use that model. Before, they used the agent's model. A local server with one loaded model then had to
  change the model, and after 30 seconds the agent stopped with no message, also when its work was not done. A thread on
  a custom endpoint that is saved in OpenBot gets no such check, as in the agent's main chat. On a joined server, the
  server must also be on the new version.
