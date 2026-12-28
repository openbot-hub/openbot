### Fixed

- A WhatsApp, Slack, Telegram or Discord message is no longer lost when Claude Code or OpenCode cannot
  find the saved session of the chat, for example after the agent changes its Claude account. OpenBot now
  answers the same message in a new session with the recent messages of the chat. Before, the chat got "Claude
  Code could not find the saved session of this chat" and no answer. On a joined server, the server must
  also be on this version.
