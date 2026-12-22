### Fixed

- Deleting an agent now also deletes the history that its providers keep of the agent's chats: the
  Claude transcripts, the Pi session files, and the OpenCode sessions. Before, these files stayed on
  the computer or server after the delete, and only a terminal could remove them. Codex chats stay
  archived, and a session that a provider cannot delete at that time stays. On a joined server, the
  server must also be on the new version; until then the delete dialog keeps the old text, which says
  that this history is not deleted.
