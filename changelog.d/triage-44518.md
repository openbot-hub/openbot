### Fixed

- **Duplicate agent** now makes a separate copy when the workspace folder of the agent is a link to
  another folder. Before, Windows showed a file permission message and made no copy. On macOS, Linux
  and Windows computers that allow links, the copy used the same files as the original agent. An agent
  that you duplicated this way before the update still shares its files with the original. On a joined
  server, the server must also be on the new version.
