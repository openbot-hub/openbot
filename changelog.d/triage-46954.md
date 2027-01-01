### Fixed

- When OpenCode Go refuses a message and the key is saved in OpenBot, the chat now shows the reason that OpenCode Go
  gives, for example that the workspace has no subscription. Before, it always showed the same general text. The server
  must also be on the new version.
- With **Pool accounts** on, an agent that another agent put on a specific account now stays on it when you send a
  message directly after a start of OpenBot. Before, OpenBot could move it to a different account with no notice. The
  server must also be on the new version.
