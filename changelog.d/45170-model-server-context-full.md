### Fixed

- Say what to do when your own model server, such as llama-server, has no free context because other
  chats used it at the same time: wait until they finish, then try again. Before, OpenCode agents said
  that the model provider failed, and Pi agents could show only "Context size has been exceeded." On a
  joined server, the server must also be on the new version.
