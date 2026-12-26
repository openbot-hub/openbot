### Fixed

- When an agent saves a backup model that does not work with Workspace only on Windows or Linux, such as
  Grok, OpenBot now tells the agent that the backup is skipped and what you can change, so the agent can
  tell you at once. Before, the save looked good, and the backup did not take over at the usage limit. On a
  joined server, the server must also be on the new version.
