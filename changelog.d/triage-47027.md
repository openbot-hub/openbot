### Fixed

- When you send a message in a channel while an agent's subagent works, the subagent card now changes to its final
  state and the floating status goes away. Before, an old copy of the card stayed on "Working", also after a restart.
  Cards that are already stuck are corrected when OpenBot starts.
