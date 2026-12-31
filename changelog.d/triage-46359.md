### Fixed

- In a thread or routine with its own model, the hidden check that lets an agent finish its work, and the title of a new
  thread, now use that model. Before, they used the agent's model. A local server with one loaded model then had to
  change the model, and after 30 seconds the agent stopped with no message, also when its work was not done. When the
  thread's model cannot answer such a request (Muse, a custom endpoint that is saved in OpenBot, or a model that the
  provider no longer lists), the agent's model answers, as before. On a joined server, the server must also be on the new version.
