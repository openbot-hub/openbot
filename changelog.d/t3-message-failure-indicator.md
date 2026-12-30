### Changed

- Show the warning mark beside the last message of an agent turn only when a connected app failed and no later call
  to the same tool of the app worked. The mark now names the app. Before, one failed step of any kind was enough,
  such as a command that found no file. The message menu and Trace still show each failed step. On a joined server,
  the server must also be on the new version.
