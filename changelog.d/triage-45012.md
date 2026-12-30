### Fixed

- The Skill tab in Usage now counts the skills that OpenCode agents load with the `skill` tool of OpenCode, with their
  tokens. Before, it counted a skill of these agents only when they read its file. Skills that they loaded before this
  update do not come back in Usage. On a joined server, the server must also be on the new version.
