### Fixed

- Keep memory usage bounded and reduce disk writes during long, multi-thread sessions and rapid
  browser navigation. Before, released Codex threads kept per-thread state in memory, active
  streaming chats could bypass memory limits and clone snapshots twice per update, long tool turns
  kept large trace payloads in memory, closed or sleeping browser tabs kept cached previews and
  snapshots, and every browser navigation wrote tab state to disk immediately. On a joined server,
  the server must also be on the new version.
