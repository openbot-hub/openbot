### Fixed

- Links to a Slack conversation (`app.slack.com/client/...`) that an agent posts to Slack or writes in a chat now
  open the correct conversation. Before, OpenBot replaced the workspace ID in the link with `[redacted]` when Slack
  was connected. You do not have to connect Slack again. On a joined server, the server must also be on the new version.
