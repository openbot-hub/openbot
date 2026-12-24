### Fixed

- A Muse Code agent now continues its chat after a follow-up message. Before, the message could fail
  with "session … is already in use" when an earlier Muse Code process still had the chat open, for
  example after you set the agent to workspace-only access on a Mac. OpenBot now closes the chat in
  that process or waits until the process stops, keeps your message in the queue, and tries again.
  When Muse Code still cannot open the chat, the chat says in plain words to wait and send the
  message again. On a joined server, the server must also be on the new version.
