### Fixed

- When a Claude or Pi agent writes a long file or another long action, the chat now shows what the
  agent does after about one second. Before, the chat did not show the action until the agent
  finished writing it, and after one minute it said that the provider had sent no update. On a joined
  server, the server must also be on this version.
- After a step of more than one minute, the chat no longer shows for a moment that the provider has
  sent no update.
