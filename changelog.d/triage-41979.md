### Fixed

- "Delete history" of a channel or an agent chat now also deletes the history that the provider keeps of
  it. Before, agents could still find the deleted messages in the session files of OpenCode, Claude Code
  or Pi. Codex only archives its chats, and some providers, such as Hermes, cannot delete theirs. A server
  must also be on the new version.
