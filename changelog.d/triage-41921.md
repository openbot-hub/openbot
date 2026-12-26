### Fixed

- A Claude agent no longer reads "No response requested." as its own reply after a turn that ended with
  no text, such as a routine run with nothing new. Claude Code added this line, and agents reported it
  as their own mistake. Chats that have the line already keep it in the agent's history. A joined
  server must be on the new version.
