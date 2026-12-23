### Fixed

- Open channels again when an agent gave a channel a long name or title with an emoji. Before, the
  agent could save a name that OpenBot then could not read, and all channels stopped loading with
  "Invalid channel response.". Now OpenBot opens such a channel with the end of its name cut, and
  agents get a clear "too long" error for this name. On a joined server, the server must also be on
  the new version.
- When you ask an agent to pin a message in a channel, it now learns that channels keep no pins.
  Before, OpenBot said that the quote was wrong, so the agent tried again and could not succeed.
