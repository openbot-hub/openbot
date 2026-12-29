### Changed

- Agents now use much less context on each turn and keep their prompt cache and idle sessions warm
  across turns, so replies are faster, use fewer tokens, and keep stronger reasoning defaults across
  Claude, Codex, Pi, ACP, and OpenCode. On a joined server, the server must also be on the new
  version.
