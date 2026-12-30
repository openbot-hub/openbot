### Fixed

- When a Gemini agent posts its result in a channel while a command that it started still runs, the task now completes
  and the agent that asked gets the result. Before, the task stayed on "working" until the command ended, for up to
  4 hours. The command runs on, and a later report shows as a new message in the channel. On a joined server, the
  server must also be on the new version.
