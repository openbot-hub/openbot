### Fixed

- You can now delete an agent that works or has waiting messages. Before, OpenBot refused, and some of
  these messages, such as messages from channels and other agents, did not show in the agent's chat.
  Now the delete stops the work of the agent and removes its waiting messages. Its tasks in channels
  stay as stopped, so you can give them to another agent. On a joined server, both the app and the
  server must be on the new version.
